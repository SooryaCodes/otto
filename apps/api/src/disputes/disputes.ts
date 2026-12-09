import { Body, Controller, Get, Inject, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { type CheckFinding, canAdvanceDispute, disputeActions, disputeLadder, formatCarats, formatTouch, formatWeight, parseTouch, parseWeight } from '@otto/domain';
import { and, asc, desc, eq, inArray, ne, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { AppError, notFound } from '../common/errors.js';
import { ConfirmationsService } from '../confirmations/confirmations.service.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, disputes, events, lots, parties, users, weighings } from '../db/schema.js';
import { newId } from '../common/ids.js';
import { EventsService } from '../events/events.service.js';
import { lotTouchBp } from '../lots/ledger-read.js';
import { purityLabel } from '../messaging/texts.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { WeighingsModule } from '../weighings/weighings.js';

const touchText = z.string().regex(/^\d{1,3}(\.\d{1,2})?$/);
const advanceSchema = z.object({
  stage: z.enum(['third_scale', 'assay', 'neutral_person']),
  note: z.string().max(500),
  /** For a melt and fire assay: the centre both sides named. */
  assayCentre: z.string().min(2).max(120).optional(),
});
const assaySchema = z.object({
  /** The fire assay result as the certificate prints it: "91.45". */
  touch: touchText,
  note: z.string().max(500).optional(),
});
const closeSchema = z.object({
  outcome: z.string().min(3).max(500),
  /** The weight both sides accept after the third scale or the neutral person. */
  agreedWeight: z.string().regex(/^\d{1,5}\.\d{3}$/).optional(),
  /** The touch both sides accept, usually the assay result. The tested touch stays in the log. */
  agreedTouch: touchText.optional(),
});
const listSchema = z.object({
  /** open: not closed yet. closed: decided. */
  status: z.enum(['open', 'closed']).optional(),
  lotId: z.string().min(1).optional(),
  partyId: z.string().min(1).optional(),
});
const openSchema = z.object({
  weighingId: z.string(),
  reason: z.string().min(3).max(500),
  /** weight or touch. Absent: touch when the Checker flagged the touch, else weight. */
  kind: z.enum(['weight', 'touch']).optional(),
});

function touchBp(text: string): number {
  try {
    return parseTouch(text);
  } catch {
    throw new AppError('BAD_TOUCH', 'Touch must be above 0 and at most 100, like 91.45');
  }
}

/** The finding a correction carries, so every screen can say where its weight came from. */
export const AGREED_AFTER_DISPUTE = 'AGREED_AFTER_DISPUTE';

/**
 * Numbers apart: the usual gap between the two scales first, then a third scale both named,
 * then a neutral person both named. Every step is kept. Closing is always a person's decision.
 * Locked means locked: closing never changes or locks the disputed weighing. What both agreed is
 * a new weighing that the karigar confirms by WhatsApp, link or bench, like any other.
 */
@Injectable()
export class DisputesService {
  private readonly log = new Logger('Disputes');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly confirmations: ConfirmationsService,
    @Inject(FILE_STORE) private readonly files: FileStore,
  ) {}

  /** Newest first. Filters: open or closed, one lot, one person. */
  async list(workshopId: string, filter: z.infer<typeof listSchema> = {}) {
    const conds: SQL[] = [eq(disputes.workshopId, workshopId)];
    if (filter.status === 'open') conds.push(ne(disputes.stage, 'closed'));
    if (filter.status === 'closed') conds.push(eq(disputes.stage, 'closed'));
    if (filter.lotId) conds.push(eq(weighings.lotId, filter.lotId));
    if (filter.partyId) conds.push(eq(lots.karigarId, filter.partyId));
    const rows = await this.db
      .select({ d: disputes, w: weighings, lot: lots, party: parties })
      .from(disputes)
      .innerJoin(weighings, eq(weighings.id, disputes.weighingId))
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(...conds))
      .orderBy(desc(disputes.createdAt));
    const ids = rows.map((r) => r.d.correctionWeighingId).filter((id): id is string => !!id);
    const corrections = new Map((ids.length ? await this.db.select().from(weighings).where(inArray(weighings.id, ids)) : []).map((c) => [c.id, c]));
    return rows.map(({ d, w, lot, party }) => ({
      id: d.id,
      kind: d.kind,
      stage: d.stage,
      reason: d.reason,
      outcome: d.outcome,
      assay: d.assayCentre ? { centre: d.assayCentre, touch: d.assayTouchBp == null ? null : formatTouch(d.assayTouchBp), note: d.assayNote, at: d.assayAt } : null,
      weighing: { id: w.id, weight: w.weightMg == null ? null : formatWeight(w.weightMg), touch: w.touchBp == null ? null : formatTouch(w.touchBp), status: w.status, direction: w.direction },
      correction: correctionView(d.correctionWeighingId ? corrections.get(d.correctionWeighingId) : undefined),
      lot: { id: lot.id, ref: lot.ref, item: lot.item },
      party: { id: party.id, name: party.name },
      /** Who raised it: the karigar (Problem), or the workshop on a weighing still waiting. */
      openedBy: d.openedBy === party.id ? ('karigar' as const) : ('workshop' as const),
      createdAt: d.createdAt,
      closedAt: d.closedAt,
    }));
  }

  /**
   * One dispute for its screen: the weighing as read, what each side said and when, every step with
   * its note, the steps of its ladder, what the workshop may do now, and the agreed entry with its status.
   */
  async detail(workshopId: string, id: string) {
    const [r] = await this.db
      .select({ d: disputes, w: weighings, lot: lots, party: parties })
      .from(disputes)
      .innerJoin(weighings, eq(weighings.id, disputes.weighingId))
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(eq(disputes.workshopId, workshopId), eq(disputes.id, id)));
    if (!r) throw notFound('Dispute');
    const { d, w, lot, party } = r;
    const [c] = d.correctionWeighingId ? await this.db.select().from(weighings).where(eq(weighings.id, d.correctionWeighingId)) : [];
    const signed = await this.db
      .select()
      .from(confirmations)
      .where(inArray(confirmations.weighingId, c ? [w.id, c.id] : [w.id]))
      .orderBy(asc(confirmations.createdAt));
    const userIds = [...new Set([...signed.map((s) => s.userId), d.openedBy].filter((x): x is string => !!x))];
    const names = new Map((userIds.length ? await this.db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds)) : []).map((u) => [u.id, u.name]));
    const said = (weighingId: string) =>
      signed
        .filter((s) => s.weighingId === weighingId)
        .map((s) => ({
          side: s.side,
          name: s.partyId ? party.name : (s.userId && names.get(s.userId)) || null,
          decision: s.decision,
          via: s.via,
          note: s.note,
          at: s.createdAt,
        }));
    const openedBy = d.openedBy === party.id ? ('karigar' as const) : ('workshop' as const);
    // The workshop raised it on a weighing still waiting: its words are the reason, not a signature.
    const saidOnRead = [
      ...said(w.id),
      ...(openedBy === 'workshop' ? [{ side: 'giver' as const, name: names.get(d.openedBy) ?? null, decision: 'problem' as const, via: 'app' as const, note: d.reason, at: d.createdAt }] : []),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());

    // Every step from the workshop's chain, so the screen shows the same record the evidence file does.
    const chained = await this.db
      .select({ type: events.type, payload: events.payload, at: events.createdAt })
      .from(events)
      .where(and(eq(events.workshopId, workshopId), eq(events.lotId, w.lotId), inArray(events.type, ['weighing.disputed', 'dispute.advanced', 'dispute.assayed', 'dispute.closed'])))
      .orderBy(asc(events.seq));
    const steps = chained
      .map((e) => ({ type: e.type, data: (e.payload as { data: Record<string, unknown> }).data, at: e.at }))
      .filter((e) => e.data.disputeId === id)
      .map((e) => {
        const by = typeof e.data.by === 'string' ? (names.get(e.data.by) ?? null) : null;
        const text = (k: string) => (typeof e.data[k] === 'string' ? (e.data[k] as string) : null);
        if (e.type === 'weighing.disputed') return { kind: 'opened' as const, stage: 'scale_gap' as const, note: text('note') ?? d.reason, at: e.at, by: openedBy === 'karigar' ? party.name : (names.get(d.openedBy) ?? null) };
        if (e.type === 'dispute.advanced') return { kind: 'moved' as const, stage: text('stage') as typeof d.stage, note: text('note'), centre: text('assayCentre'), at: e.at, by };
        if (e.type === 'dispute.assayed') return { kind: 'assayed' as const, stage: 'assay' as const, note: text('note'), touch: text('touch'), centre: text('centre'), at: e.at, by };
        return { kind: 'closed' as const, stage: 'closed' as const, note: text('outcome'), weight: text('agreedWeight'), touch: text('agreedTouch'), at: e.at, by };
      });
    const reached = steps.map((s) => s.stage);
    return {
      id: d.id,
      kind: d.kind,
      stage: d.stage,
      reason: d.reason,
      outcome: d.outcome,
      openedBy,
      createdAt: d.createdAt,
      closedAt: d.closedAt,
      /** The steps that settle this kind, in order; the screen marks where it is. */
      ladder: disputeLadder(d.kind, reached),
      /** The usual gap both sides accept: between their scales for a weight, between their tests for a touch. */
      usualGap: d.kind === 'weight' ? formatWeight(party.scaleGapMg) : formatTouch(party.touchToleranceBp),
      assay: d.assayCentre ? { centre: d.assayCentre, touch: d.assayTouchBp == null ? null : formatTouch(d.assayTouchBp), note: d.assayNote, at: d.assayAt } : null,
      weighing: {
        id: w.id,
        direction: w.direction,
        kind: w.kind,
        weight: w.weightMg == null ? null : formatWeight(w.weightMg),
        touch: w.touchBp == null ? null : formatTouch(w.touchBp),
        status: w.status,
        photoUrl: await this.files.url(w.photoKey),
        slipUrl: w.slipKey ? await this.files.url(w.slipKey) : null,
        phoneReading: w.phoneReading,
        cloudReading: w.cloudReading,
        stones: w.stoneMg == null && w.stoneCount == null ? null : { count: w.stoneCount, weight: formatWeight(w.stoneMg ?? 0), carats: formatCarats(w.stoneMg ?? 0) },
        findings: w.findings as CheckFinding[],
        capturedAt: w.capturedAt,
        createdAt: w.createdAt,
        said: saidOnRead,
      },
      correction: c ? { ...correctionView(c)!, createdAt: c.createdAt, lockedAt: c.lockedAt, said: said(c.id) } : null,
      lot: { id: lot.id, ref: lot.ref, item: lot.item, metal: lot.metal, purity: purityLabel(lot.purityPpt), touch: formatTouch(lotTouchBp(lot)) },
      party: { id: party.id, name: party.name, language: party.language },
      steps,
      /** What the workshop may do now (rules in @otto/domain). */
      actions: disputeActions({ stage: d.stage, kind: d.kind, assayRecorded: d.assayTouchBp != null }),
    };
  }

  /** The owner raises a problem on a weighing still waiting for the other side (a touch flag, say). */
  async open(user: AuthUser, input: z.infer<typeof openSchema>) {
    return this.db.transaction(async (tx) => {
      const [w] = await tx.select().from(weighings).where(and(eq(weighings.workshopId, user.workshopId), eq(weighings.id, input.weighingId))).for('update');
      if (!w) throw notFound('Weighing');
      if (w.status !== 'pending') throw new AppError('NOT_PENDING', 'Only a weighing waiting for a confirmation can be disputed. A locked one is corrected by a new entry.');
      const flagged = (w.findings as { code: string }[]).some((f) => f.code === 'TOUCH_BELOW_ISSUE');
      const kind = input.kind ?? (flagged ? 'touch' : 'weight');
      const id = newId('dsp');
      await tx.update(weighings).set({ status: 'disputed' }).where(eq(weighings.id, w.id));
      const [row] = await tx.insert(disputes).values({ id, workshopId: user.workshopId, weighingId: w.id, kind, openedBy: user.id, reason: input.reason }).returning();
      await this.events.append(tx, user.workshopId, { type: 'weighing.disputed', lotId: w.lotId, data: { weighingId: w.id, disputeId: id, kind, via: 'app', userId: user.id, note: input.reason } });
      // It no longer waits for his OK, so "give him this link" is moot. A touch alert stays until the dispute closes.
      await resolveNeedsYou(tx, this.events, user.workshopId, { subject: 'weighing', id: w.id, outcome: 'disputed' });
      return row!;
    });
  }

  /** The melt and fire assay result from the named centre. It is recorded; closing the dispute is still a person's decision. */
  async assay(user: AuthUser, id: string, input: z.infer<typeof assaySchema>) {
    const bp = touchBp(input.touch);
    return this.db.transaction(async (tx) => {
      const [d] = await tx.select().from(disputes).where(and(eq(disputes.workshopId, user.workshopId), eq(disputes.id, id))).for('update');
      if (!d) throw notFound('Dispute');
      if (d.stage !== 'assay') throw new AppError('NOT_AT_ASSAY', 'Send the dispute to an assay centre first');
      const [row] = await tx.update(disputes).set({ assayTouchBp: bp, assayNote: input.note ?? null, assayAt: new Date() }).where(eq(disputes.id, id)).returning();
      const [w] = await tx.select().from(weighings).where(eq(weighings.id, d.weighingId));
      await this.events.append(tx, user.workshopId, {
        type: 'dispute.assayed',
        lotId: w?.lotId ?? null,
        data: { disputeId: id, centre: d.assayCentre, touch: formatTouch(bp), testedTouch: w?.touchBp == null ? null : formatTouch(w.touchBp), note: input.note ?? null, by: user.id },
      });
      return row!;
    });
  }

  async advance(user: AuthUser, id: string, input: z.infer<typeof advanceSchema>) {
    return this.db.transaction(async (tx) => {
      const [d] = await tx.select().from(disputes).where(and(eq(disputes.workshopId, user.workshopId), eq(disputes.id, id))).for('update');
      if (!d) throw notFound('Dispute');
      if (d.stage === 'closed') throw new AppError('CLOSED', 'This dispute is closed');
      if (!canAdvanceDispute(d.stage, input.stage)) throw new AppError('BAD_STAGE', 'Disputes only move forward');
      if (input.stage === 'assay' && !input.assayCentre) throw new AppError('ASSAY_CENTRE', 'Name the assay centre both sides agreed on');
      const assayCentre = input.stage === 'assay' ? input.assayCentre! : d.assayCentre;
      const [row] = await tx.update(disputes).set({ stage: input.stage, assayCentre }).where(eq(disputes.id, id)).returning();
      const [w] = await tx.select().from(weighings).where(eq(weighings.id, d.weighingId));
      await this.events.append(tx, user.workshopId, {
        type: 'dispute.advanced',
        lotId: w?.lotId ?? null,
        data: { disputeId: id, stage: input.stage, note: input.note, assayCentre: input.stage === 'assay' ? assayCentre : undefined, by: user.id },
      });
      return row!;
    });
  }

  /**
   * Closes the dispute with the outcome a person decided. With an agreed weight or touch, the disputed
   * weighing stays exactly as it was read (still disputed, never counted); what both agreed becomes a
   * new weighing, signed by the owner as he closes, that waits for the karigar's OK. Only his OK locks it.
   */
  async close(user: AuthUser, id: string, input: z.infer<typeof closeSchema>) {
    const agreedMg = input.agreedWeight ? parseWeight(input.agreedWeight) : null;
    const agreedTouchBp = input.agreedTouch ? touchBp(input.agreedTouch) : null;
    const { row, correction } = await this.db.transaction(async (tx) => {
      const [d] = await tx.select().from(disputes).where(and(eq(disputes.workshopId, user.workshopId), eq(disputes.id, id))).for('update');
      if (!d) throw notFound('Dispute');
      if (d.stage === 'closed') throw new AppError('CLOSED', 'This dispute is already closed');
      const [w] = await tx.select().from(weighings).where(eq(weighings.id, d.weighingId)).for('update');
      if (!w) throw notFound('Weighing');
      let correction: typeof weighings.$inferSelect | null = null;
      if (agreedMg != null || agreedTouchBp != null) {
        const weightMg = agreedMg ?? w.weightMg;
        if (weightMg == null || weightMg <= 0) throw new AppError('AGREED_WEIGHT_NEEDED', 'Write the weight both sides agreed');
        if (w.stoneMg != null && w.stoneMg > weightMg) throw new AppError('STONES_EXCEED_GROSS', 'The stones weigh more than the agreed weight');
        const correctionId = newId('wgh');
        const findings = [{ code: AGREED_AFTER_DISPUTE, severity: 'warn', message: `Agreed after dispute ${d.id} on weighing ${w.id}. It counts only after his OK.` }];
        [correction] = await tx
          .insert(weighings)
          .values({
            id: correctionId,
            workshopId: user.workshopId,
            lotId: w.lotId,
            clientId: `dispute:${d.id}`,
            direction: w.direction,
            kind: w.kind,
            weightMg,
            phoneReading: null,
            cloudReading: null,
            photoKey: w.photoKey,
            photoHash: w.photoHash,
            capturedAt: new Date(),
            status: 'pending',
            findings,
            createdBy: user.id,
            touchBp: agreedTouchBp ?? w.touchBp,
            slipKey: w.slipKey,
            slipHash: w.slipHash,
            stoneCount: w.stoneCount,
            stoneMg: w.stoneMg,
          })
          .returning();
        // The owner's side signs as he closes, as with any weighing he takes.
        await tx.insert(confirmations).values({ id: newId('cnf'), weighingId: correctionId, userId: user.id, side: 'giver', via: 'app', decision: 'ok' });
        await this.events.append(tx, user.workshopId, {
          type: 'weighing.captured',
          lotId: w.lotId,
          data: {
            weighingId: correctionId,
            direction: w.direction,
            kind: w.kind,
            weight: formatWeight(weightMg),
            correctionOf: w.id,
            disputeId: d.id,
            photoHash: w.photoHash,
            findings: [AGREED_AFTER_DISPUTE],
            touch: correction!.touchBp == null ? null : formatTouch(correction!.touchBp),
            slipHash: w.slipHash,
            stones: w.stoneMg == null && w.stoneCount == null ? null : { count: w.stoneCount, weight: formatWeight(w.stoneMg ?? 0), carats: formatCarats(w.stoneMg ?? 0) },
            by: user.id,
          },
        });
      }
      const [row] = await tx
        .update(disputes)
        .set({ stage: 'closed', outcome: input.outcome, closedAt: new Date(), correctionWeighingId: correction?.id ?? null })
        .where(eq(disputes.id, id))
        .returning();
      await this.events.append(tx, user.workshopId, {
        type: 'dispute.closed',
        lotId: w.lotId,
        data: {
          disputeId: id,
          outcome: input.outcome,
          readWeight: w.weightMg == null ? null : formatWeight(w.weightMg),
          agreedWeight: input.agreedWeight ?? null,
          testedTouch: w.touchBp == null ? null : formatTouch(w.touchBp),
          agreedTouch: agreedTouchBp == null ? null : formatTouch(agreedTouchBp),
          correctionId: correction?.id ?? null,
          by: user.id,
        },
      });
      // A touch alert about this weighing is answered by the close.
      await resolveNeedsYou(tx, this.events, user.workshopId, { subject: 'dispute', id, weighingId: w.id, outcome: 'closed' });
      return { row: row!, correction };
    });
    // He gets the agreed entry with OK and Problem, through the send policy. It waits whatever happens here.
    if (correction) {
      await this.confirmations.requestConfirmation(correction.id).catch((error: unknown) => this.log.warn(`correction ${correction.id} not sent: ${error instanceof Error ? error.message : String(error)}`));
    }
    return { ...row, correction: correctionView(correction ?? undefined) };
  }
}

/** The agreed entry a closed dispute made, as the owner sees it: waiting for his OK, locked, or disputed again. */
function correctionView(c: typeof weighings.$inferSelect | undefined) {
  if (!c) return null;
  return { id: c.id, weight: c.weightMg == null ? null : formatWeight(c.weightMg), touch: c.touchBp == null ? null : formatTouch(c.touchBp), status: c.status };
}

@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Post()
  open(@CurrentUser() user: AuthUser, @Body({ schema: openSchema }) body: z.infer<typeof openSchema>) {
    return this.disputesService.open(user, body);
  }

  @Post(':id/assay')
  assay(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: assaySchema }) body: z.infer<typeof assaySchema>) {
    return this.disputesService.assay(user, id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.disputesService.list(user.workshopId, q);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.disputesService.detail(user.workshopId, id);
  }

  @Post(':id/advance')
  advance(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: advanceSchema }) body: z.infer<typeof advanceSchema>) {
    return this.disputesService.advance(user, id, body);
  }

  @Post(':id/close')
  close(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: closeSchema }) body: z.infer<typeof closeSchema>) {
    return this.disputesService.close(user, id, body);
  }
}

@Module({ imports: [WeighingsModule], controllers: [DisputesController], providers: [DisputesService] })
export class DisputesModule {}
