import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpStatus, Inject, Injectable, Module, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DEFAULT_PLAN, TURNAROUND_LAST_TRIPS, TURNAROUND_MIN_TRIPS, centreKey, centreName, formatWeight, parseWeight, purityMark, tripMinutes } from '@otto/domain';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { hallmarkTrips, lots } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { CompliancePapersModule } from '../papers/compliance.module.js';
import { EwayService } from '../papers/eway.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { PlannerModule, PlannerService } from './planner.service.js';

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
/** A phone clock a little ahead of the server is fine; a trip in the future is not. */
const CLOCK_SKEW_MS = 5 * 60_000;

const isoTime = z.iso.datetime({ offset: true });
const weightText = z.string().regex(/^\d{1,5}\.\d{3}$/, 'Weight needs three decimals, like 57.300');
const sendSchema = z
  .strictObject({
    /** Grams sent, "57.300". With it the trip counts as gold entrusted for hallmarking until it is back. */
    weight: weightText.optional(),
    /** For pieces with no lot: their metal and purity. A lot gives its own. */
    metal: z.enum(['gold', 'silver']).optional(),
    purityPpt: z.int().min(1).max(1000).optional(),
    challanNumber: z.string().trim().max(40).optional(),
    /** For an earlier trip already back: the grams that came back. */
    weightBack: weightText.optional(),
    centre: z.string().trim().min(2).max(120),
    lotId: z.string().optional(),
    pieces: z.int().min(1).max(10_000).optional(),
    /** When the pieces were handed over; defaults to now. Earlier trips can be entered from their receipts. */
    sentAt: isoTime.optional(),
    /** For an earlier trip already back: when it came back. */
    receivedAt: isoTime.optional(),
  })
  .refine((t) => t.lotId || t.pieces, { message: 'Give the lot or the number of pieces' });
const receiveSchema = z.strictObject({ receivedAt: isoTime.optional(), /** Grams back; needed when the trip went with a weight. */ weight: weightText.optional() });
const listSchema = z.object({ lotId: z.string().optional(), centre: z.string().optional() });

type Photo = { buffer: Buffer; mimetype: string; size: number } | undefined;
type TripRow = typeof hallmarkTrips.$inferSelect;

/** Multipart with a `data` JSON field (and an optional `photo`), or plain JSON. */
function readData<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  let raw: unknown = body ?? {};
  const data = (body as { data?: unknown } | undefined)?.data;
  if (typeof data === 'string') {
    try {
      raw = JSON.parse(data);
    } catch {
      throw new AppError('BAD_DATA', 'The "data" field must be JSON', HttpStatus.BAD_REQUEST);
    }
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new AppError('BAD_DATA', z.prettifyError(parsed.error), HttpStatus.BAD_REQUEST);
  return parsed.data;
}

/**
 * Hallmarking trips: what went to which centre, when it left and came back, and a photo of the centre's
 * receipt. The turnaround per centre is measured from these, and the Planner uses it once there are three.
 */
@Injectable()
export class HallmarkingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly planner: PlannerService,
    private readonly eway: EwayService,
  ) {}

  private async storePhoto(workshopId: string, tripId: string, photo: Photo) {
    if (!photo?.buffer?.length) return null;
    if (photo.size > MAX_PHOTO_BYTES) throw new AppError('PHOTO_TOO_BIG', 'The photo is larger than 8 MB');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimetype)) throw new AppError('PHOTO_TYPE', 'Send a JPEG, PNG or WebP photo');
    const ext = photo.mimetype === 'image/png' ? 'png' : photo.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const key = `${workshopId}/hallmarking/${tripId}-${Date.now()}.${ext}`;
    await this.files.put(key, photo.buffer, photo.mimetype);
    return { key, hash: createHash('sha256').update(photo.buffer).digest('hex') };
  }

  private when(text: string | undefined, label: string): Date {
    const at = text ? new Date(text) : new Date();
    if (at.getTime() > Date.now() + CLOCK_SKEW_MS) throw new AppError('IN_THE_FUTURE', `The ${label} time is in the future`);
    return at;
  }

  async view(t: TripRow, lot?: { id: string; ref: string; item: string } | null) {
    return {
      id: t.id,
      centre: t.centre,
      lot: lot ?? null,
      pieces: t.pieces,
      sentAt: t.sentAt,
      receivedAt: t.receivedAt,
      turnaroundMinutes: t.receivedAt ? tripMinutes(t.sentAt.toISOString(), t.receivedAt.toISOString()) : null,
      receiptPhotoUrl: t.receiptPhotoKey ? await this.files.url(t.receiptPhotoKey) : null,
      receiptPhotoSha256: t.receiptPhotoHash,
      status: t.receivedAt ? ('back' as const) : ('sent' as const),
      metal: t.metal,
      purityPpt: t.purityPpt,
      purity: t.purityPpt == null ? null : purityMark(t.metal, t.purityPpt),
      sent: t.sentMg == null ? null : formatWeight(t.sentMg),
      back: t.backMg == null ? null : formatWeight(t.backMg),
      kept: t.sentMg == null || t.backMg == null ? null : formatWeight(t.sentMg - t.backMg),
      challanNumber: t.challanNumber,
    };
  }

  /** Grams sent and back, checked: back is never more than sent. */
  private grams(input: { weight?: string; weightBack?: string }, receivedAt: Date | null) {
    if (!input.weight) {
      if (input.weightBack) throw new AppError('BAD_DATA', 'Give the weight sent as well as the weight back');
      return { sentMg: null, backMg: null };
    }
    const sentMg = parseWeight(input.weight);
    if (sentMg <= 0) throw new AppError('BAD_DATA', 'The weight sent must be more than zero');
    if (!receivedAt) {
      if (input.weightBack) throw new AppError('BAD_DATA', 'A weight back needs the time it came back');
      return { sentMg, backMg: null };
    }
    if (!input.weightBack) throw new AppError('WEIGHT_BACK_NEEDED', 'Weigh what came back from the centre');
    const backMg = parseWeight(input.weightBack);
    if (backMg > sentMg) throw new AppError('BACK_EXCEEDS_SENT', `More came back (${input.weightBack} g) than was sent (${input.weight} g). Weigh again.`);
    return { sentMg, backMg };
  }

  private async lotsById(ids: (string | null)[]) {
    const wanted = [...new Set(ids.filter((i): i is string => !!i))];
    const rows = wanted.length ? await this.db.select({ id: lots.id, ref: lots.ref, item: lots.item }).from(lots).where(inArray(lots.id, wanted)) : [];
    return new Map(rows.map((r) => [r.id, r]));
  }

  async send(user: AuthUser, input: z.infer<typeof sendSchema>, photo: Photo) {
    let lot: { id: string; ref: string; item: string } | null = null;
    let lotMetal: { metal: 'gold' | 'silver'; purityPpt: number } | null = null;
    if (input.lotId) {
      const [l] = await this.db.select({ id: lots.id, ref: lots.ref, item: lots.item, metal: lots.metal, purityPpt: lots.purityPpt }).from(lots).where(and(eq(lots.workshopId, user.workshopId), eq(lots.id, input.lotId)));
      if (!l) throw notFound('Lot');
      lot = { id: l.id, ref: l.ref, item: l.item };
      lotMetal = { metal: l.metal, purityPpt: l.purityPpt };
    }
    const sentAt = this.when(input.sentAt, 'sent');
    const receivedAt = input.receivedAt ? this.when(input.receivedAt, 'received') : null;
    if (receivedAt && receivedAt < sentAt) throw new AppError('BACK_BEFORE_SENT', 'It cannot come back before it was sent');
    const { sentMg, backMg } = this.grams(input, receivedAt);
    const metal = lotMetal?.metal ?? input.metal ?? 'gold';
    const purityPpt = lotMetal?.purityPpt ?? input.purityPpt ?? null;
    if (sentMg != null && purityPpt == null) throw new AppError('BAD_DATA', 'Give the purity of pieces sent without a lot');
    // Kerala's e-way limit, checked on the same trip. The apps check it before saving and warn; this records what it said.
    const eway = sentMg != null ? (await this.eway.check(user.workshopId, { purpose: 'hallmarking', items: [{ lotId: lot?.id, metal, purityPpt: purityPpt!, weight: input.weight! }] })).view : null;
    const id = newId('hmt');
    const stored = await this.storePhoto(user.workshopId, id, photo);
    const centre = centreName(input.centre);
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx
        .insert(hallmarkTrips)
        .values({
          id,
          workshopId: user.workshopId,
          centre,
          lotId: lot?.id ?? null,
          pieces: input.pieces ?? null,
          sentAt,
          receivedAt,
          receiptPhotoKey: stored?.key ?? null,
          receiptPhotoHash: stored?.hash ?? null,
          createdBy: user.id,
          metal,
          purityPpt,
          sentMg,
          backMg,
          challanNumber: input.challanNumber ?? null,
        })
        .returning();
      const grams = sentMg == null ? {} : { weight: formatWeight(sentMg), metal, purityPpt, challanNumber: input.challanNumber ?? null, ewayLevel: eway?.level ?? null };
      await this.events.append(tx, user.workshopId, { type: 'hallmark.sent', lotId: lot?.id ?? null, data: { tripId: id, centre, pieces: input.pieces ?? null, sentAt: sentAt.toISOString(), receiptPhotoSha256: stored?.hash ?? null, ...grams, by: user.id } });
      if (receivedAt) {
        const back = sentMg == null || backMg == null ? {} : { back: formatWeight(backMg), kept: formatWeight(sentMg - backMg) };
        await this.events.append(tx, user.workshopId, { type: 'hallmark.received', lotId: lot?.id ?? null, data: { tripId: id, centre, receivedAt: receivedAt.toISOString(), turnaroundMinutes: tripMinutes(sentAt.toISOString(), receivedAt.toISOString()), ...back, by: user.id } });
      }
      return r!;
    });
    return { ...(await this.view(row, lot)), eway };
  }

  async receive(user: AuthUser, tripId: string, input: z.infer<typeof receiveSchema>, photo: Photo) {
    const [t] = await this.db.select().from(hallmarkTrips).where(and(eq(hallmarkTrips.workshopId, user.workshopId), eq(hallmarkTrips.id, tripId)));
    if (!t) throw notFound('Hallmarking trip');
    if (t.receivedAt) throw new AppError('ALREADY_BACK', 'This trip is already marked as back');
    const receivedAt = this.when(input.receivedAt, 'received');
    if (receivedAt < t.sentAt) throw new AppError('BACK_BEFORE_SENT', 'It cannot come back before it was sent');
    let backMg: number | null = null;
    if (t.sentMg != null) {
      if (!input.weight) throw new AppError('WEIGHT_BACK_NEEDED', 'Weigh what came back from the centre');
      backMg = parseWeight(input.weight);
      if (backMg > t.sentMg) throw new AppError('BACK_EXCEEDS_SENT', `More came back (${input.weight} g) than was sent (${formatWeight(t.sentMg)} g). Weigh again.`);
    } else if (input.weight) {
      throw new AppError('BAD_DATA', 'This trip went without a weight, so there is nothing to weigh back against');
    }
    const stored = await this.storePhoto(user.workshopId, tripId, photo);
    const minutes = tripMinutes(t.sentAt.toISOString(), receivedAt.toISOString());
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx
        .update(hallmarkTrips)
        .set({ receivedAt, backMg, ...(stored ? { receiptPhotoKey: stored.key, receiptPhotoHash: stored.hash } : {}) })
        .where(eq(hallmarkTrips.id, tripId))
        .returning();
      const back = t.sentMg == null || backMg == null ? {} : { back: formatWeight(backMg), kept: formatWeight(t.sentMg - backMg) };
      await this.events.append(tx, user.workshopId, { type: 'hallmark.received', lotId: t.lotId, data: { tripId, centre: t.centre, receivedAt: receivedAt.toISOString(), turnaroundMinutes: minutes, receiptPhotoSha256: stored?.hash ?? t.receiptPhotoHash, ...back, by: user.id } });
      return r!;
    });
    return this.view(row, (await this.lotsById([row.lotId])).get(row.lotId ?? '') ?? null);
  }

  async list(workshopId: string, q: z.infer<typeof listSchema>) {
    const conds = [eq(hallmarkTrips.workshopId, workshopId)];
    if (q.lotId) conds.push(eq(hallmarkTrips.lotId, q.lotId));
    let rows = await this.db.select().from(hallmarkTrips).where(and(...conds)).orderBy(desc(hallmarkTrips.sentAt)).limit(200);
    if (q.centre) rows = rows.filter((r) => centreKey(r.centre) === centreKey(q.centre!));
    const byId = await this.lotsById(rows.map((r) => r.lotId));
    return Promise.all(rows.map((r) => this.view(r, r.lotId ? (byId.get(r.lotId) ?? null) : null)));
  }

  /** Turnaround per centre (median of the last trips, with the count), and what the Planner uses. */
  async centres(workshopId: string) {
    const trips = await this.planner.trips(workshopId);
    const usual = this.planner.hallmarkPlan(trips);
    return {
      centres: this.planner.centres(trips).map((c) => ({ ...c, usedByPlanner: usual.centre != null && centreKey(c.centre) === centreKey(usual.centre) })),
      planner: usual,
      fallbackDays: DEFAULT_PLAN.hallmarkDays,
      minTrips: TURNAROUND_MIN_TRIPS,
      lastTrips: TURNAROUND_LAST_TRIPS,
    };
  }
}

@Controller('hallmarking')
export class HallmarkingController {
  constructor(private readonly hallmarking: HallmarkingService) {}

  @Get('trips')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.hallmarking.list(user.workshopId, q);
  }

  /** multipart: `data` JSON { centre, lotId?, pieces?, weight?, metal?, purityPpt?, challanNumber?, sentAt?, receivedAt?, weightBack? } and an optional `photo` of the centre's receipt. Plain JSON works too. */
  @Post('trips')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }))
  send(@CurrentUser() user: AuthUser, @UploadedFile() photo: Photo, @Body() body: unknown) {
    return this.hallmarking.send(user, readData(sendSchema, body), photo);
  }

  /** multipart: `data` JSON { receivedAt?, weight? } and an optional `photo` of the centre's receipt. */
  @Post('trips/:id/received')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }))
  receive(@CurrentUser() user: AuthUser, @Param('id') id: string, @UploadedFile() photo: Photo, @Body() body: unknown) {
    return this.hallmarking.receive(user, id, readData(receiveSchema, body), photo);
  }

  @Get('centres')
  centres(@CurrentUser() user: AuthUser) {
    return this.hallmarking.centres(user.workshopId);
  }
}

@Module({ imports: [PlannerModule, CompliancePapersModule], controllers: [HallmarkingController], providers: [HallmarkingService] })
export class HallmarkingModule {}
