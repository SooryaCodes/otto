import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type NumberChangeAnswer, decideNumberChange, planNumberChange } from '@otto/domain';
import { and, desc, eq } from 'drizzle-orm';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/db.module.js';
import { numberChanges, parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { OutboxService } from '../messaging/outbox.js';
import {
  maskNumber,
  numberChangeAskText,
  numberChangeDoneText,
  numberChangeForcedText,
  numberChangeNoticeText,
  numberChangeRefusedText,
  numberChangedText,
} from '../messaging/texts.js';

type ChangeRow = typeof numberChanges.$inferSelect;
type PartyRow = typeof parties.$inferSelect;

/** The owner sees both numbers in full; he typed the new one and already holds the old. */
export function numberChangeView(c: ChangeRow) {
  return { id: c.id, partyId: c.partyId, from: c.fromNumber, to: c.toNumber, status: c.status, via: c.via, reason: c.reason, createdAt: c.createdAt, decidedAt: c.decidedAt };
}

const ERRORS: Record<string, [string, HttpStatus]> = {
  NOT_PENDING: ['This number change is not waiting any more', HttpStatus.CONFLICT],
  WRONG_NUMBER: ['Only a tap from the old number can confirm a number change', HttpStatus.FORBIDDEN],
  BAD_PIN: ['Wrong PIN', HttpStatus.UNAUTHORIZED],
  REASON_TOO_SHORT: ['Write why the number is changed without his confirmation (at least 10 letters)', HttpStatus.BAD_REQUEST],
};

/**
 * A WhatsApp number change is an entry both sides sign. The owner proposes; the number changes only
 * when the karigar confirms from his old number or at the bench with his PIN. If the old phone is lost
 * the owner forces it with a written reason, which goes into the chain and to both numbers.
 */
@Injectable()
export class NumberChangeService {
  private readonly log = new Logger('NumberChange');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly events: EventsService,
    private readonly outbox: OutboxService,
  ) {}

  private async workshopName(workshopId: string) {
    const [ws] = await this.db.select({ name: workshops.name }).from(workshops).where(eq(workshops.id, workshopId));
    return ws?.name ?? 'Your workshop';
  }

  async get(changeId: string) {
    const [row] = await this.db.select({ change: numberChanges, party: parties }).from(numberChanges).innerJoin(parties, eq(parties.id, numberChanges.partyId)).where(eq(numberChanges.id, changeId));
    if (!row) throw notFound('Number change');
    return row;
  }

  async pendingFor(partyId: string): Promise<ChangeRow | null> {
    const [row] = await this.db.select().from(numberChanges).where(and(eq(numberChanges.partyId, partyId), eq(numberChanges.status, 'pending'))).orderBy(desc(numberChanges.createdAt)).limit(1);
    return row ?? null;
  }

  /**
   * Proposes a new number. A person with no number yet gets it at once (there is no old phone to
   * confirm from). Otherwise it waits; a newer proposal replaces an older one still waiting.
   */
  async propose(workshopId: string, partyId: string, to: string | null, by: string | null) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Party');
    const plan = planNumberChange(party.whatsapp, to);
    if (plan === 'same') return { plan, change: await this.pendingFor(partyId) };

    const id = newId('num');
    const change = await this.db.transaction(async (tx) => {
      await tx.select().from(parties).where(eq(parties.id, partyId)).for('update');
      const older = await tx.select().from(numberChanges).where(and(eq(numberChanges.partyId, partyId), eq(numberChanges.status, 'pending')));
      for (const o of older) {
        await tx.update(numberChanges).set({ status: 'cancelled', decidedAt: new Date() }).where(eq(numberChanges.id, o.id));
        await this.events.append(tx, workshopId, { type: 'party.number_change_cancelled', data: { changeId: o.id, partyId, replacedBy: id, by } });
        await resolveNeedsYou(tx, this.events, workshopId, { subject: 'number_change', id: o.id, outcome: 'cancelled' });
      }
      if (plan === 'first') {
        const [row] = await tx.insert(numberChanges).values({ id, workshopId, partyId, fromNumber: null, toNumber: to, status: 'confirmed', via: 'first', requestedBy: by, decidedAt: new Date() }).returning();
        // A new number has no 24-hour window of its own until it writes in.
        await tx.update(parties).set({ whatsapp: to, lastInboundAt: null }).where(eq(parties.id, partyId));
        await this.events.append(tx, workshopId, { type: 'party.number_changed', data: { changeId: id, partyId, from: null, to, via: 'first', reason: null, by } });
        return row!;
      }
      const [row] = await tx.insert(numberChanges).values({ id, workshopId, partyId, fromNumber: party.whatsapp, toNumber: to, status: 'pending', requestedBy: by }).returning();
      await this.events.append(tx, workshopId, { type: 'party.number_change_proposed', data: { changeId: id, partyId, from: party.whatsapp, to, by } });
      return row!;
    });
    await this.tellProposed(party, change).catch((error: unknown) => this.log.warn(`number change notice for ${partyId} failed: ${error instanceof Error ? error.message : String(error)}`));
    return { plan, change };
  }

  /** A notice about a number change to one number, through the send policy (that number's own opt-in). */
  private tell(party: PartyRow, number: string, body: string, ws: string, change: ChangeRow) {
    return this.outbox.toParty(party, { purpose: 'number_changed', body, template: { params: [ws, maskNumber(change.fromNumber), maskNumber(change.toNumber)] } }, { number });
  }

  private async tellProposed(party: PartyRow, change: ChangeRow) {
    const ws = await this.workshopName(party.workshopId);
    if (change.status === 'confirmed') {
      if (change.toNumber) await this.tell(party, change.toNumber, numberChangedText(party.language, ws, null, change.toNumber), ws, change);
      return;
    }
    // The old number gets the buttons: only a tap from there, or his PIN at the bench, changes it.
    await this.outbox.toParty(
      party,
      {
        purpose: 'number_change_ask',
        body: numberChangeAskText(party.language, ws, change.toNumber),
        buttons: [
          { id: `ok:${change.id}`, title: 'OK' },
          { id: `problem:${change.id}`, title: 'Problem' },
        ],
        template: { params: [ws, maskNumber(change.toNumber)], quickReplies: [`ok:${change.id}`, `problem:${change.id}`] },
        subject: change.id,
      },
      { number: change.fromNumber },
    );
    if (change.toNumber) await this.tell(party, change.toNumber, numberChangeNoticeText(party.language, ws, change.toNumber), ws, change);
  }

  /**
   * Decides a waiting change. The rules (old number only, PIN, a written reason to force) are in
   * @otto/domain; this applies the outcome, chains it and tells both numbers.
   */
  async decide(changeId: string, answer: NumberChangeAnswer, who: { partyId?: string | null; userId?: string | null; recordAs?: 'demo' } = {}) {
    const result = await this.db.transaction(async (tx) => {
      const [c] = await tx.select().from(numberChanges).where(eq(numberChanges.id, changeId)).for('update');
      if (!c) throw notFound('Number change');
      const outcome = decideNumberChange(c, answer);
      if (!outcome.ok) {
        const [message, status] = ERRORS[outcome.code]!;
        throw new AppError(outcome.code, message, status);
      }
      const via = who.recordAs ?? answer.via;
      const reason = answer.via === 'forced' ? answer.reason.trim() : null;
      const [row] = await tx.update(numberChanges).set({ status: outcome.status, via, reason, decidedAt: new Date() }).where(eq(numberChanges.id, changeId)).returning();
      if (outcome.applies) {
        // The window the old number opened does not carry over: the new number has none until it writes in.
        await tx.update(parties).set({ whatsapp: c.toNumber, lastInboundAt: null }).where(eq(parties.id, c.partyId));
        await this.events.append(tx, c.workshopId, { type: 'party.number_changed', data: { changeId, partyId: c.partyId, from: c.fromNumber, to: c.toNumber, via, reason, byParty: who.partyId ?? null, byUser: who.userId ?? null } });
      } else {
        await this.events.append(tx, c.workshopId, { type: 'party.number_change_refused', data: { changeId, partyId: c.partyId, from: c.fromNumber, to: c.toNumber, via, byParty: who.partyId ?? null } });
      }
      await resolveNeedsYou(tx, this.events, c.workshopId, { subject: 'number_change', id: changeId, outcome: outcome.status });
      return row!;
    });
    await this.tellDecided(result).catch((error: unknown) => this.log.warn(`number change result for ${changeId} failed: ${error instanceof Error ? error.message : String(error)}`));
    return result;
  }

  /** The owner forces the change waiting for this person, because the old phone is gone. */
  async force(workshopId: string, partyId: string, reason: string, userId: string) {
    const pending = await this.pendingFor(partyId);
    if (!pending || pending.workshopId !== workshopId) throw new AppError('NOTHING_WAITING', 'No number change is waiting for this person. Propose the new number first.', HttpStatus.NOT_FOUND);
    return this.decide(pending.id, { via: 'forced', reason }, { userId });
  }

  private async tellDecided(change: ChangeRow) {
    const [party] = await this.db.select().from(parties).where(eq(parties.id, change.partyId));
    if (!party) return;
    const ws = await this.workshopName(change.workshopId);
    const both = async (body: string) => {
      if (change.fromNumber) await this.tell(party, change.fromNumber, body, ws, change);
      if (change.toNumber) await this.tell(party, change.toNumber, body, ws, change);
    };
    if (change.status === 'confirmed') await both(numberChangeDoneText(party.language, ws, change.fromNumber, change.toNumber));
    else if (change.status === 'forced') await both(numberChangeForcedText(party.language, ws, change.fromNumber, change.toNumber, change.reason ?? ''));
    else if (change.status === 'refused' && change.fromNumber) await this.tell(party, change.fromNumber, numberChangeRefusedText(party.language, ws, change.fromNumber, change.toNumber), ws, change);
  }

  /** Number changes waiting at the bench. The bench is a shared tablet, so numbers are masked. */
  async waitingAtBench(workshopId: string) {
    const rows = await this.db.select({ change: numberChanges, party: parties }).from(numberChanges).innerJoin(parties, eq(parties.id, numberChanges.partyId)).where(and(eq(numberChanges.workshopId, workshopId), eq(numberChanges.status, 'pending')));
    return rows.map((r) => ({ numberChangeId: r.change.id, party: { id: r.party.id, name: r.party.name, hasPin: r.party.benchPinHash != null }, from: maskNumber(r.change.fromNumber), to: maskNumber(r.change.toNumber), createdAt: r.change.createdAt }));
  }
}
