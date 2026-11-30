import { createHash } from 'node:crypto';
import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Module,
  Param,
  Post,
  UploadedFiles,
  UseInterceptors,
  Body,
  Query,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { type CheckFinding, averageTouch, checkWeighing, formatCarats, formatTouch, formatWeight, parseCarats, parseTouch, parseWeight } from '@otto/domain';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { ConfirmationsService } from '../confirmations/confirmations.service.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, lots, parties, weighings, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { SCALE_READER, type ScaleReader } from '../readers/scale-reader.js';
import { LotsModule } from '../lots/lots.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { lotTouchBp } from '../lots/ledger-read.js';
import { draftTouchAlert, weighingExtras } from '../touch/touch-views.js';

export const weighingDataSchema = z.object({
  lotId: z.string(),
  direction: z.enum(['issue', 'return', 'deliver', 'metal_in']),
  kind: z.enum(['piece', 'scrap', 'metal']).default('piece'),
  phoneReading: z.string().max(64).nullable(),
  photoHash: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  capturedAt: z.iso.datetime({ offset: true }),
  clientId: z.string().min(8).max(64),
  /** Only for sources with no on-device reading (web upload); the Checker then warns. */
  allowSingleReading: z.boolean().default(false),
  /** Touch tested on this weighing, as the slip prints it: "91.70". Absent: the lot's touch. */
  touch: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).optional(),
  /** Stones handed over with an issue, or set in a returned piece. Weight in grams or in carats, not both. */
  stoneCount: z.int().min(0).max(100_000).optional(),
  stoneWeight: z.string().regex(/^\d{1,5}\.\d{3}$/).optional(),
  stoneCarats: z.string().regex(/^\d{1,4}(\.\d{1,2})?$/).optional(),
});
export type WeighingData = z.infer<typeof weighingDataSchema>;

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const recentSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), mine: z.enum(['true', 'false']).default('false').transform((v) => v === 'true') });
const RETURN_TOLERANCE_MG = 50;

type WeighingRow = typeof weighings.$inferSelect;
type Upload = { buffer: Buffer; mimetype: string; size: number };
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const extOf = (mime: string) => (mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg');

/** Touch and stones from the request, as integers. Rejects what would have to be guessed. */
function touchAndStones(data: WeighingData) {
  if (data.stoneWeight && data.stoneCarats) throw new AppError('BAD_STONES', 'Send the stone weight in grams or in carats, not both');
  let touchBp: number | null = null;
  if (data.touch) {
    try {
      touchBp = parseTouch(data.touch);
    } catch {
      throw new AppError('BAD_TOUCH', 'Touch must be above 0 and at most 100, like 91.70');
    }
  }
  const stoneMg = data.stoneWeight ? parseWeight(data.stoneWeight) : data.stoneCarats ? parseCarats(data.stoneCarats) : null;
  const stoneCount = data.stoneCount ?? null;
  if ((stoneMg != null || stoneCount != null) && (data.kind === 'scrap' || (data.direction !== 'issue' && data.direction !== 'return'))) {
    throw new AppError('BAD_STONES', 'Stones go with gold given out or with a returned piece, not with scrap');
  }
  return { touchBp, stoneMg, stoneCount };
}

@Injectable()
export class WeighingsService {
  private readonly log = new Logger('Weighings');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FILE_STORE) private readonly files: FileStore,
    @Inject(SCALE_READER) private readonly reader: ScaleReader,
    private readonly events: EventsService,
    private readonly confirmations: ConfirmationsService,
  ) {}

  async create(user: AuthUser, data: WeighingData, photo: Upload, slip?: Upload) {
    // Safe retries from the phone's offline queue: same clientId, same answer.
    const [existing] = await this.db
      .select()
      .from(weighings)
      .where(and(eq(weighings.workshopId, user.workshopId), eq(weighings.clientId, data.clientId)))
      .limit(1);
    if (existing) return this.view(existing, { replayed: true });

    if (!photo?.buffer?.length) throw new AppError('PHOTO_MISSING', 'Attach the photo of the scale');
    if (photo.size > MAX_PHOTO_BYTES) throw new AppError('PHOTO_TOO_BIG', 'The photo is larger than 8 MB');
    if (!PHOTO_TYPES.includes(photo.mimetype)) throw new AppError('PHOTO_TYPE', 'Send a JPEG, PNG or WebP photo');
    if (slip?.buffer?.length) {
      if (slip.size > MAX_PHOTO_BYTES) throw new AppError('PHOTO_TOO_BIG', 'The slip photo is larger than 8 MB');
      if (!PHOTO_TYPES.includes(slip.mimetype)) throw new AppError('PHOTO_TYPE', 'Send the slip as a JPEG, PNG or WebP photo');
      if (!data.touch) throw new AppError('TOUCH_MISSING', 'Type the touch printed on the slip');
    }
    const { touchBp, stoneMg, stoneCount } = touchAndStones(data);

    const [lot] = await this.db.select().from(lots).where(and(eq(lots.workshopId, user.workshopId), eq(lots.id, data.lotId))).limit(1);
    if (!lot) throw notFound('Lot');
    const [party] = await this.db.select().from(parties).where(eq(parties.id, lot.karigarId)).limit(1);

    // The server's hash is the truth; the phone's is only compared.
    const photoHash = createHash('sha256').update(photo.buffer).digest('hex');
    if (data.photoHash && data.photoHash !== photoHash) this.log.warn(`photo hash from phone differs for client ${data.clientId}`);

    const id = newId('wgh');
    const photoKey = `${user.workshopId}/photos/${id}.${extOf(photo.mimetype)}`;
    await this.files.put(photoKey, photo.buffer, photo.mimetype);
    let slipKey: string | null = null;
    let slipHash: string | null = null;
    if (slip?.buffer?.length) {
      slipKey = `${user.workshopId}/slips/${id}.${extOf(slip.mimetype)}`;
      slipHash = createHash('sha256').update(slip.buffer).digest('hex');
      await this.files.put(slipKey, slip.buffer, slip.mimetype);
    }

    const cloud = await this.reader.read(photo.buffer, photo.mimetype, { workshopId: user.workshopId, simulateAs: data.phoneReading });
    const [ws] = await this.db.select({ scaleDecimals: workshops.scaleDecimals, scaleCapacityMg: workshops.scaleCapacityMg }).from(workshops).where(eq(workshops.id, user.workshopId));

    const [{ seen }] = (await this.db
      .select({ seen: sql<number>`count(*)::int` })
      .from(weighings)
      .where(and(eq(weighings.photoHash, photoHash), ne(weighings.status, 'blocked')))) as [{ seen: number }];

    // Returns count by their net gold: a stone-set piece weighs more than the gold in it.
    const live = await this.db
      .select({ direction: weighings.direction, kind: weighings.kind, weightMg: weighings.weightMg, touchBp: weighings.touchBp, stoneMg: weighings.stoneMg })
      .from(weighings)
      .where(and(eq(weighings.lotId, lot.id), sql`${weighings.status} in ('pending', 'locked')`));
    const lotTouch = lotTouchBp(lot);
    const issues = live.filter((w) => w.direction === 'issue' && w.weightMg != null);
    const returns = live.filter((w) => w.direction === 'return' && w.weightMg != null);
    const issuedMg = issues.reduce((sum, w) => sum + w.weightMg!, 0);
    const returnedMg = returns.reduce((sum, w) => sum + w.weightMg! - (w.stoneMg ?? 0), 0);
    const stonesIssuedMg = issues.reduce((sum, w) => sum + (w.stoneMg ?? 0), 0);
    const stonesReturnedMg = returns.reduce((sum, w) => sum + (w.stoneMg ?? 0), 0);
    const issueTouch = averageTouch(issues.map((w) => ({ weightMg: w.weightMg!, touchBp: w.touchBp ?? lotTouch })));

    const result = checkWeighing(
      { direction: data.direction, phoneReading: data.phoneReading, cloudReading: cloud.text, photoHash, capturedAt: new Date(data.capturedAt), stoneMg },
      {
        now: new Date(),
        scale: { decimals: ws?.scaleDecimals === 2 ? 2 : 3, capacityMg: ws?.scaleCapacityMg ?? 6_000_000 },
        isPhotoSeen: () => seen > 0,
        lot: { status: lot.status, issuedMg, returnedMg, returnToleranceMg: RETURN_TOLERANCE_MG },
        allowSingleReading: data.allowSingleReading,
        touch: touchBp != null && issueTouch != null && data.kind !== 'scrap' ? { issueBp: issueTouch, returnBp: touchBp, toleranceBp: party?.touchToleranceBp ?? 40 } : undefined,
        stones: stonesIssuedMg > 0 ? { issuedMg: stonesIssuedMg, returnedMg: stonesReturnedMg } : undefined,
      },
    );
    const findings: (CheckFinding & { simulated?: boolean })[] = [...result.findings];
    const status = result.ok ? 'pending' : 'blocked';

    const row = await this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(weighings)
        .values({
          id,
          workshopId: user.workshopId,
          lotId: lot.id,
          clientId: data.clientId,
          direction: data.direction,
          kind: data.kind,
          weightMg: result.ok ? result.weightMg! : null,
          phoneReading: data.phoneReading,
          cloudReading: cloud.text,
          photoKey,
          photoHash,
          capturedAt: new Date(data.capturedAt),
          status,
          findings,
          createdBy: user.id,
          touchBp,
          slipKey,
          slipHash,
          stoneCount,
          stoneMg,
        })
        .returning();
      if (result.ok) {
        // The person who weighed signs their side at capture.
        await tx.insert(confirmations).values({ id: newId('cnf'), weighingId: id, userId: user.id, side: 'giver', via: 'app', decision: 'ok' });
      }
      await this.events.append(tx, user.workshopId, {
        type: result.ok ? 'weighing.captured' : 'weighing.blocked',
        lotId: lot.id,
        data: {
          weighingId: id,
          direction: data.direction,
          kind: data.kind,
          weight: result.ok ? formatWeight(result.weightMg!) : null,
          phoneReading: data.phoneReading,
          cloudReading: cloud.text,
          cloudModel: cloud.model,
          cloudSimulated: cloud.simulated,
          photoHash,
          findings: findings.map((f) => f.code),
          touch: touchBp == null ? null : formatTouch(touchBp),
          slipHash,
          stones: stoneMg == null && stoneCount == null ? null : { count: stoneCount, weight: formatWeight(stoneMg ?? 0), carats: formatCarats(stoneMg ?? 0) },
          by: user.id,
        },
      });
      const flag = findings.find((f) => f.code === 'TOUCH_BELOW_ISSUE');
      if (result.ok && flag && party && touchBp != null && issueTouch != null) {
        await draftTouchAlert(tx, this.events, user.workshopId, {
          weighingId: id,
          lotId: lot.id,
          lotRef: lot.ref,
          partyId: party.id,
          partyName: party.name,
          finding: flag,
          issued: formatTouch(issueTouch),
          returned: formatTouch(touchBp),
          tolerance: formatTouch(party.touchToleranceBp),
        });
      }
      return inserted!;
    });

    if (row.status === 'pending') await this.confirmations.requestConfirmation(row.id);
    return this.view(row, { cloud });
  }

  /** Recent weighings for the workshop (or only the ones this person took), newest first. */
  async recent(user: AuthUser, opts: { limit: number; mine: boolean }) {
    const conds = [eq(weighings.workshopId, user.workshopId)];
    if (opts.mine) conds.push(eq(weighings.createdBy, user.id));
    const rows = await this.db
      .select({ w: weighings, lot: lots, party: parties })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(...conds))
      .orderBy(desc(weighings.createdAt))
      .limit(opts.limit);
    return Promise.all(
      rows.map(async ({ w, lot, party }) => ({
        ...(await this.view(w)),
        lot: { id: lot.id, ref: lot.ref, item: lot.item },
        karigar: { id: party.id, name: party.name },
      })),
    );
  }

  async get(workshopId: string, id: string) {
    const [row] = await this.db.select().from(weighings).where(and(eq(weighings.workshopId, workshopId), eq(weighings.id, id)));
    if (!row) throw notFound('Weighing');
    return this.view(row);
  }

  async view(w: WeighingRow, extra: { replayed?: boolean; cloud?: { model: string; simulated: boolean; confidence: number | null } } = {}) {
    const cs = await this.db.select().from(confirmations).where(eq(confirmations.weighingId, w.id));
    const findings = w.findings as CheckFinding[];
    const [lot] = await this.db.select({ touchBp: lots.touchBp, purityPpt: lots.purityPpt }).from(lots).where(eq(lots.id, w.lotId));
    const more = weighingExtras(w, lot ? lotTouchBp(lot) : 9160, w.slipKey ? await this.files.url(w.slipKey) : null);
    return {
      id: w.id,
      lotId: w.lotId,
      direction: w.direction,
      kind: w.kind,
      weight: w.weightMg == null ? null : formatWeight(w.weightMg),
      phoneReading: w.phoneReading,
      cloudReading: w.cloudReading,
      cloud: extra.cloud ? { model: extra.cloud.model, simulated: extra.cloud.simulated, confidence: extra.cloud.confidence } : undefined,
      photoUrl: await this.files.url(w.photoKey),
      status: w.status,
      check: { ok: w.status !== 'blocked', findings },
      confirmations: cs.map((c) => ({ side: c.side, via: c.via, decision: c.decision, at: c.createdAt })),
      replayed: extra.replayed ?? false,
      createdAt: w.createdAt,
      ...more,
    };
  }
}

@Controller('weighings')
export class WeighingsController {
  constructor(private readonly weighingsService: WeighingsService) {}

  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'photo', maxCount: 1 },
        { name: 'slip', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_PHOTO_BYTES } },
    ),
  )
  async create(@CurrentUser() user: AuthUser, @UploadedFiles() files: { photo?: Upload[]; slip?: Upload[] } | undefined, @Body('data') dataText: string) {
    let raw: unknown;
    try {
      raw = JSON.parse(dataText ?? '');
    } catch {
      throw new AppError('BAD_DATA', 'The "data" field must be JSON', HttpStatus.BAD_REQUEST);
    }
    const parsed = weighingDataSchema.safeParse(raw);
    if (!parsed.success) throw new AppError('BAD_DATA', z.prettifyError(parsed.error), HttpStatus.BAD_REQUEST);
    return this.weighingsService.create(user, parsed.data, files?.photo?.[0] as Upload, files?.slip?.[0]);
  }

  @Get()
  recent(@CurrentUser() user: AuthUser, @Query({ schema: recentSchema }) q: z.infer<typeof recentSchema>) {
    return this.weighingsService.recent(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.weighingsService.get(user.workshopId, id);
  }
}

@Module({ imports: [LotsModule], controllers: [WeighingsController], providers: [WeighingsService, ConfirmationsService], exports: [WeighingsService, ConfirmationsService] })
export class WeighingsModule {}
