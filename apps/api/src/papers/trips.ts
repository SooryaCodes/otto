import { Body, Controller, Get, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { formatWeight, parseWeight, purityMark } from '@otto/domain';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { hallmarkTrips, lots } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { todayIst } from '../lots/lots.js';
import { EwayService } from './eway.js';
import { paperId } from './huids.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const weightText = z.string().regex(/^\d{1,5}\.\d{3}$/, 'Weight needs three decimals, like 57.300');

export const tripSchema = z.object({
  lotId: z.string().optional(),
  centre: z.string().min(2).max(120),
  pieces: z.int().min(1).max(10_000),
  weight: weightText,
  metal: z.enum(['gold', 'silver']).optional(),
  purityPpt: z.int().min(1).max(1000).optional(),
  sentOn: isoDate.optional(),
  challanNumber: z.string().max(40).optional(),
});

export const tripBackSchema = z.object({ weight: weightText, backOn: isoDate.optional() });

const listSchema = z.object({ status: z.enum(['sent', 'back']).optional() });

type TripRow = typeof hallmarkTrips.$inferSelect;

function view(t: TripRow, lotRef: string | null) {
  return {
    id: t.id,
    lotId: t.lotId,
    lotRef,
    centre: t.centre,
    metal: t.metal,
    purityPpt: t.purityPpt,
    purity: purityMark(t.metal, t.purityPpt),
    pieces: t.pieces,
    sent: formatWeight(t.sentMg),
    sentOn: t.sentOn,
    back: t.backMg == null ? null : formatWeight(t.backMg),
    backOn: t.backOn,
    kept: t.backMg == null ? null : formatWeight(t.sentMg - t.backMg),
    challanNumber: t.challanNumber,
    status: t.status,
  };
}

/** Pieces out at a hallmarking centre: while a trip is open its weight counts as entrusted for hallmarking. */
@Injectable()
export class TripsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly eway: EwayService,
  ) {}

  async list(workshopId: string, status?: 'sent' | 'back') {
    const conds = [eq(hallmarkTrips.workshopId, workshopId)];
    if (status) conds.push(eq(hallmarkTrips.status, status));
    const rows = await this.db.select({ t: hallmarkTrips, ref: lots.ref }).from(hallmarkTrips).leftJoin(lots, eq(lots.id, hallmarkTrips.lotId)).where(and(...conds)).orderBy(desc(hallmarkTrips.createdAt));
    return rows.map((r) => view(r.t, r.ref));
  }

  async create(user: AuthUser, body: z.infer<typeof tripSchema>) {
    let lot: typeof lots.$inferSelect | undefined;
    if (body.lotId) {
      [lot] = await this.db.select().from(lots).where(and(eq(lots.workshopId, user.workshopId), eq(lots.id, body.lotId)));
      if (!lot) throw notFound('Lot');
    }
    const metal = lot?.metal ?? body.metal ?? 'gold';
    const purityPpt = body.purityPpt ?? lot?.purityPpt;
    if (!purityPpt) throw new AppError('BAD_DATA', 'Give the purity of the pieces');
    const sentMg = parseWeight(body.weight);
    if (sentMg <= 0) throw new AppError('BAD_DATA', 'The weight sent must be more than zero');
    const eway = (await this.eway.check(user.workshopId, { purpose: 'hallmarking', items: [{ lotId: lot?.id, metal, purityPpt, weight: body.weight }] })).view;
    const row = await this.db.transaction(async (tx) => {
      const [t] = await tx
        .insert(hallmarkTrips)
        .values({ id: paperId('hmt'), workshopId: user.workshopId, lotId: lot?.id ?? null, centre: body.centre, metal, purityPpt, pieces: body.pieces, sentMg, sentOn: body.sentOn ?? todayIst(), challanNumber: body.challanNumber ?? null, createdBy: user.id })
        .returning();
      await this.events.append(tx, user.workshopId, {
        type: 'hallmark.sent',
        lotId: t!.lotId,
        data: { tripId: t!.id, centre: t!.centre, metal, purityPpt, pieces: t!.pieces, weight: formatWeight(sentMg), sentOn: t!.sentOn, challanNumber: t!.challanNumber, ewayLevel: eway.level, by: user.id },
      });
      return t!;
    });
    return { ...view(row, lot?.ref ?? null), eway };
  }

  async back(user: AuthUser, id: string, body: z.infer<typeof tripBackSchema>) {
    const backMg = parseWeight(body.weight);
    const row = await this.db.transaction(async (tx) => {
      const [t] = await tx.select().from(hallmarkTrips).where(and(eq(hallmarkTrips.workshopId, user.workshopId), eq(hallmarkTrips.id, id)));
      if (!t) throw notFound('Hallmarking trip');
      if (t.status !== 'sent') throw new AppError('TRIP_CLOSED', 'These pieces are already back');
      if (backMg > t.sentMg) throw new AppError('BACK_EXCEEDS_SENT', `More came back (${body.weight} g) than was sent (${formatWeight(t.sentMg)} g). Weigh again.`);
      const backOn = body.backOn ?? todayIst();
      if (backOn < t.sentOn) throw new AppError('BAD_DATA', 'The pieces cannot come back before they were sent');
      const [u] = await tx.update(hallmarkTrips).set({ status: 'back', backMg, backOn }).where(and(eq(hallmarkTrips.id, id), eq(hallmarkTrips.status, 'sent'))).returning();
      if (!u) throw new AppError('TRIP_CLOSED', 'These pieces are already back');
      await this.events.append(tx, user.workshopId, {
        type: 'hallmark.back',
        lotId: u.lotId,
        data: { tripId: u.id, centre: u.centre, sent: formatWeight(u.sentMg), back: body.weight, kept: formatWeight(u.sentMg - backMg), backOn, by: user.id },
      });
      return u;
    });
    const [lot] = row.lotId ? await this.db.select({ ref: lots.ref }).from(lots).where(eq(lots.id, row.lotId)) : [];
    return view(row, lot?.ref ?? null);
  }
}

@Controller('hallmarking-trips')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.trips.list(user.workshopId, q.status);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: tripSchema }) body: z.infer<typeof tripSchema>) {
    return this.trips.create(user, body);
  }

  @Post(':id/back')
  back(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: tripBackSchema }) body: z.infer<typeof tripBackSchema>) {
    return this.trips.back(user, id, body);
  }
}
