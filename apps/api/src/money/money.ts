import { Body, Controller, Get, HttpStatus, Inject, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { PAYMENT_MODES, type PaymentMode, checkMoneyEntry, checkPayment, confirmStep, formatRupees, netMoney } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AgentModule } from '../agent/agent.js';
import { AgentActionsService } from '../agent/agent-actions.service.js';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import type { Decision } from '../confirmations/confirmations.service.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, moneyEntries, parties, settlements, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { todayIst } from '../lots/lots.js';
import { OutboxService } from '../messaging/outbox.js';
import { PrivacyService } from '../trust/privacy.service.js';
import { moneyConfirmText, moneyKindText, moneyReadBackText, moneyReceiptText, paymentConfirmText, paymentModeText, paymentReceiptText } from '../messaging/texts.js';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { SettlementsModule, settlementView } from '../settlements/settlements.js';
import { moneyWithConfirmations, paymentsFor, unsettledMoney } from './money-read.js';

export interface NewMoneyEntry {
  partyId: string;
  kind: 'advance' | 'part_payment';
  amountPaise: number;
  date?: string;
  note?: string | null;
  clientId?: string | null;
}

/** A payment against a settlement he approved. TDS is what the owner took off, as he writes it; Otto never works it out. */
export interface NewPayment {
  amountPaise: number;
  mode: PaymentMode;
  date?: string;
  reference?: string | null;
  tdsPaise?: number | null;
  note?: string | null;
  clientId?: string | null;
}

const PAYMENT_ERRORS: Record<string, [string, string, HttpStatus]> = {
  NOTHING_LEFT: ['NOTHING_LEFT', 'This settlement is paid already, or the rest waits for his OK.', HttpStatus.CONFLICT],
  MORE_THAN_LEFT: ['PAYMENT_MORE_THAN_LEFT', 'This is more than is left to pay on the settlement, counting payments that wait for his OK.', HttpStatus.BAD_REQUEST],
};

/**
 * Advances and part payments as signed entries. The owner records one; it waits for the karigar's
 * OK on WhatsApp, by link or at the bench, exactly like a weighing, then locks or goes to dispute.
 * Only locked entries are taken off his labour at settlement.
 */
@Injectable()
export class MoneyService {
  private readonly log = new Logger('Money');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly events: EventsService,
    private readonly links: LinksService,
    private readonly outbox: OutboxService,
    private readonly actions: AgentActionsService,
    private readonly privacy: PrivacyService,
  ) {}

  /** The entry, the karigar it belongs to, and the workshop's name for his messages. */
  async counterparty(moneyId: string) {
    const [row] = await this.db.select({ entry: moneyEntries, party: parties, workshopName: workshops.name }).from(moneyEntries).innerJoin(parties, eq(parties.id, moneyEntries.partyId)).innerJoin(workshops, eq(workshops.id, moneyEntries.workshopId)).where(eq(moneyEntries.id, moneyId));
    if (!row) throw notFound('Money entry');
    return row;
  }

  async create(workshopId: string, user: AuthUser, input: NewMoneyEntry) {
    if (input.clientId) {
      const [again] = await this.db.select().from(moneyEntries).where(and(eq(moneyEntries.workshopId, workshopId), eq(moneyEntries.clientId, input.clientId)));
      if (again) return { ...(await this.get(workshopId, again.id)), replayed: true };
    }
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, input.partyId)));
    if (!party) throw notFound('Party');
    if (party.type === 'shop') throw new AppError('NOT_A_WORKER', 'Advances and part payments are recorded for karigars and specialists');
    const date = input.date ?? todayIst();
    const findings = checkMoneyEntry({ kind: input.kind, amountPaise: input.amountPaise, date }, todayIst());
    if (findings.length) throw new AppError('MONEY_INVALID', `This entry cannot be recorded: ${findings.join(', ')}`, HttpStatus.BAD_REQUEST, { findings });

    const id = newId('mny');
    await this.db.transaction(async (tx) => {
      await tx.insert(moneyEntries).values({ id, workshopId, partyId: party.id, clientId: input.clientId ?? null, kind: input.kind, amountPaise: input.amountPaise, date, note: input.note?.trim() || null, status: 'pending', createdBy: user.id });
      // The owner's side signs as it records, as with a weighing.
      await tx.insert(confirmations).values({ id: newId('cnf'), moneyEntryId: id, userId: user.id, side: 'giver', via: 'app', decision: 'ok' });
      await this.events.append(tx, workshopId, { type: 'money.recorded', data: { moneyId: id, partyId: party.id, kind: input.kind, amountPaise: input.amountPaise, date, note: input.note?.trim() || null, by: user.id } });
    });
    await this.requestConfirmation(id);
    return { ...(await this.get(workshopId, id)), replayed: false };
  }

  /**
   * Records a payment against a settlement he approved: cash, a bank transfer or UPI, part or whole.
   * It waits for his OK like any money entry and counts as paid only once he confirms it.
   */
  async recordPayment(workshopId: string, user: AuthUser, settlementId: string, input: NewPayment) {
    if (input.clientId) {
      const [again] = await this.db.select().from(moneyEntries).where(and(eq(moneyEntries.workshopId, workshopId), eq(moneyEntries.clientId, input.clientId)));
      if (again) return { ...(await this.get(workshopId, again.id)), replayed: true };
    }
    const date = input.date ?? todayIst();
    const id = newId('mny');
    await this.db.transaction(async (tx) => {
      // One payment at a time per settlement, so two at once cannot both take what is left.
      const [s] = await tx.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.id, settlementId))).for('update');
      if (!s) throw notFound('Settlement');
      if (s.status !== 'approved') throw new AppError('SETTLEMENT_NOT_APPROVED', 'A payment is recorded against a settlement he approved. This one is not approved yet.', HttpStatus.CONFLICT, { status: s.status });
      const view = settlementView(s, (await paymentsFor(tx, [s.id])).get(s.id) ?? []);
      const paid = view.payment!;
      const tdsPaise = input.tdsPaise ?? 0;
      const findings = checkPayment({ amountPaise: input.amountPaise, tdsPaise, mode: input.mode, date, reference: input.reference ?? null }, paid.openPaise, todayIst());
      if (findings.length) {
        const known = PAYMENT_ERRORS[findings[0]!];
        const details = { findings, leftPaise: paid.leftPaise, waitingPaise: paid.waitingPaise, openPaise: paid.openPaise };
        if (known) throw new AppError(known[0], known[1], known[2], details);
        throw new AppError('PAYMENT_INVALID', `This payment cannot be recorded: ${findings.join(', ')}`, HttpStatus.BAD_REQUEST, details);
      }
      const reference = input.reference?.trim() || null;
      const note = input.note?.trim() || null;
      await tx.insert(moneyEntries).values({
        id,
        workshopId,
        partyId: s.partyId,
        clientId: input.clientId ?? null,
        kind: 'payment',
        amountPaise: input.amountPaise,
        date,
        note,
        status: 'pending',
        createdBy: user.id,
        settlementId: s.id,
        mode: input.mode,
        reference,
        tdsPaise: tdsPaise || null,
      });
      // The owner's side signs as it records, as with any money entry.
      await tx.insert(confirmations).values({ id: newId('cnf'), moneyEntryId: id, userId: user.id, side: 'giver', via: 'app', decision: 'ok' });
      await this.events.append(tx, workshopId, {
        type: 'money.recorded',
        data: { moneyId: id, partyId: s.partyId, kind: 'payment', settlementId: s.id, amountPaise: input.amountPaise, tdsPaise: tdsPaise || null, mode: input.mode, reference, date, note, by: user.id },
      });
    });
    await this.requestConfirmation(id);
    return { ...(await this.get(workshopId, id)), replayed: false };
  }

  /** Sends him the entry with OK and Problem buttons, and a signed link to the confirm page as fallback. */
  async requestConfirmation(moneyId: string) {
    const { entry, party, workshopName } = await this.counterparty(moneyId);
    if (entry.status !== 'pending') return null;
    const token = this.links.sign({ kind: 'money', partyId: party.id, moneyId, workshopId: entry.workshopId }, 7);
    const amount = formatRupees(entry.amountPaise);
    const link = this.links.confirmUrl(token);
    const body =
      entry.kind === 'payment'
        ? paymentConfirmText(party.language, { workshop: workshopName, amount, mode: entry.mode ?? 'cash', date: entry.date, reference: entry.reference, tds: entry.tdsPaise ? formatRupees(entry.tdsPaise) : null, link })
        : moneyConfirmText(party.language, { workshop: workshopName, kind: entry.kind, amount, date: entry.date, note: entry.note, link });
    // The entry stays pending whatever happens here; the link and the bench still work.
    return this.outbox.toParty(party, {
      purpose: 'confirm_money',
      body,
      buttons: [
        { id: `ok:${moneyId}`, title: 'OK' },
        { id: `problem:${moneyId}`, title: 'Problem' },
      ],
      template: { params: [moneyKindText(party.language, entry.kind), amount, entry.date], quickReplies: [`ok:${moneyId}`, `problem:${moneyId}`] },
      link,
      // An alert to the owner about this entry resolves itself once he signs it.
      subject: moneyId,
    });
  }

  /** A voice reply about money is read back with buttons; only the tap locks. */
  async sendReadBack(moneyId: string, heard: string, intent: 'ok' | 'problem', inReplyTo: string | null = null) {
    const { entry, party } = await this.counterparty(moneyId);
    if (entry.status !== 'pending') return null;
    const body = moneyReadBackText(party.language, heard, intent, entry.kind, formatRupees(entry.amountPaise));
    return this.outbox.toParty(party, {
      purpose: 'read_back',
      body,
      buttons: [
        { id: `ok:${moneyId}`, title: 'OK' },
        { id: `problem:${moneyId}`, title: 'Problem' },
      ],
      inReplyTo,
    });
  }

  /** The second signature. OK locks the entry; Problem marks it disputed and tells the owner. Deciding twice changes nothing. */
  async decide(moneyId: string, d: Decision) {
    // A guardian's OK for anyone under 18, then the privacy notice, before any confirmation.
    const { entry: current, party: who } = await this.counterparty(moneyId);
    if (current.status === 'pending') await this.privacy.assertCanConfirm(who.id);
    let changedTo: 'locked' | 'disputed' | null = null;
    const row = await this.db.transaction(async (tx) => {
      const [e] = await tx.select().from(moneyEntries).where(eq(moneyEntries.id, moneyId)).for('update');
      if (!e) throw notFound('Money entry');
      const step = confirmStep(e.status, d.decision);
      if (!step.changed) return e;
      await tx.insert(confirmations).values({ id: newId('cnf'), moneyEntryId: moneyId, partyId: d.partyId ?? null, userId: d.userId ?? null, side: 'receiver', via: d.via, decision: d.decision, note: d.note ?? null });
      const [next] = await tx
        .update(moneyEntries)
        .set(step.status === 'locked' ? { status: 'locked', lockedAt: new Date() } : { status: 'disputed', disputeNote: d.note ?? 'Marked as a problem' })
        .where(eq(moneyEntries.id, moneyId))
        .returning();
      await this.events.append(tx, e.workshopId, {
        type: step.status === 'locked' ? 'money.locked' : 'money.disputed',
        data: { moneyId, partyId: e.partyId, kind: e.kind, amountPaise: e.amountPaise, date: e.date, via: d.via, byParty: d.partyId ?? null, byUser: d.userId ?? null, note: d.note ?? null, ...(e.settlementId ? { settlementId: e.settlementId } : {}) },
      });
      await resolveNeedsYou(tx, this.events, e.workshopId, { subject: 'money', id: moneyId, outcome: step.status as 'locked' | 'disputed' });
      changedTo = step.status as 'locked' | 'disputed';
      return next!;
    });
    if (changedTo === 'locked') await this.sendReceipt(moneyId).catch((error: unknown) => this.log.warn(`money receipt for ${moneyId} failed: ${error instanceof Error ? error.message : String(error)}`));
    if (changedTo === 'disputed') await this.tellOwner(moneyId).catch((error: unknown) => this.log.warn(`money dispute alert for ${moneyId} failed: ${error instanceof Error ? error.message : String(error)}`));
    return row;
  }

  /** After a lock: what was locked, and everything given since his last settlement (for a payment: paid and left). */
  private async sendReceipt(moneyId: string) {
    const { entry, party, workshopName } = await this.counterparty(moneyId);
    if (entry.kind === 'payment' && entry.settlementId) {
      const [s] = await this.db.select().from(settlements).where(eq(settlements.id, entry.settlementId));
      const paid = s ? settlementView(s, (await paymentsFor(this.db, [s.id])).get(s.id) ?? []).payment : null;
      if (!paid) return;
      const amount = formatRupees(entry.amountPaise);
      const body = paymentReceiptText(party.language, amount, entry.date, paid.paid, paid.left, workshopName);
      await this.outbox.toParty(party, { purpose: 'payment_receipt', body, template: { params: [amount, entry.date, paid.paid, paid.left, workshopName] } });
      return;
    }
    const open = netMoney(0, await unsettledMoney(this.db, entry.workshopId, party.id));
    const body = moneyReceiptText(party.language, entry.kind, formatRupees(entry.amountPaise), entry.date, formatRupees(open.deductedPaise), workshopName);
    await this.outbox.toParty(party, { purpose: 'money_receipt', body, template: { params: [moneyKindText(party.language, entry.kind), formatRupees(entry.amountPaise), entry.date, formatRupees(open.deductedPaise), workshopName] } });
  }

  /** A disputed entry is never netted; the owner sees it in Otto AI and records a corrected one. */
  private async tellOwner(moneyId: string) {
    const { entry, party } = await this.counterparty(moneyId);
    const what = entry.kind === 'advance' ? 'an advance' : entry.kind === 'payment' ? 'a settlement payment' : 'a part payment';
    await this.actions.draft(entry.workshopId, {
      kind: 'alert',
      partyId: party.id,
      title: `${party.name} said Problem to ${what} of ${formatRupees(entry.amountPaise)}`,
      body: entry.disputeNote ? `"${entry.disputeNote}"` : 'No note.',
      reason:
        entry.kind === 'payment'
          ? `Paid on ${entry.date} by ${paymentModeText('en', entry.mode ?? 'cash')}. It does not count as paid, so the settlement still shows it as owed. Talk to him, then record the payment he got.`
          : `Given on ${entry.date}. It is not taken off his labour. Talk to him, then record the right amount as a new entry.`,
      data: { key: `money-dispute:${moneyId}`, moneyId },
      source: 'rule',
    });
  }

  async list(workshopId: string, filter: { partyId?: string; status?: 'pending' | 'locked' | 'disputed'; kind?: 'advance' | 'part_payment' | 'payment' }) {
    return moneyWithConfirmations(this.db, workshopId, filter);
  }

  async get(workshopId: string, id: string) {
    const [view] = await moneyWithConfirmations(this.db, workshopId, { ids: [id] });
    if (!view) throw notFound('Money entry');
    return view;
  }
}

const createSchema = z.object({
  partyId: z.string().min(1),
  kind: z.enum(['advance', 'part_payment']),
  /** Whole paise; the domain refuses fractions, zero and anything over ₹10,00,000. */
  amountPaise: z.number(),
  date: z.string().optional(),
  note: z.string().max(200).optional(),
  clientId: z.string().min(8).max(64).optional(),
});
const listQuery = z.object({ partyId: z.string().optional(), status: z.enum(['pending', 'locked', 'disputed']).optional(), kind: z.enum(['advance', 'part_payment', 'payment']).optional() });
const paymentSchema = z.object({
  /** Whole paise; the domain refuses fractions, zero, anything over ₹10,00,000 and more than is left. */
  amountPaise: z.number(),
  mode: z.enum(PAYMENT_MODES),
  date: z.string().optional(),
  reference: z.string().max(200).optional(),
  /** TDS taken off this payment, in paise, as the owner writes it. It counts as paid for him. */
  tdsPaise: z.number().optional(),
  note: z.string().max(200).optional(),
  clientId: z.string().min(8).max(64).optional(),
});

@Controller('money')
export class MoneyController {
  constructor(private readonly money: MoneyService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.money.create(user.workshopId, user, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.money.list(user.workshopId, q);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.money.get(user.workshopId, id);
  }
}

/** Payments against a settlement he approved. Each waits for his OK; the settlement shows paid and left. */
@Controller('settlements')
export class SettlementPaymentsController {
  constructor(private readonly money: MoneyService) {}

  @Post(':id/payments')
  record(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: paymentSchema }) body: z.infer<typeof paymentSchema>) {
    return this.money.recordPayment(user.workshopId, user, id, body);
  }
}

@Module({ imports: [AgentModule, SettlementsModule], controllers: [MoneyController, SettlementPaymentsController], providers: [MoneyService], exports: [MoneyService] })
export class MoneyModule {}
