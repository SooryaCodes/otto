import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import type { AuthUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { agentActions, lots, parties, payments } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { MESSENGER, type Messenger } from '../messaging/messenger.js';
import { PapersService } from '../papers/papers.js';
import { SettlementsService } from '../settlements/settlements.js';
import { todayIst } from '../lots/lots.js';

export type ActionKind = (typeof agentActions.$inferInsert)['kind'];

export interface NewDraft {
  kind: ActionKind;
  lotId?: string | null;
  partyId?: string | null;
  title: string;
  body: string;
  reason?: string | null;
  data?: Record<string, unknown>;
  source: 'lyzr' | 'simulated' | 'rule';
  model?: string | null;
  confidence?: number | null;
  /** Already done (e.g. an automatic reminder rung): stored as sent, not pending. */
  done?: boolean;
}

/**
 * The approval queue. Otto AI and the rules only ever create drafts here.
 * A person approves; only then does anything leave the system or change a date or money.
 */
@Injectable()
export class AgentActionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    private readonly papers: PapersService,
    private readonly settlements: SettlementsService,
  ) {}

  /** Creates a draft unless one with the same key is already pending (so runs can repeat safely). */
  async draft(workshopId: string, d: NewDraft) {
    const key = (d.data?.key as string | undefined) ?? null;
    if (key) {
      const existing = await this.db
        .select()
        .from(agentActions)
        .where(and(eq(agentActions.workshopId, workshopId), eq(agentActions.kind, d.kind), eq(agentActions.status, d.done ? 'sent' : 'pending')));
      const same = existing.find((a) => (a.data as { key?: string }).key === key);
      if (same) return same;
    }
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(agentActions)
        .values({
          id: newId('act'),
          workshopId,
          kind: d.kind,
          lotId: d.lotId ?? null,
          partyId: d.partyId ?? null,
          title: d.title,
          body: d.body,
          reason: d.reason ?? null,
          data: d.data ?? {},
          status: d.done ? 'sent' : 'pending',
          source: d.source,
          model: d.model ?? null,
          confidence: d.confidence ?? null,
          decidedAt: d.done ? new Date() : null,
          decidedBy: d.done ? 'otto' : null,
        })
        .returning();
      await this.events.append(tx, workshopId, {
        type: d.done ? 'agent.acted' : 'agent.drafted',
        lotId: d.lotId ?? null,
        data: { actionId: row!.id, kind: d.kind, title: d.title, source: d.source, model: d.model ?? null },
      });
      return row!;
    });
  }

  async list(workshopId: string, status?: 'pending' | 'approved' | 'rejected' | 'sent') {
    const where = status ? and(eq(agentActions.workshopId, workshopId), eq(agentActions.status, status)) : eq(agentActions.workshopId, workshopId);
    return this.db.select().from(agentActions).where(where).orderBy(desc(agentActions.createdAt)).limit(200);
  }

  async approve(user: AuthUser, id: string, editedText?: string) {
    const [a] = await this.db.select().from(agentActions).where(and(eq(agentActions.workshopId, user.workshopId), eq(agentActions.id, id)));
    if (!a) throw notFound('Draft');
    if (a.status !== 'pending') throw new AppError('NOT_PENDING', 'This draft was already decided');
    const body = editedText?.trim() || a.body;
    const data = a.data as Record<string, unknown>;
    let result: Record<string, unknown> = {};
    let status: 'approved' | 'sent' = 'approved';

    const party = async () => {
      const [p] = a.partyId ? await this.db.select().from(parties).where(eq(parties.id, a.partyId)) : [];
      if (!p) throw new AppError('NO_PARTY', 'This draft has no one to send to');
      return { id: p.id, name: p.name, language: p.language, whatsapp: p.whatsapp };
    };

    switch (a.kind) {
      case 'reminder': {
        result = { ...(await this.messenger.sendText(user.workshopId, await party(), body)) };
        status = 'sent';
        break;
      }
      case 'replan': {
        const newDue = String(data.newDueDate ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(newDue) || newDue < todayIst()) throw new AppError('BAD_DATE', 'The new date must be today or later');
        await this.db.transaction(async (tx) => {
          await tx.update(lots).set({ dueDate: newDue, reportedDone: false }).where(and(eq(lots.id, a.lotId!), eq(lots.workshopId, user.workshopId)));
          await this.events.append(tx, user.workshopId, { type: 'lot.replanned', lotId: a.lotId, data: { from: data.oldDueDate ?? null, to: newDue, actionId: a.id, by: user.id } });
        });
        if (a.partyId) result = { message: await this.messenger.sendText(user.workshopId, await party(), body) };
        status = 'sent';
        break;
      }
      case 'labour_bill':
      case 'challan': {
        result = { documents: await this.db.transaction((tx) => this.papers.createForLot(tx, user.workshopId, a.lotId!)) };
        break;
      }
      case 'settlement': {
        result = { settlement: await this.settlements.send(user.workshopId, String(data.settlementId), user.id) };
        status = 'sent';
        break;
      }
      case 'payment_match': {
        await this.db.update(payments).set({ matchedDocumentId: String(data.documentId ?? '') || null }).where(eq(payments.id, String(data.paymentId)));
        break;
      }
      default:
        break;
    }

    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(agentActions)
        .set({ status, body, decidedAt: new Date(), decidedBy: user.id, data: { ...data, result } })
        .where(eq(agentActions.id, id))
        .returning();
      await this.events.append(tx, user.workshopId, { type: 'agent.approved', lotId: a.lotId, data: { actionId: id, kind: a.kind, edited: body !== a.body, by: user.id } });
      return row!;
    });
  }

  async reject(user: AuthUser, id: string, reason?: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(agentActions)
        .set({ status: 'rejected', decidedAt: new Date(), decidedBy: user.id })
        .where(and(eq(agentActions.workshopId, user.workshopId), eq(agentActions.id, id), eq(agentActions.status, 'pending')))
        .returning();
      if (!row) throw new AppError('NOT_PENDING', 'This draft was already decided or does not exist');
      await this.events.append(tx, user.workshopId, { type: 'agent.rejected', lotId: row.lotId, data: { actionId: id, reason: reason ?? null, by: user.id } });
      return row;
    });
  }
}
