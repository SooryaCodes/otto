import { Body, Controller, Get, Inject, Injectable, Module, Param, Post } from '@nestjs/common';
import { formatTouch, formatWeight, parseTouch, parseWeight } from '@otto/domain';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { disputes, lots, parties, weighings } from '../db/schema.js';
import { newId } from '../common/ids.js';
import { EventsService } from '../events/events.service.js';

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
const openSchema = z.object({
  weighingId: z.string(),
  reason: z.string().min(3).max(500),
  /** weight or touch. Absent: touch when the Checker flagged the touch, else weight. */
  kind: z.enum(['weight', 'touch']).optional(),
});

/** Order of the steps. A touch dispute goes from the tolerance check to melt and fire assay. */
const STAGES = ['scale_gap', 'third_scale', 'assay', 'neutral_person'] as const;

function touchBp(text: string): number {
  try {
    return parseTouch(text);
  } catch {
    throw new AppError('BAD_TOUCH', 'Touch must be above 0 and at most 100, like 91.45');
  }
}

/**
 * Numbers apart: the usual gap between the two scales first, then a third scale both named,
 * then a neutral person both named. Every step is kept. Closing is always a person's decision.
 */
@Injectable()
export class DisputesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
  ) {}

  async list(workshopId: string) {
    const rows = await this.db
      .select({ d: disputes, w: weighings, lot: lots, party: parties })
      .from(disputes)
      .innerJoin(weighings, eq(weighings.id, disputes.weighingId))
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(eq(disputes.workshopId, workshopId))
      .orderBy(desc(disputes.createdAt));
    return rows.map(({ d, w, lot, party }) => ({
      id: d.id,
      kind: d.kind,
      stage: d.stage,
      reason: d.reason,
      outcome: d.outcome,
      assay: d.assayCentre ? { centre: d.assayCentre, touch: d.assayTouchBp == null ? null : formatTouch(d.assayTouchBp), note: d.assayNote, at: d.assayAt } : null,
      weighing: { id: w.id, weight: w.weightMg == null ? null : formatWeight(w.weightMg), touch: w.touchBp == null ? null : formatTouch(w.touchBp), status: w.status, direction: w.direction },
      lot: { id: lot.id, ref: lot.ref, item: lot.item },
      party: { id: party.id, name: party.name },
      createdAt: d.createdAt,
      closedAt: d.closedAt,
    }));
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
      if (STAGES.indexOf(input.stage) <= STAGES.indexOf(d.stage as (typeof STAGES)[number])) throw new AppError('BAD_STAGE', 'Disputes only move forward');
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

  async close(user: AuthUser, id: string, input: z.infer<typeof closeSchema>) {
    return this.db.transaction(async (tx) => {
      const [d] = await tx.select().from(disputes).where(and(eq(disputes.workshopId, user.workshopId), eq(disputes.id, id))).for('update');
      if (!d) throw notFound('Dispute');
      if (d.stage === 'closed') throw new AppError('CLOSED', 'This dispute is already closed');
      const [w] = await tx.select().from(weighings).where(eq(weighings.id, d.weighingId));
      const agreedMg = input.agreedWeight ? parseWeight(input.agreedWeight) : null;
      const agreedTouchBp = input.agreedTouch ? touchBp(input.agreedTouch) : null;
      const [row] = await tx.update(disputes).set({ stage: 'closed', outcome: input.outcome, closedAt: new Date() }).where(eq(disputes.id, id)).returning();
      if (agreedMg != null || agreedTouchBp != null) {
        // The original readings stay in the event log; the weighing now carries what both agreed and is locked.
        await tx
          .update(weighings)
          .set({ ...(agreedMg != null ? { weightMg: agreedMg } : {}), ...(agreedTouchBp != null ? { touchBp: agreedTouchBp } : {}), status: 'locked', lockedAt: new Date() })
          .where(eq(weighings.id, d.weighingId));
      }
      await this.events.append(tx, user.workshopId, {
        type: 'dispute.closed',
        lotId: w?.lotId ?? null,
        data: {
          disputeId: id,
          outcome: input.outcome,
          readWeight: w?.weightMg == null ? null : formatWeight(w.weightMg),
          agreedWeight: input.agreedWeight ?? null,
          testedTouch: w?.touchBp == null ? null : formatTouch(w.touchBp),
          agreedTouch: agreedTouchBp == null ? null : formatTouch(agreedTouchBp),
          by: user.id,
        },
      });
      return row!;
    });
  }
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
  list(@CurrentUser() user: AuthUser) {
    return this.disputesService.list(user.workshopId);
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

@Module({ controllers: [DisputesController], providers: [DisputesService] })
export class DisputesModule {}
