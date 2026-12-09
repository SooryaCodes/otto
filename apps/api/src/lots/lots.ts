import { Body, Controller, Get, HttpStatus, Inject, Injectable, Module, Param, Post, Query, Res } from '@nestjs/common';
import { type AwayPeriod, type IsoDate, type RiskLevel, daysBetween, formatTouch, formatWeight, judgeLoss, parseTouch, planBack, riskFor, wastageFor } from '@otto/domain';
import type { Response } from 'express';
import { and, asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, disputes, lots, orderLines, orders, parties, weighings } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { PrivacyService } from '../trust/privacy.service.js';
import { PlannerModule, PlannerService } from '../planner/planner.service.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { lotEvidenceFile } from './evidence-record.js';
import { lockedWeighings, lossView, lotLoss, lotTouchBp } from './ledger-read.js';
import { touchCheck, weighingExtras } from '../touch/touch-views.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const createOrderSchema = z.object({
  shopId: z.string(),
  ref: z.string().min(1).max(40),
  occasionDate: isoDate.optional(),
  lines: z
    .array(z.object({ item: z.string().min(1), qty: z.int().min(1).default(1), unit: z.enum(['piece', 'pair', 'set']).default('piece'), targetWeight: z.string().optional() }))
    .min(1),
});

const createLotSchema = z.object({
  orderId: z.string().optional(),
  karigarId: z.string(),
  item: z.string().min(1).max(80),
  metal: z.enum(['gold', 'silver']).default('gold'),
  purityPpt: z.int().min(1).max(1000).default(916),
  occasionDate: isoDate.optional(),
  dueDate: isoDate.optional(),
  /** Plain work, or work whose pieces come back with stones, kundan or enamel in them. */
  itemType: z.enum(['plain', 'stone_set', 'kundan', 'enamel']).default('plain'),
  /** The touch the metal is given out at, as the trade writes it: "91.70". Absent: the purity. */
  touch: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).optional(),
});

const listSchema = z.object({ status: z.enum(['open', 'closed']).optional(), karigarId: z.string().optional() });

export function todayIst(): IsoDate {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

type LotRow = typeof lots.$inferSelect;

@Injectable()
export class LotsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly privacy: PrivacyService,
    private readonly planner: PlannerService,
  ) {}

  async createOrder(user: AuthUser, input: z.infer<typeof createOrderSchema>) {
    const id = newId('ord');
    return this.db.transaction(async (tx) => {
      const [shop] = await tx.select().from(parties).where(and(eq(parties.id, input.shopId), eq(parties.workshopId, user.workshopId)));
      if (!shop || shop.type !== 'shop') throw new AppError('BAD_SHOP', 'Choose a shop for the order');
      await tx.insert(orders).values({ id, workshopId: user.workshopId, shopId: input.shopId, ref: input.ref, occasionDate: input.occasionDate ?? null });
      await tx.insert(orderLines).values(input.lines.map((l) => ({ id: newId('oln'), orderId: id, item: l.item, qty: l.qty, unit: l.unit })));
      await this.events.append(tx, user.workshopId, { type: 'order.created', data: { orderId: id, shopId: input.shopId, ref: input.ref, occasionDate: input.occasionDate ?? null, lines: input.lines, by: user.id } });
      return { id, ...input, status: 'open' as const };
    });
  }

  async listOrders(workshopId: string) {
    return this.db.select().from(orders).where(eq(orders.workshopId, workshopId)).orderBy(desc(orders.createdAt));
  }

  async create(user: AuthUser, input: z.infer<typeof createLotSchema>) {
    // Hallmarking days come from the usual centre's measured turnaround once it has three trips.
    const { settings, hallmark } = await this.planner.settingsFor(user.workshopId);
    return this.db.transaction(async (tx) => {
      const [karigar] = await tx.select().from(parties).where(and(eq(parties.id, input.karigarId), eq(parties.workshopId, user.workshopId)));
      if (!karigar || karigar.type === 'shop') throw new AppError('BAD_KARIGAR', 'Choose a karigar or specialist for the lot');
      // Nothing is issued to someone under 18 until their guardian agrees.
      this.privacy.assertCanIssue(karigar);
      let occasion = input.occasionDate ?? null;
      if (input.orderId && !occasion) {
        const [order] = await tx.select().from(orders).where(and(eq(orders.id, input.orderId), eq(orders.workshopId, user.workshopId)));
        if (!order) throw notFound('Order');
        occasion = order.occasionDate;
      }
      const due = input.dueDate ?? (occasion ? planBack(occasion, settings).dueFromKarigar : null);
      const workDays = due ? Math.max(0, daysBetween(todayIst(), due)) : null;
      const count = await tx.$count(lots, eq(lots.workshopId, user.workshopId));
      const id = newId('lot');
      const ref = `L${count + 1}`;
      let touchBp = input.purityPpt * 10;
      if (input.touch) {
        try {
          touchBp = parseTouch(input.touch);
        } catch {
          throw new AppError('BAD_TOUCH', 'Touch must be above 0 and at most 100, like 91.70');
        }
      }
      // The terms agreed today travel with the lot, so a later change to the person's terms does not reach back.
      // Wastage can differ by item type; the one that applied is the one the lot keeps.
      // A silver lot keeps the silver labour rate (null while none is agreed: it then carries no labour).
      const terms = {
        wastageBp: wastageFor(karigar, input.itemType),
        labourPaisePerGram: karigar.labourPaisePerGram,
        creditTouchBp: karigar.creditTouchBp,
        silverLabourPaisePerGram: input.metal === 'silver' ? karigar.silverLabourPaisePerGram : null,
      };
      const [row] = await tx
        .insert(lots)
        .values({ id, workshopId: user.workshopId, orderId: input.orderId ?? null, karigarId: input.karigarId, ref, item: input.item, metal: input.metal, purityPpt: input.purityPpt, occasionDate: occasion, dueDate: due, workDays, ...terms, itemType: input.itemType, touchBp })
        .returning();
      await this.events.append(tx, user.workshopId, {
        type: 'lot.opened',
        lotId: id,
        data: { ref, karigarId: input.karigarId, item: input.item, metal: input.metal, purityPpt: input.purityPpt, itemType: input.itemType, touch: formatTouch(touchBp), occasionDate: occasion, dueDate: due, workDays, hallmark: input.dueDate || !occasion ? null : { days: hallmark.days, source: hallmark.source, centre: hallmark.centre }, terms, by: user.id },
      });
      return this.view(row!, karigar.name, [], terms.wastageBp);
    });
  }

  async list(workshopId: string, filter: z.infer<typeof listSchema>) {
    const allowed = new Map((await this.db.select({ id: parties.id, bp: parties.wastageBp }).from(parties).where(eq(parties.workshopId, workshopId))).map((p) => [p.id, p.bp]));
    const conds = [eq(lots.workshopId, workshopId)];
    if (filter.status) conds.push(eq(lots.status, filter.status));
    if (filter.karigarId) conds.push(eq(lots.karigarId, filter.karigarId));
    const rows = await this.db
      .select({ lot: lots, karigarName: parties.name })
      .from(lots)
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(...conds))
      .orderBy(asc(lots.dueDate), desc(lots.createdAt));
    const locked = await lockedWeighings(this.db, workshopId, { lotIds: rows.map((r) => r.lot.id) });
    const away = await this.planner.confirmedAway(workshopId, [...new Set(rows.filter((r) => r.lot.status === 'open').map((r) => r.lot.karigarId))]);
    const views = rows.map((r) => this.view(r.lot, r.karigarName, locked.filter((w) => w.lotId === r.lot.id), r.lot.wastageBp ?? allowed.get(r.lot.karigarId), away.get(r.lot.karigarId)));
    const order: Record<RiskLevel, number> = { late: 0, watch: 1, on_track: 2 };
    return views.sort((a, b) => order[a.risk] - order[b.risk]);
  }

  async get(workshopId: string, id: string) {
    const [r] = await this.db
      .select({ lot: lots, karigar: parties })
      .from(lots)
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(eq(lots.workshopId, workshopId), eq(lots.id, id)));
    if (!r) throw notFound('Lot');
    const locked = await lockedWeighings(this.db, workshopId, { lotIds: [id] });
    const rows = await this.db.select().from(weighings).where(eq(weighings.lotId, id)).orderBy(asc(weighings.createdAt));
    const lotTouch = lotTouchBp(r.lot);
    const ws = await Promise.all(
      rows.map(async (w) => ({
        id: w.id,
        direction: w.direction,
        kind: w.kind,
        weight: w.weightMg == null ? null : formatWeight(w.weightMg),
        phoneReading: w.phoneReading,
        cloudReading: w.cloudReading,
        status: w.status,
        findings: w.findings,
        photoUrl: await this.files.url(w.photoKey),
        createdAt: w.createdAt,
        lockedAt: w.lockedAt,
        ...weighingExtras(w, lotTouch, w.slipKey ? await this.files.url(w.slipKey) : null),
      })),
    );
    const { settings, hallmark } = await this.planner.settingsFor(workshopId, id);
    const away = await this.planner.confirmedAway(workshopId, [r.lot.karigarId]);
    const superseded = new Set(
      rows.length
        ? (
            await this.db
              .select({ id: disputes.weighingId })
              .from(disputes)
              .where(and(inArray(disputes.weighingId, rows.map((w) => w.id)), isNotNull(disputes.correctionWeighingId)))
          ).map((d) => d.id)
        : [],
    );
    return {
      ...this.view(r.lot, r.karigar.name, locked, r.lot.wastageBp ?? r.karigar.wastageBp, away.get(r.lot.karigarId)),
      // Hallmarking days are the centre's measured turnaround once it has three trips, else the fixed allowance.
      plan: r.lot.occasionDate ? { ...planBack(r.lot.occasionDate, settings), hallmark } : null,
      weighings: ws,
      /** The touch given out against the lowest touch tested on a returned piece, with the agreed tolerance. */
      // A disputed weighing replaced by what both agreed no longer speaks for the lot's touch; its correction does.
      touchCheck: touchCheck(rows.filter((w) => !superseded.has(w.id)), lotTouch, r.karigar.touchToleranceBp),
    };
  }

  view(lot: LotRow, karigarName: string, locked: Awaited<ReturnType<typeof lockedWeighings>>, allowedBp?: number, away?: AwayPeriod[]) {
    const loss = lotLoss(locked);
    // Confirmed away days that push the work past its due date make the lot late before the date comes.
    const impact = this.planner.impact(lot, away, lot.reportedDone || loss.pieceMg > 0);
    return {
      id: lot.id,
      ref: lot.ref,
      karigar: { id: lot.karigarId, name: karigarName },
      item: lot.item,
      metal: lot.metal,
      purityPpt: lot.purityPpt,
      itemType: lot.itemType,
      /** The touch the metal was given out at ("91.70"). */
      touch: formatTouch(lotTouchBp(lot)),
      /** Touch-based settlement: returned pieces are credited at this touch. Null: at their tested touch. */
      creditTouch: lot.creditTouchBp == null ? null : formatTouch(lot.creditTouchBp),
      occasionDate: lot.occasionDate,
      dueDate: lot.dueDate,
      status: lot.status,
      /** The wastage allowance agreed when the lot was issued (basis points). */
      agreedWastageBp: allowedBp ?? null,
      issued: formatWeight(loss.issuedMg),
      returned: formatWeight(loss.pieceMg + loss.scrapMg),
      // Loss is final, and judged, only once the lot is closed (piece and scrap both back).
      loss: lot.status !== 'closed' || loss.pieceMg === 0 ? null : { ...lossView(loss), verdict: allowedBp == null ? null : judgeLoss(loss, allowedBp) },
      returnedSoFar: lot.status === 'closed' ? null : { piece: formatWeight(loss.pieceMg), scrap: formatWeight(loss.scrapMg) },
      /** Returned pieces with stones: gross on the scale, stones, and the net gold that counts. Null for plain work with no stones back. */
      stones: loss.stoneMg === 0 && lot.itemType === 'plain' ? null : { gross: formatWeight(loss.grossMg), stones: formatWeight(loss.stoneMg), net: formatWeight(loss.pieceMg) },
      /** Fine metal, each weighing at its own touch. */
      fine: { issued: formatWeight(loss.issuedFineMg), returned: formatWeight(loss.returnedFineMg), out: formatWeight(loss.lossFineMg) },
      risk: lot.status === 'closed' || !lot.dueDate ? ('on_track' as RiskLevel) : impact ? ('late' as RiskLevel) : riskFor(lot.dueDate, todayIst(), lot.reportedDone || loss.pieceMg > 0),
      /** Set when the karigar's away days push this lot past its due date: only the dates, never why. */
      away: impact ? { from: impact.away.from, to: impact.away.to, projected: impact.projected, lateByDays: impact.lateByDays } : null,
    };
  }

  /**
   * Weighings on this lot still waiting for a signature: pending, or disputed while the dispute is open.
   * A lot cannot close over them, or its "final" loss would change when one of them is decided.
   */
  async waitingOn(db: import('../db/db.module.js').DbOrTx, lotId: string): Promise<string[]> {
    const rows = await db
      .select({ id: weighings.id, status: weighings.status, stage: disputes.stage })
      .from(weighings)
      .leftJoin(disputes, eq(disputes.weighingId, weighings.id))
      .where(and(eq(weighings.lotId, lotId), inArray(weighings.status, ['pending', 'disputed'])));
    return [...new Set(rows.filter((r) => r.status === 'pending' || r.stage !== 'closed').map((r) => r.id))];
  }

  /** Closes a lot: its loss becomes final and is judged against terms. Refused while a weighing on it still waits. */
  async close(workshopId: string, lotId: string, by: string, tx?: import('../db/db.module.js').DbOrTx) {
    const run = async (db: import('../db/db.module.js').DbOrTx) => {
      const waiting = await this.waitingOn(db, lotId);
      if (waiting.length) {
        throw new AppError('WEIGHINGS_WAITING', 'Some weighings on this lot still wait for a confirmation or a dispute. Close it once they are decided.', HttpStatus.CONFLICT, { weighingIds: waiting });
      }
      const [row] = await db.update(lots).set({ status: 'closed', closedAt: new Date() }).where(and(eq(lots.workshopId, workshopId), eq(lots.id, lotId), eq(lots.status, 'open'))).returning();
      if (!row) return null;
      const locked = await lockedWeighings(db, workshopId, { lotIds: [lotId] });
      const loss = lotLoss(locked);
      await this.events.append(db, workshopId, { type: 'lot.closed', lotId, data: { ...lossView(loss), by } });
      // A re-plan or reminder for a lot that is finished is moot.
      await resolveNeedsYou(db, this.events, workshopId, { subject: 'lot', id: lotId, outcome: 'closed' });
      return row;
    };
    return tx ? run(tx) : this.db.transaction(run);
  }

  /**
   * After a return locks: scrap is weighed back last, so once scrap is locked and nothing else on the
   * lot waits, the lot is complete and closes. If a piece is still waiting, it closes when that locks.
   */
  async closeIfComplete(workshopId: string, lotId: string, db: import('../db/db.module.js').DbOrTx) {
    const [scrap] = await db
      .select({ id: weighings.id })
      .from(weighings)
      .where(and(eq(weighings.lotId, lotId), eq(weighings.direction, 'return'), eq(weighings.kind, 'scrap'), eq(weighings.status, 'locked')))
      .limit(1);
    if (!scrap || (await this.waitingOn(db, lotId)).length) return null;
    return this.close(workshopId, lotId, 'otto', db);
  }

  /** Weighings of a lot as stored facts: weights, photo hashes and every confirmation. */
  async weighingFacts(lotId: string) {
    const rows = await this.db.select().from(weighings).where(eq(weighings.lotId, lotId)).orderBy(asc(weighings.createdAt));
    const conf = rows.length ? await this.db.select().from(confirmations).where(inArray(confirmations.weighingId, rows.map((w) => w.id))) : [];
    return rows.map((w) => ({
      id: w.id,
      direction: w.direction,
      kind: w.kind,
      weight: w.weightMg == null ? null : formatWeight(w.weightMg),
      status: w.status,
      photoSha256: w.photoHash,
      touch: w.touchBp == null ? null : formatTouch(w.touchBp),
      slipSha256: w.slipHash,
      stones: w.stoneMg == null && w.stoneCount == null ? null : { count: w.stoneCount, weight: formatWeight(w.stoneMg ?? 0) },
      capturedAt: w.capturedAt,
      lockedAt: w.lockedAt,
      confirmations: conf.filter((c) => c.weighingId === w.id).map((c) => ({ side: c.side, via: c.via, decision: c.decision, partyId: c.partyId, userId: c.userId, at: c.createdAt })),
    }));
  }

  async openLotIds(workshopId: string) {
    const rows = await this.db.select({ id: lots.id }).from(lots).where(and(eq(lots.workshopId, workshopId), eq(lots.status, 'open')));
    return rows.map((r) => r.id);
  }

  async byIds(ids: string[]) {
    return ids.length ? this.db.select().from(lots).where(inArray(lots.id, ids)) : [];
  }
}

@Controller()
export class LotsController {
  constructor(
    private readonly lotsService: LotsService,
    private readonly events: EventsService,
  ) {}

  @Post('orders')
  createOrder(@CurrentUser() user: AuthUser, @Body({ schema: createOrderSchema }) body: z.infer<typeof createOrderSchema>) {
    return this.lotsService.createOrder(user, body);
  }

  @Get('orders')
  listOrders(@CurrentUser() user: AuthUser) {
    return this.lotsService.listOrders(user.workshopId);
  }

  @Post('lots')
  create(@CurrentUser() user: AuthUser, @Body({ schema: createLotSchema }) body: z.infer<typeof createLotSchema>) {
    return this.lotsService.create(user, body);
  }

  @Get('lots')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.lotsService.list(user.workshopId, q);
  }

  @Get('lots/:id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.lotsService.get(user.workshopId, id);
  }

  @Get('lots/:id/events')
  async lotEvents(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const { events, verify } = await this.events.forLot(user.workshopId, id);
    return { events, verify };
  }

  /**
   * Everything about one lot as a file someone else can check: the lot, each weighing with its photo
   * hash and who confirmed it, and its events with their chain hashes, plus the SHA-256 of the record
   * and the head of the workshop chain. These are the facts a Section 63(4) certificate asks for.
   */
  @Get('lots/:id/evidence')
  async evidence(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const file = await lotEvidenceFile(this.lotsService, this.events, user.workshopId, id);
    res.setHeader('Content-Disposition', `attachment; filename="otto-evidence-${file.record.lot ? (file.record.lot as { ref: string }).ref : id}.json"`);
    return file;
  }

  @Post('lots/:id/close')
  async close(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const row = await this.lotsService.close(user.workshopId, id, user.id);
    if (!row) throw new AppError('NOT_OPEN', 'This lot is already closed or does not exist');
    return this.lotsService.get(user.workshopId, id);
  }

  @Get('events/verify')
  verify(@CurrentUser() user: AuthUser) {
    return this.events.verify(user.workshopId);
  }
}

@Module({ imports: [PlannerModule], controllers: [LotsController], providers: [LotsService], exports: [LotsService] })
export class LotsModule {}
