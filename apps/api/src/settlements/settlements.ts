import { Body, Controller, Get, Inject, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { type MoneyNetting, fineOf, formatRupees, formatWeight, netMoney, settle } from '@otto/domain';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, parties, settlements } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { OutboxService } from '../messaging/outbox.js';
import { PrivacyService } from '../trust/privacy.service.js';
import { settlementReadyText } from '../messaging/texts.js';
import { type MoneyView, moneyLineView, paymentPart, paymentsFor, unsettledMoney } from '../money/money-read.js';
import { resolveNeedsYou } from '../agent/needs-you.js';

type Row = typeof settlements.$inferSelect;

/** A settlement's money part, line by line. Settlements made before money entries existed have none. */
function moneyPartView(money: MoneyNetting | undefined, labourPaise: number) {
  const m = money ?? { lines: [], deductedPaise: 0, netPaise: labourPaise, waiting: [], disputed: [] };
  return {
    money: {
      lines: m.lines.map(moneyLineView),
      deductedPaise: m.deductedPaise,
      deducted: formatRupees(m.deductedPaise),
      waiting: m.waiting.map(moneyLineView),
      disputed: m.disputed.map(moneyLineView),
    },
    labourPaise,
    netPaise: m.netPaise,
    net: formatRupees(m.netPaise),
  };
}

/**
 * A settlement as the apps see it. `payment` is set once he has approved it: what has been paid against
 * it (confirmed by him), what waits for his OK, and what is left.
 */
export function settlementView(s: Row, payments: MoneyView[] = []) {
  const data = s.data as ReturnType<typeof settle> & { money?: MoneyNetting };
  const money = moneyPartView(data.money, s.labourPaise);
  return {
    id: s.id,
    partyId: s.partyId,
    status: s.status,
    labour: formatRupees(s.labourPaise),
    saved: formatWeight(data.savedMg),
    over: formatWeight(data.overMg),
    /** Saved and over per metal: gold and silver never add. Older settlements have gold only. */
    byMetal: Object.fromEntries(
      Object.entries(data.byMetal ?? { gold: { savedMg: data.savedMg, overMg: data.overMg, fineShortMg: 0 } }).map(([m, t]) => [m, { saved: formatWeight(t.savedMg), over: formatWeight(t.overMg), fineShort: formatWeight(t.fineShortMg) }]),
    ),
    wastageIsWage: data.wastageIsWage,
    lines: data.lines.map((l) => ({
      ref: l.ref,
      item: l.item,
      metal: l.metal ?? 'gold',
      issued: formatWeight(l.issuedMg),
      piece: formatWeight(l.pieceMg),
      scrap: formatWeight(l.scrapMg),
      loss: formatWeight(l.lossMg),
      allowed: formatWeight(l.allowedMg),
      saved: formatWeight(l.savedMg),
      labour: formatRupees(l.labour),
      issuedFine: l.issuedFineMg == null ? null : formatWeight(l.issuedFineMg),
      returnedFine: l.returnedFineMg == null ? null : formatWeight(l.returnedFineMg),
      fineShort: l.fineShortMg == null ? null : formatWeight(l.fineShortMg),
      /** The labour rate this lot was paid at, per gram; null when no rate was agreed for its metal. Older settlements leave it out. */
      rate: l.labourRatePaise === undefined ? undefined : l.labourRatePaise == null ? null : `${formatRupees(l.labourRatePaise)}/g`,
      labourMissing: l.labourMissing ?? false,
    })),
    /** A silver lot here carries no labour because no silver rate was agreed. Set one before sending it. */
    silverLabourMissing: data.silverLabourMissing ?? false,
    ...money,
    payment: s.status === 'approved' ? paymentPart(money.netPaise, payments) : null,
    karigarNote: s.karigarNote,
    createdAt: s.createdAt,
    sentAt: s.sentAt,
    decidedAt: s.decidedAt,
  };
}

/** Settlements go to both parties for approval: the owner first, then the karigar, who sees every line. */
@Injectable()
export class SettlementsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly links: LinksService,
    private readonly outbox: OutboxService,
    private readonly privacy: PrivacyService,
  ) {}

  /** Lots with a confirmed returned piece that are not in any settlement yet (questioned ones are redone). */
  async unsettledLots(workshopId: string, partyId: string) {
    const used = await this.db.select({ lotIds: settlements.lotIds }).from(settlements).where(and(eq(settlements.partyId, partyId), ne(settlements.status, 'questioned')));
    const settled = new Set(used.flatMap((u) => u.lotIds as string[]));
    const locked = await lockedWeighings(this.db, workshopId, { partyId });
    const returned = [...new Set(locked.filter((w) => w.direction === 'return' && w.grossMg > 0).map((w) => w.lotId))].filter((id) => !settled.has(id));
    return { returned, locked };
  }

  async partiesToSettle(workshopId: string) {
    const ps = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), inArray(parties.type, ['karigar', 'specialist'])));
    const out = [];
    for (const p of ps) {
      const { returned } = await this.unsettledLots(workshopId, p.id);
      if (returned.length) out.push({ party: p, lotIds: returned });
    }
    return out;
  }

  /** Builds the settlement (code does every sum) as a draft, not yet sent to anyone. */
  async build(workshopId: string, partyId: string) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Party');
    const { returned, result } = await this.compute(workshopId, party);
    if (!returned.length) throw new AppError('NOTHING_TO_SETTLE', 'No confirmed returns waiting to be settled');
    // Money already given is taken off line by line; only entries he signed count. Unsigned and
    // disputed ones are listed in the settlement so both sides see them, never taken off.
    const money = netMoney(result.labourTotal, await unsettledMoney(this.db, workshopId, partyId));
    const id = newId('stl');
    const [row] = await this.db.insert(settlements).values({ id, workshopId, partyId, lotIds: returned, data: { ...result, money }, labourPaise: result.labourTotal }).returning();
    return { row: row!, party };
  }

  /**
   * What a settlement would say today, without saving anything: labour on confirmed returns not settled
   * yet, less the money he signed for. The owner's view of a karigar before the settlement is drafted.
   */
  async preview(workshopId: string, partyId: string) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Party');
    const { result } = await this.compute(workshopId, party);
    const money = netMoney(result.labourTotal, await unsettledMoney(this.db, workshopId, partyId));
    const view = settlementView({ id: 'preview', workshopId, partyId, lotIds: [], data: { ...result, money }, labourPaise: result.labourTotal, status: 'draft', karigarNote: null, createdAt: new Date(), sentAt: null, decidedAt: null });
    return { ...view, id: null, status: 'preview' as const, party: { id: party.id, name: party.name } };
  }

  /**
   * What the workshop owes each worker for work done, in paise: labour on confirmed returns not in a
   * settlement yet, less the money he signed for, plus settlements drafted or sent to him that he has
   * not decided, plus what is left to pay on settlements he approved (a payment counts once he confirms
   * it). Never below zero: a worker who got more in advances than he earned is owed nothing.
   */
  async owedByParty(workshopId: string): Promise<Map<string, number>> {
    const ps = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), inArray(parties.type, ['karigar', 'specialist'])));
    const open = await this.db.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), inArray(settlements.status, ['draft', 'sent', 'approved'])));
    const paid = await paymentsFor(this.db, open.filter((x) => x.status === 'approved').map((x) => x.id));
    const out = new Map<string, number>();
    for (const p of ps) {
      const { result } = await this.compute(workshopId, p);
      const now = netMoney(result.labourTotal, await unsettledMoney(this.db, workshopId, p.id)).netPaise;
      const mine = open.filter((x) => x.partyId === p.id);
      const drafted = mine.filter((x) => x.status !== 'approved').reduce((sum, x) => sum + settlementView(x).netPaise, 0);
      const left = mine.filter((x) => x.status === 'approved').reduce((sum, x) => sum + (settlementView(x, paid.get(x.id) ?? []).payment?.leftPaise ?? 0), 0);
      out.set(p.id, Math.max(0, now + drafted) + left);
    }
    return out;
  }

  private async compute(workshopId: string, party: typeof parties.$inferSelect) {
    const { returned, locked } = await this.unsettledLots(workshopId, party.id);
    const lotRows = returned.length ? await this.db.select().from(lots).where(inArray(lots.id, returned)) : [];
    const inputs = lotRows.map((l) => {
      const ws = locked.filter((w) => w.lotId === l.id);
      const issued = ws.filter((w) => w.direction === 'issue');
      const returned = ws.filter((w) => w.direction === 'return');
      return {
        lotId: l.id,
        ref: l.ref,
        item: l.item,
        metal: l.metal,
        issuedMg: issued.reduce((s, w) => s + w.grossMg, 0),
        // Labour and wastage are on net gold: stones in the pieces are not gold.
        pieceMg: returned.reduce((s, w) => s + w.grossMg - (w.stoneMg ?? 0), 0),
        scrapMg: returned.reduce((s, w) => s + w.scrapMg, 0),
        // Fine at each weighing's own touch; a touch-based lot credits pieces at the agreed touch.
        issuedFineMg: issued.reduce((s, w) => s + fineOf(w), 0),
        returnedFineMg: returned.reduce((s, w) => s + fineOf(w), 0),
        // Each lot is settled on the terms agreed when it was issued. A silver lot is paid at the silver rate
        // it was issued with, else the person's silver rate, else nothing (never at the gold rate).
        wastageBp: l.wastageBp ?? undefined,
        labourPaisePerGram: (l.metal === 'silver' ? l.silverLabourPaisePerGram : l.labourPaisePerGram) ?? undefined,
      };
    });
    const result = settle(inputs, { labourPaisePerGram: party.labourPaisePerGram, silverLabourPaisePerGram: party.silverLabourPaisePerGram, wastageBp: party.wastageBp, wastageIsWage: party.wastageIsWage });
    return { returned, result };
  }

  /** After the owner approves: send it to the karigar with a link to his account. */
  async send(workshopId: string, settlementId: string, userId: string) {
    const [s] = await this.db.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.id, settlementId)));
    if (!s) throw notFound('Settlement');
    const [p] = await this.db.select().from(parties).where(eq(parties.id, s.partyId));
    await this.db.transaction(async (tx) => {
      await tx.update(settlements).set({ status: 'sent', sentAt: new Date() }).where(eq(settlements.id, settlementId));
      await this.events.append(tx, workshopId, { type: 'settlement.sent', data: { settlementId, partyId: s.partyId, labour: s.labourPaise, by: userId } });
    });
    const link = this.links.accountUrl(this.links.sign({ kind: 'account', partyId: s.partyId, workshopId }, 90));
    const view = settlementView({ ...s, status: 'sent' });
    const body = settlementReadyText(p!.language, formatRupees(s.labourPaise), view.money.lines.length ? view.money.deducted : null, view.net, link);
    await this.outbox.toParty(p!, { purpose: 'settlement_ready', body, template: { params: [formatRupees(s.labourPaise), view.net] }, link, subject: settlementId });
    return view;
  }

  async decideByKarigar(workshopId: string, partyId: string, settlementId: string, decision: 'approve' | 'question', note?: string) {
    // A guardian's OK for anyone under 18, then the privacy notice, before he approves anything.
    await this.privacy.assertCanConfirm(partyId);
    return this.db.transaction(async (tx) => {
      const [s] = await tx.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.id, settlementId), eq(settlements.partyId, partyId))).for('update');
      if (!s) throw notFound('Settlement');
      if (s.status !== 'sent') throw new AppError('NOT_SENT', 'This settlement is not waiting for you');
      const status = decision === 'approve' ? 'approved' : 'questioned';
      const [row] = await tx.update(settlements).set({ status, karigarNote: note ?? null, decidedAt: new Date() }).where(eq(settlements.id, settlementId)).returning();
      await this.events.append(tx, workshopId, { type: `settlement.${status}`, data: { settlementId, partyId, note: note ?? null } });
      await resolveNeedsYou(tx, this.events, workshopId, { subject: 'settlement', id: settlementId, outcome: status });
      return settlementView(row!);
    });
  }

  async forParty(partyId: string) {
    const rows = await this.db.select().from(settlements).where(and(eq(settlements.partyId, partyId), ne(settlements.status, 'draft'))).orderBy(desc(settlements.createdAt));
    return this.withPayments(rows);
  }

  /** The owner's list, newest first. `?partyId=` for one person (his page shows what is left to pay). */
  async list(workshopId: string, partyId?: string) {
    const where = partyId ? and(eq(settlements.workshopId, workshopId), eq(settlements.partyId, partyId)) : eq(settlements.workshopId, workshopId);
    const rows = await this.db.select().from(settlements).where(where).orderBy(desc(settlements.createdAt));
    return this.withPayments(rows);
  }

  async get(workshopId: string, id: string) {
    const [row] = await this.db.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.id, id)));
    if (!row) throw notFound('Settlement');
    const [view] = await this.withPayments([row]);
    return view!;
  }

  private async withPayments(rows: Row[]) {
    const paid = await paymentsFor(this.db, rows.filter((r) => r.status === 'approved').map((r) => r.id));
    return rows.map((r) => settlementView(r, paid.get(r.id) ?? []));
  }
}

const decisionSchema = z.object({ decision: z.enum(['approve', 'question']), note: z.string().max(500).optional() });
const previewQuery = z.object({ partyId: z.string().min(1) });
const listQuery = z.object({ partyId: z.string().min(1).optional() });

@Controller()
export class SettlementsController {
  constructor(
    private readonly settlementsService: SettlementsService,
    private readonly links: LinksService,
  ) {}

  @Get('settlements')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.settlementsService.list(user.workshopId, q.partyId);
  }

  /** The settlement as it would be drafted now, money given taken off line by line. Saves nothing. */
  @Get('settlements/preview')
  preview(@CurrentUser() user: AuthUser, @Query({ schema: previewQuery }) q: z.infer<typeof previewQuery>) {
    return this.settlementsService.preview(user.workshopId, q.partyId);
  }

  /** One settlement, with what has been paid against it once he approved it. */
  @Get('settlements/:id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.settlementsService.get(user.workshopId, id);
  }

  /** The karigar approves or questions his settlement from his own account link. */
  @Public()
  @Post('account/settlements/:id')
  decide(@Query('t') token: string, @Param('id') id: string, @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>) {
    const claims = this.links.verify(token, 'account');
    return this.settlementsService.decideByKarigar(claims.workshopId, claims.partyId, id, body.decision, body.note);
  }
}

@Module({ controllers: [SettlementsController], providers: [SettlementsService], exports: [SettlementsService] })
export class SettlementsModule {}
