import { Controller, Get, Inject, Injectable, Param, Query } from '@nestjs/common';
import { type MessageRates, type ReplyIntent, billingMonth, classifyMessage, formatRupees, meterOf, priceMessages } from '@otto/domain';
import { and, asc, eq, gte, inArray, isNotNull, lt } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { notFound } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, messages, parties } from '../db/schema.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';

type MessageRow = typeof messages.$inferSelect;

const monthQuery = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() });

function monthRange(month: string): { from: Date; to: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 1)) };
}

/**
 * What WhatsApp costs, per lot and per month: messages counted by Meta's category and priced from
 * config, in integer paise. Assumes the workshop has its own business number (the free service
 * allowance is per number).
 */
@Injectable()
export class MeterService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(FILE_STORE) private readonly files: FileStore,
  ) {}

  rates(): MessageRates & { source: string } {
    return {
      utilityPaisePer1000: this.env.WHATSAPP_UTILITY_PAISE_PER_1000,
      servicePaisePer1000: this.env.WHATSAPP_SERVICE_PAISE_PER_1000,
      serviceFreePerMonth: this.env.WHATSAPP_SERVICE_FREE_PER_MONTH,
      gstBp: this.env.WHATSAPP_GST_BP,
      source: 'India rates from 1 Oct 2026, before 18% GST: Meta WhatsApp pricing page and Free Press Journal, 30 Sep 2026. Set in WHATSAPP_*_PAISE_PER_1000.',
    };
  }

  /** Every charged message of the workshop in the given months, so the free allowance is counted in order. */
  private async charged(workshopId: string, months: string[]) {
    if (!months.length) return [];
    const sorted = [...months].sort();
    const from = monthRange(sorted[0]!).from;
    const to = monthRange(sorted.at(-1)!).to;
    return this.db
      .select({ id: messages.id, category: messages.category, at: messages.createdAt, lotId: messages.lotId, channel: messages.channel })
      .from(messages)
      .where(and(eq(messages.workshopId, workshopId), eq(messages.direction, 'out'), isNotNull(messages.category), gte(messages.createdAt, from), lt(messages.createdAt, to)));
  }

  private view(rows: { id: string; category: 'utility' | 'service' | null; at: Date; channel: MessageRow['channel'] }[], all: { id: string; category: 'utility' | 'service' | null; at: Date }[], withheld: number) {
    const rates = this.rates();
    const priced = priceMessages(all.map((m) => ({ id: m.id, category: m.category!, at: m.at })), rates);
    const ids = new Set(rows.map((r) => r.id));
    const m = meterOf(priced.filter((p) => ids.has(p.id)), rates.gstBp);
    return {
      ...m,
      withheld,
      totalText: formatRupees(m.totalPaise),
      totalWithGstText: formatRupees(m.totalWithGstPaise),
      simulated: rows.some((r) => r.channel === 'simulated'),
      rates,
    };
  }

  async forLot(workshopId: string, lotId: string) {
    const out = await this.db.select().from(messages).where(and(eq(messages.workshopId, workshopId), eq(messages.lotId, lotId), eq(messages.direction, 'out')));
    const chargedRows = out.filter((m) => m.category).map((m) => ({ id: m.id, category: m.category, at: m.createdAt, channel: m.channel }));
    const all = await this.charged(workshopId, [...new Set(chargedRows.map((r) => billingMonth(r.at)))]);
    const withheld = out.filter((m) => m.status === 'withheld' || m.status === 'skipped').length;
    return { lotId, ...this.view(chargedRows, all, withheld) };
  }

  async forMonth(workshopId: string, month: string) {
    const all = await this.charged(workshopId, [month]);
    const { from, to } = monthRange(month);
    const withheld = (
      await this.db
        .select({ status: messages.status })
        .from(messages)
        .where(and(eq(messages.workshopId, workshopId), eq(messages.direction, 'out'), inArray(messages.status, ['withheld', 'skipped']), gte(messages.createdAt, from), lt(messages.createdAt, to)))
    ).length;
    return { month, ...this.view(all, all, withheld) };
  }

  /** Voice notes about a lot: the audio kept as evidence with its SHA-256, what Otto heard, and the read-back it sent. */
  async voiceNotes(workshopId: string, lotId: string) {
    const inbound = await this.db
      .select({ m: messages, party: { id: parties.id, name: parties.name } })
      .from(messages)
      .leftJoin(parties, eq(parties.id, messages.partyId))
      .where(and(eq(messages.workshopId, workshopId), eq(messages.lotId, lotId), eq(messages.direction, 'in'), isNotNull(messages.mediaSha256)))
      .orderBy(asc(messages.createdAt));
    const replies = inbound.length
      ? await this.db.select().from(messages).where(and(inArray(messages.inReplyTo, inbound.map((r) => r.m.id)), eq(messages.direction, 'out')))
      : [];
    return Promise.all(
      inbound.map(async ({ m, party }) => {
        const readBack = replies.find((r) => r.inReplyTo === m.id && r.purpose === 'read_back') ?? null;
        const transcript = m.body.startsWith('[') ? null : m.body;
        return {
          id: m.id,
          at: m.createdAt.toISOString(),
          party: party ?? { id: m.partyId ?? '', name: '' },
          weighingId: m.weighingId,
          audioUrl: m.mediaKey ? await this.files.url(m.mediaKey) : null,
          sha256: m.mediaSha256,
          mime: m.mediaMime,
          bytes: m.mediaBytes,
          transcript,
          intent: transcript ? classifyMessage(transcript) : ('unclear' as ReplyIntent),
          readBack: readBack ? { body: readBack.body, at: readBack.createdAt.toISOString(), status: readBack.status } : null,
          simulated: m.channel === 'simulated',
        };
      }),
    );
  }
}

@Controller()
export class MeterController {
  constructor(
    private readonly meter: MeterService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Get('lots/:id/messages')
  async lot(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const [lot] = await this.db.select({ id: lots.id }).from(lots).where(and(eq(lots.workshopId, user.workshopId), eq(lots.id, id)));
    if (!lot) throw notFound('Lot');
    return { meter: await this.meter.forLot(user.workshopId, id), voiceNotes: await this.meter.voiceNotes(user.workshopId, id) };
  }

  @Get('messages/meter')
  month(@CurrentUser() user: AuthUser, @Query({ schema: monthQuery }) q: z.infer<typeof monthQuery>) {
    return this.meter.forMonth(user.workshopId, q.month ?? billingMonth(new Date()));
  }
}
