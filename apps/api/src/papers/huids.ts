import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpStatus, Inject, Injectable, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type HuidStatus, HUID_STATUSES, canMoveHuid, checkHuid, formatWeight, nextHuidStatuses, parseWeight, purityMark } from '@otto/domain';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { customAlphabet } from 'nanoid';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db, type DbOrTx } from '../db/db.module.js';
import { hallmarkWeights, huids, lots } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';

const make = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 16);
/** Ids for the papers tables, in the same readable style as common/ids.ts. */
export const paperId = (prefix: 'hui' | 'hmw') => `${prefix}_${make()}`;

const weightText = z.string().regex(/^\d{1,5}\.\d{3}$/, 'Weight needs three decimals, like 8.500');

export const addHuidsSchema = z.object({
  centre: z.string().min(2).max(120).optional(),
  tripId: z.string().optional(),
  items: z
    .array(
      z.object({
        huid: z.string().max(20),
        article: z.string().min(1).max(80).optional(),
        weight: weightText.optional(),
        purityPpt: z.int().min(1).max(1000).optional(),
      }),
    )
    .min(1)
    .max(60),
});

export const huidStatusSchema = z.object({
  status: z.enum(HUID_STATUSES as [HuidStatus, ...HuidStatus[]]),
  soldTo: z.enum(['consumer', 'jeweller']).optional(),
  note: z.string().max(300).optional(),
});

const listSchema = z.object({ status: z.enum(HUID_STATUSES as [HuidStatus, ...HuidStatus[]]).optional(), lotId: z.string().optional() });

const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
const RECEIPT_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

type HuidRow = typeof huids.$inferSelect;

/**
 * HUIDs from the hallmarking centre's receipt. Each is stored with the receipt photo and its
 * SHA-256, linked to its lot, and moves through the BIS HUID Transfer states with an event each time.
 */
@Injectable()
export class HuidsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly events: EventsService,
  ) {}

  async view(h: HuidRow, lotRef?: string) {
    return {
      id: h.id,
      huid: h.huid,
      lotId: h.lotId,
      lotRef: lotRef ?? null,
      tripId: h.tripId,
      metal: h.metal,
      purityPpt: h.purityPpt,
      purity: purityMark(h.metal, h.purityPpt),
      article: h.article,
      weight: h.weightMg == null ? null : formatWeight(h.weightMg),
      centre: h.centre,
      receiptUrl: h.receiptPhotoKey ? await this.files.url(h.receiptPhotoKey) : null,
      receiptSha256: h.receiptPhotoSha256,
      status: h.status,
      soldTo: h.soldTo,
      documentId: h.documentId,
      next: nextHuidStatuses(h.status),
      statusAt: h.statusAt,
      createdAt: h.createdAt,
    };
  }

  async list(workshopId: string, filter: z.infer<typeof listSchema>) {
    const conds = [eq(huids.workshopId, workshopId)];
    if (filter.status) conds.push(eq(huids.status, filter.status));
    if (filter.lotId) conds.push(eq(huids.lotId, filter.lotId));
    const rows = await this.db.select({ h: huids, ref: lots.ref }).from(huids).innerJoin(lots, eq(lots.id, huids.lotId)).where(and(...conds)).orderBy(asc(lots.ref), asc(huids.createdAt), asc(huids.huid));
    return Promise.all(rows.map((r) => this.view(r.h, r.ref)));
  }

  async rows(workshopId: string, ids: string[], db: DbOrTx = this.db) {
    if (!ids.length) return [];
    return db.select({ h: huids, lot: lots }).from(huids).innerJoin(lots, eq(lots.id, huids.lotId)).where(and(eq(huids.workshopId, workshopId), inArray(huids.id, ids)));
  }

  async add(user: AuthUser, lotId: string, data: z.infer<typeof addHuidsSchema>, photo: { buffer: Buffer; mimetype: string; size: number } | undefined) {
    const [lot] = await this.db.select().from(lots).where(and(eq(lots.workshopId, user.workshopId), eq(lots.id, lotId)));
    if (!lot) throw notFound('Lot');

    // Every HUID is checked before anything is stored; one bad code stops the whole receipt.
    const problems: { index: number; huid: string; reason: string }[] = [];
    const seen = new Set<string>();
    const clean = data.items.map((item, index) => {
      const c = checkHuid(item.huid);
      if (!c.ok) {
        problems.push({ index, huid: item.huid, reason: c.reason });
        return null;
      }
      if (seen.has(c.huid)) problems.push({ index, huid: c.huid, reason: 'duplicate' });
      seen.add(c.huid);
      return { ...item, huid: c.huid };
    });
    if (problems.length) throw new AppError('BAD_HUID', 'A HUID is six letters or digits, like AB12CD. Check the receipt and try again.', HttpStatus.BAD_REQUEST, { items: problems });

    if (!photo?.buffer?.length) throw new AppError('PHOTO_MISSING', 'Add a photo of the hallmarking centre\'s receipt');
    if (photo.size > MAX_RECEIPT_BYTES) throw new AppError('PHOTO_TOO_BIG', 'The photo is larger than 8 MB');
    const ext = RECEIPT_TYPES[photo.mimetype];
    if (!ext) throw new AppError('PHOTO_TYPE', 'Send a JPEG, PNG or WebP photo');

    const codes = clean.map((c) => c!.huid);
    const taken = await this.db.select({ huid: huids.huid }).from(huids).where(and(eq(huids.workshopId, user.workshopId), inArray(huids.huid, codes)));
    if (taken.length) throw new AppError('HUID_TAKEN', 'This HUID is already in Otto', HttpStatus.CONFLICT, { huids: taken.map((t) => t.huid) });

    let centre = data.centre ?? null;
    if (data.tripId) {
      const [trip] = await this.db.select().from(hallmarkWeights).where(and(eq(hallmarkWeights.workshopId, user.workshopId), eq(hallmarkWeights.id, data.tripId)));
      if (!trip) throw notFound('Hallmarking trip');
      centre ??= trip.centre;
    }

    const sha256 = createHash('sha256').update(photo.buffer).digest('hex');
    const receiptKey = `${user.workshopId}/huid-receipts/${paperId('hui')}.${ext}`;
    await this.files.put(receiptKey, photo.buffer, photo.mimetype);

    const rows = await this.db.transaction(async (tx) => {
      const values = clean.map((c) => ({
        id: paperId('hui'),
        workshopId: user.workshopId,
        lotId,
        tripId: data.tripId ?? null,
        huid: c!.huid,
        metal: lot.metal,
        purityPpt: c!.purityPpt ?? lot.purityPpt,
        article: c!.article ?? lot.item,
        weightMg: c!.weight ? parseWeight(c!.weight) : null,
        centre,
        receiptPhotoKey: receiptKey,
        receiptPhotoSha256: sha256,
        status: 'in_stock' as const,
        createdBy: user.id,
      }));
      const inserted = await tx.insert(huids).values(values).returning();
      await this.events.append(tx, user.workshopId, {
        type: 'huid.added',
        lotId,
        data: {
          huids: inserted.map((h) => ({ id: h.id, huid: h.huid, article: h.article, metal: h.metal, purityPpt: h.purityPpt, weight: h.weightMg == null ? null : formatWeight(h.weightMg) })),
          centre,
          tripId: data.tripId ?? null,
          receiptSha256: sha256,
          by: user.id,
        },
      });
      return inserted;
    });
    return Promise.all(rows.map((r) => this.view(r, lot.ref)));
  }

  /** One status change, checked against the allowed moves, with an event. Runs inside the caller's transaction when given. */
  async move(tx: DbOrTx, workshopId: string, row: HuidRow, to: HuidStatus, opts: { soldTo?: 'consumer' | 'jeweller' | null; documentId?: string | null; note?: string | null; by: string }) {
    if (!canMoveHuid(row.status, to)) {
      throw new AppError('BAD_STATUS_CHANGE', `A HUID that is ${row.status.replace('_', ' ')} cannot become ${to.replace('_', ' ')}`, HttpStatus.CONFLICT, { huid: row.huid, from: row.status, to, allowed: nextHuidStatuses(row.status) });
    }
    const soldTo = to === 'sold' ? (opts.soldTo ?? 'jeweller') : row.soldTo;
    const [updated] = await tx
      .update(huids)
      .set({ status: to, soldTo, documentId: opts.documentId ?? row.documentId, statusAt: new Date() })
      .where(and(eq(huids.id, row.id), eq(huids.status, row.status)))
      .returning();
    if (!updated) throw new AppError('BAD_STATUS_CHANGE', 'This HUID changed while you were saving. Try again.', HttpStatus.CONFLICT);
    await this.events.append(tx, workshopId, {
      type: 'huid.status_changed',
      lotId: row.lotId,
      data: { huidId: row.id, huid: row.huid, from: row.status, to, soldTo: to === 'sold' ? soldTo : null, documentId: opts.documentId ?? null, note: opts.note ?? null, by: opts.by },
    });
    return updated;
  }

  async setStatus(user: AuthUser, id: string, body: z.infer<typeof huidStatusSchema>) {
    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(huids).where(and(eq(huids.workshopId, user.workshopId), eq(huids.id, id)));
      if (!row) throw notFound('HUID');
      return this.move(tx, user.workshopId, row, body.status, { soldTo: body.soldTo ?? null, note: body.note ?? null, by: user.id });
    });
    const [lot] = await this.db.select({ ref: lots.ref }).from(lots).where(eq(lots.id, updated.lotId));
    return this.view(updated, lot?.ref);
  }
}

@Controller()
export class HuidsController {
  constructor(private readonly huidsService: HuidsService) {}

  @Get('lots/:id/huids')
  forLot(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.huidsService.list(user.workshopId, { lotId: id });
  }

  /** multipart: `photo` (the centre's receipt) and `data` JSON { centre?, tripId?, items: [{ huid, article?, weight?, purityPpt? }] }. */
  @Post('lots/:id/huids')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_RECEIPT_BYTES } }))
  add(@CurrentUser() user: AuthUser, @Param('id') id: string, @UploadedFile() photo: { buffer: Buffer; mimetype: string; size: number } | undefined, @Body('data') dataText: string) {
    let raw: unknown;
    try {
      raw = JSON.parse(dataText ?? '');
    } catch {
      throw new AppError('BAD_DATA', 'The "data" field must be JSON');
    }
    const parsed = addHuidsSchema.safeParse(raw);
    if (!parsed.success) throw new AppError('BAD_DATA', z.prettifyError(parsed.error));
    return this.huidsService.add(user, id, parsed.data, photo);
  }

  @Get('huids')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.huidsService.list(user.workshopId, q);
  }

  @Post('huids/:id/status')
  status(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: huidStatusSchema }) body: z.infer<typeof huidStatusSchema>) {
    return this.huidsService.setStatus(user, id, body);
  }
}
