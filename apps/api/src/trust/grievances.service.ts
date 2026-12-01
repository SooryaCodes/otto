import { Inject, Injectable } from '@nestjs/common';
import { grievanceClock, grievanceDueDate } from '@otto/domain';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { agentActions, grievances, lots, messages, parties } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { todayIst } from '../lots/lots.js';
import { OutboxService } from '../messaging/outbox.js';
import { grievanceAnswerText } from '../messaging/texts.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { trustId } from './ids.js';
import { PrivacyService } from './privacy.service.js';

type GrievanceRow = typeof grievances.$inferSelect;

/** A day in India, YYYY-MM-DD. */
function istDay(at: Date): string {
  return new Date(at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Complaints (DPDP grievances). A karigar raises one from his account page or by replying
 * "complaint" on WhatsApp; the owner sees it with a 90-day clock and must answer. All chained.
 */
@Injectable()
export class GrievancesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly events: EventsService,
    private readonly outbox: OutboxService,
    private readonly privacy: PrivacyService,
    private readonly links: LinksService,
  ) {}

  private async view(g: GrievanceRow) {
    const clock = grievanceClock({ dueDate: g.dueDate, answeredOn: g.answeredAt ? istDay(g.answeredAt) : null, today: todayIst() });
    let audioUrl: string | null = null;
    if (g.messageId) {
      const [m] = await this.db.select({ key: messages.mediaKey }).from(messages).where(eq(messages.id, g.messageId));
      if (m?.key) audioUrl = await this.files.url(m.key);
    }
    return {
      id: g.id,
      partyId: g.partyId,
      lotId: g.lotId,
      text: g.text,
      via: g.via,
      status: g.status,
      state: clock.state,
      raisedAt: g.createdAt.toISOString(),
      dueDate: g.dueDate,
      daysLeft: clock.daysLeft,
      overdue: clock.overdue,
      answer: g.answer,
      answeredAt: g.answeredAt?.toISOString() ?? null,
      answeredLate: clock.answeredLate,
      audioUrl,
    };
  }

  async raise(workshopId: string, partyId: string, input: { text: string; lotId?: string | null; via: GrievanceRow['via']; messageId?: string | null }) {
    const p = await this.privacy.party(workshopId, partyId);
    if (input.lotId) {
      const [lot] = await this.db.select({ id: lots.id }).from(lots).where(and(eq(lots.id, input.lotId), eq(lots.karigarId, partyId)));
      if (!lot) throw notFound('Lot');
    }
    const id = trustId('grv');
    const dueDate = grievanceDueDate(todayIst());
    const row = await this.db.transaction(async (tx) => {
      const [g] = await tx
        .insert(grievances)
        .values({ id, workshopId, partyId, lotId: input.lotId ?? null, text: input.text, via: input.via, messageId: input.messageId ?? null, dueDate })
        .returning();
      await this.events.append(tx, workshopId, { type: 'grievance.raised', lotId: input.lotId ?? null, data: { grievanceId: id, partyId, via: input.via, dueDate, text: input.text } });
      // The owner sees it in Needs you until it is answered.
      const actionId = newId('act');
      await tx.insert(agentActions).values({
        id: actionId,
        workshopId,
        kind: 'alert',
        lotId: input.lotId ?? null,
        partyId,
        title: `${p.name} raised a complaint`,
        body: `"${input.text}" Answer by ${dueDate}.`,
        reason: 'A complaint must be answered within 90 days',
        data: { key: `grievance:${id}`, grievanceId: id },
        source: 'rule',
      });
      await this.events.append(tx, workshopId, { type: 'agent.drafted', lotId: input.lotId ?? null, data: { actionId, kind: 'alert', title: `${p.name} raised a complaint`, source: 'rule', model: null } });
      return g!;
    });
    return this.view(row);
  }

  async forParty(workshopId: string, partyId: string) {
    const rows = await this.db.select().from(grievances).where(and(eq(grievances.workshopId, workshopId), eq(grievances.partyId, partyId))).orderBy(desc(grievances.createdAt));
    return Promise.all(rows.map((g) => this.view(g)));
  }

  /** For the owner: open first (the oldest clock first), then answered, each with the person. */
  async list(workshopId: string, status?: GrievanceRow['status']) {
    const where = status ? and(eq(grievances.workshopId, workshopId), eq(grievances.status, status)) : eq(grievances.workshopId, workshopId);
    const rows = await this.db.select().from(grievances).where(where).orderBy(desc(grievances.createdAt));
    const people = rows.length ? await this.db.select({ id: parties.id, name: parties.name, language: parties.language }).from(parties).where(inArray(parties.id, [...new Set(rows.map((r) => r.partyId))])) : [];
    const views = await Promise.all(rows.map(async (g) => ({ ...(await this.view(g)), party: people.find((p) => p.id === g.partyId) ?? { id: g.partyId, name: '', language: 'en' as const } })));
    return views.sort((a, b) => (a.status === b.status ? (a.status === 'open' ? a.dueDate.localeCompare(b.dueDate) : 0) : a.status === 'open' ? -1 : 1));
  }

  /** The owner's answer stops the clock, is chained, and goes to the karigar in his language. */
  async answer(workshopId: string, id: string, answer: string, by: string) {
    const [g] = await this.db.select().from(grievances).where(and(eq(grievances.workshopId, workshopId), eq(grievances.id, id)));
    if (!g) throw notFound('Complaint');
    if (g.status === 'answered') throw new AppError('ALREADY_ANSWERED', 'This complaint was already answered');
    const at = new Date();
    const late = istDay(at) > g.dueDate;
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx.update(grievances).set({ status: 'answered', answer, answeredAt: at, answeredBy: by }).where(eq(grievances.id, id)).returning();
      await this.events.append(tx, workshopId, { type: 'grievance.answered', lotId: g.lotId, data: { grievanceId: id, partyId: g.partyId, answer, late, by } });
      const alerts = await tx.select().from(agentActions).where(and(eq(agentActions.workshopId, workshopId), eq(agentActions.kind, 'alert'), eq(agentActions.status, 'pending')));
      for (const a of alerts.filter((x) => (x.data as { key?: string }).key === `grievance:${id}`)) {
        await tx.update(agentActions).set({ status: 'approved', decidedAt: at, decidedBy: by }).where(eq(agentActions.id, a.id));
        await this.events.append(tx, workshopId, { type: 'agent.approved', lotId: a.lotId, data: { actionId: a.id, kind: 'alert', edited: false, by } });
      }
      return r!;
    });
    const p = await this.privacy.party(workshopId, g.partyId);
    const ws = await this.privacy.workshopName(workshopId);
    const link = this.links.accountUrl(this.links.sign({ kind: 'account', partyId: p.id, workshopId }, 90));
    await this.outbox.toParty(p, { purpose: 'grievance_answer', body: grievanceAnswerText(p.language, ws, answer), template: { params: [ws, answer] }, lotId: g.lotId, link });
    return { ...(await this.view(row)), party: { id: p.id, name: p.name, language: p.language } };
  }
}
