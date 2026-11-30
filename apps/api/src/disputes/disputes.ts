import { Body, Controller, Get, Inject, Injectable, Module, Param, Post } from '@nestjs/common';
import { formatWeight, parseWeight } from '@otto/domain';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { disputes, lots, parties, weighings } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';

const advanceSchema = z.object({ stage: z.enum(['third_scale', 'neutral_person']), note: z.string().max(500) });
const closeSchema = z.object({
  outcome: z.string().min(3).max(500),
  /** The weight both sides accept after the third scale or the neutral person. */
  agreedWeight: z.string().regex(/^\d{1,5}\.\d{3}$/).optional(),
});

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
      stage: d.stage,
      reason: d.reason,
      outcome: d.outcome,
      weighing: { id: w.id, weight: w.weightMg == null ? null : formatWeight(w.weightMg), status: w.status, direction: w.direction },
      lot: { id: lot.id, ref: lot.ref, item: lot.item },
      party: { id: party.id, name: party.name },
      createdAt: d.createdAt,
      closedAt: d.closedAt,
    }));
  }

  async advance(user: AuthUser, id: string, input: z.infer<typeof advanceSchema>) {
    return this.db.transaction(async (tx) => {
      const [d] = await tx.select().from(disputes).where(and(eq(disputes.workshopId, user.workshopId), eq(disputes.id, id))).for('update');
      if (!d) throw notFound('Dispute');
      if (d.stage === 'closed') throw new AppError('CLOSED', 'This dispute is closed');
      const order = ['scale_gap', 'third_scale', 'neutral_person'];
      if (order.indexOf(input.stage) <= order.indexOf(d.stage)) throw new AppError('BAD_STAGE', 'Disputes move forward one step at a time');
      const [row] = await tx.update(disputes).set({ stage: input.stage }).where(eq(disputes.id, id)).returning();
      const [w] = await tx.select().from(weighings).where(eq(weighings.id, d.weighingId));
      await this.events.append(tx, user.workshopId, { type: 'dispute.advanced', lotId: w?.lotId ?? null, data: { disputeId: id, stage: input.stage, note: input.note, by: user.id } });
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
      const [row] = await tx.update(disputes).set({ stage: 'closed', outcome: input.outcome, closedAt: new Date() }).where(eq(disputes.id, id)).returning();
      if (agreedMg != null) {
        // The original readings stay in the event log; the weighing now carries the agreed weight and is locked.
        await tx.update(weighings).set({ weightMg: agreedMg, status: 'locked', lockedAt: new Date() }).where(eq(weighings.id, d.weighingId));
      }
      await this.events.append(tx, user.workshopId, {
        type: 'dispute.closed',
        lotId: w?.lotId ?? null,
        data: { disputeId: id, outcome: input.outcome, readWeight: w?.weightMg == null ? null : formatWeight(w.weightMg), agreedWeight: input.agreedWeight ?? null, by: user.id },
      });
      return row!;
    });
  }
}

@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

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
