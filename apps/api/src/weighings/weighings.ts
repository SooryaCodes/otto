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
  UploadedFile,
  UseInterceptors,
  Body,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type CheckFinding, checkWeighing, formatWeight } from '@otto/domain';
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
});
export type WeighingData = z.infer<typeof weighingDataSchema>;

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const recentSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), mine: z.enum(['true', 'false']).default('false').transform((v) => v === 'true') });
const RETURN_TOLERANCE_MG = 50;

type WeighingRow = typeof weighings.$inferSelect;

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

  async create(user: AuthUser, data: WeighingData, photo: { buffer: Buffer; mimetype: string; size: number }) {
    // Safe retries from the phone's offline queue: same clientId, same answer.
    const [existing] = await this.db
      .select()
      .from(weighings)
      .where(and(eq(weighings.workshopId, user.workshopId), eq(weighings.clientId, data.clientId)))
      .limit(1);
    if (existing) return this.view(existing, { replayed: true });

    if (!photo?.buffer?.length) throw new AppError('PHOTO_MISSING', 'Attach the photo of the scale');
    if (photo.size > MAX_PHOTO_BYTES) throw new AppError('PHOTO_TOO_BIG', 'The photo is larger than 8 MB');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimetype)) throw new AppError('PHOTO_TYPE', 'Send a JPEG, PNG or WebP photo');

    const [lot] = await this.db.select().from(lots).where(and(eq(lots.workshopId, user.workshopId), eq(lots.id, data.lotId))).limit(1);
    if (!lot) throw notFound('Lot');

    // The server's hash is the truth; the phone's is only compared.
    const photoHash = createHash('sha256').update(photo.buffer).digest('hex');
    if (data.photoHash && data.photoHash !== photoHash) this.log.warn(`photo hash from phone differs for client ${data.clientId}`);

    const id = newId('wgh');
    const ext = photo.mimetype === 'image/png' ? 'png' : photo.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const photoKey = `${user.workshopId}/photos/${id}.${ext}`;
    await this.files.put(photoKey, photo.buffer, photo.mimetype);

    const cloud = await this.reader.read(photo.buffer, photo.mimetype, { workshopId: user.workshopId, simulateAs: data.phoneReading });
    const [ws] = await this.db.select({ scaleDecimals: workshops.scaleDecimals, scaleCapacityMg: workshops.scaleCapacityMg }).from(workshops).where(eq(workshops.id, user.workshopId));

    const [{ seen }] = (await this.db
      .select({ seen: sql<number>`count(*)::int` })
      .from(weighings)
      .where(and(eq(weighings.photoHash, photoHash), ne(weighings.status, 'blocked')))) as [{ seen: number }];

    const totals = await this.db
      .select({ direction: weighings.direction, mg: sql<number>`coalesce(sum(${weighings.weightMg}), 0)::int` })
      .from(weighings)
      .where(and(eq(weighings.lotId, lot.id), sql`${weighings.status} in ('pending', 'locked')`))
      .groupBy(weighings.direction);
    const issuedMg = totals.find((t) => t.direction === 'issue')?.mg ?? 0;
    const returnedMg = totals.find((t) => t.direction === 'return')?.mg ?? 0;

    const result = checkWeighing(
      { direction: data.direction, phoneReading: data.phoneReading, cloudReading: cloud.text, photoHash, capturedAt: new Date(data.capturedAt) },
      {
        now: new Date(),
        scale: { decimals: ws?.scaleDecimals === 2 ? 2 : 3, capacityMg: ws?.scaleCapacityMg ?? 6_000_000 },
        isPhotoSeen: () => seen > 0,
        lot: { status: lot.status, issuedMg, returnedMg, returnToleranceMg: RETURN_TOLERANCE_MG },
        allowSingleReading: data.allowSingleReading,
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
          by: user.id,
        },
      });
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
    };
  }
}

@Controller('weighings')
export class WeighingsController {
  constructor(private readonly weighingsService: WeighingsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }))
  async create(
    @CurrentUser() user: AuthUser,
    @UploadedFile() photo: { buffer: Buffer; mimetype: string; size: number },
    @Body('data') dataText: string,
  ) {
    let raw: unknown;
    try {
      raw = JSON.parse(dataText ?? '');
    } catch {
      throw new AppError('BAD_DATA', 'The "data" field must be JSON', HttpStatus.BAD_REQUEST);
    }
    const parsed = weighingDataSchema.safeParse(raw);
    if (!parsed.success) throw new AppError('BAD_DATA', z.prettifyError(parsed.error), HttpStatus.BAD_REQUEST);
    return this.weighingsService.create(user, parsed.data, photo);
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
