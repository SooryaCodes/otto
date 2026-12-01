import { Body, Controller, Get, HttpStatus, Inject, Injectable, Logger, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { balancesByParty, formatWeight } from '@otto/domain';
import argon2 from 'argon2';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { MESSENGER, type Messenger } from '../messaging/messenger.js';
import { termsChangedText } from '../messaging/texts.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { NumberChangeService, numberChangeView } from './number-change.js';

const wastageByType = z.object({ plain: z.int().min(0).max(5000), stone_set: z.int().min(0).max(5000), kundan: z.int().min(0).max(5000), enamel: z.int().min(0).max(5000) }).partial();

const termsSchema = z.object({
  wastageBp: z.int().min(0).max(2000).default(50),
  labourPaisePerGram: z.int().min(0).default(0),
  paymentDays: z.int().min(0).max(120).default(14),
  whoHallmarks: z.enum(['shop', 'maker']).default('shop'),
  scaleGapMg: z.int().min(0).max(5000).default(300),
  purityPpt: z.int().min(1).max(1000).default(916),
  /** In much of the trade the wastage a karigar saves is his pay. */
  wastageIsWage: z.boolean().default(false),
  /** How far apart two touch tests may be before a return is flagged, in basis points (40 = 0.40 touch). */
  touchToleranceBp: z.int().min(0).max(500).default(40),
  /** Touch-based settlement: credit returned pieces at this touch (9200 = 92.00). Null: at the tested touch. */
  creditTouchBp: z.int().min(1).max(10_000).nullable().default(null),
  /** Wastage per item type when it differs from the usual one. */
  wastageByTypeBp: wastageByType.nullable().default(null),
});

const createSchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['karigar', 'shop', 'specialist']),
  language: z.enum(['en', 'ml', 'hi', 'bn', 'ta']).default('en'),
  whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/).nullable().default(null),
  benchPin: z.string().regex(/^[0-9]{4}$/).optional(),
  terms: termsSchema.default(termsSchema.parse({})),
  /** Receipts after a lock also as a voice note in his language. */
  voiceReceipts: z.boolean().default(false),
});
// Not createSchema.partial(): Zod 4 still applies defaults inside partial(), which would reset a
// person's language, number and terms whenever one field is patched.
const patchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  type: z.enum(['karigar', 'shop', 'specialist']).optional(),
  language: z.enum(['en', 'ml', 'hi', 'bn', 'ta']).optional(),
  whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/).nullable().optional(),
  benchPin: z.string().regex(/^[0-9]{4}$/).optional(),
  terms: z
    .object({
      wastageBp: z.int().min(0).max(2000),
      labourPaisePerGram: z.int().min(0),
      paymentDays: z.int().min(0).max(120),
      whoHallmarks: z.enum(['shop', 'maker']),
      scaleGapMg: z.int().min(0).max(5000),
      purityPpt: z.int().min(1).max(1000),
      wastageIsWage: z.boolean(),
      touchToleranceBp: z.int().min(0).max(500),
      creditTouchBp: z.int().min(1).max(10_000).nullable(),
      wastageByTypeBp: wastageByType.nullable(),
    })
    .partial()
    .optional(),
  voiceReceipts: z.boolean().optional(),
});
const listQuery = z.object({ type: z.enum(['karigar', 'shop', 'specialist']).optional() });
const numberSchema = z.object({ whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/).nullable() });
const forceSchema = z.object({ reason: z.string().max(500) });

type PartyRow = typeof parties.$inferSelect;

type BalanceMg = { heldFineMg: number; issuedFineMg: number; returnedFineMg: number };
const balanceText = (b?: BalanceMg) => ({ heldFine: formatWeight(b?.heldFineMg ?? 0), issuedFine: formatWeight(b?.issuedFineMg ?? 0), returnedFine: formatWeight(b?.returnedFineMg ?? 0) });

/** `balance` is gold only. Silver, where the person has any, is its own account in `silver`. */
export function partyView(p: PartyRow, balance?: BalanceMg, silver?: BalanceMg) {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    language: p.language,
    whatsapp: p.whatsapp,
    hasBenchPin: p.benchPinHash != null,
    voiceReceipts: p.voiceReceipts,
    terms: {
      wastageBp: p.wastageBp,
      labourPaisePerGram: p.labourPaisePerGram,
      paymentDays: p.paymentDays,
      whoHallmarks: p.whoHallmarks,
      scaleGapMg: p.scaleGapMg,
      purityPpt: p.purityPpt,
      wastageIsWage: p.wastageIsWage,
      touchToleranceBp: p.touchToleranceBp,
      creditTouchBp: p.creditTouchBp,
      wastageByTypeBp: p.wastageByTypeBp ?? null,
    },
    balance: balanceText(balance),
    silver: silver ? balanceText(silver) : null,
  };
}

@Injectable()
export class PartiesService {
  private readonly log = new Logger('Parties');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    private readonly numbers: NumberChangeService,
  ) {}

  async list(workshopId: string, type?: PartyRow['type']) {
    const where = type ? and(eq(parties.workshopId, workshopId), eq(parties.type, type)) : eq(parties.workshopId, workshopId);
    const rows = await this.db.select().from(parties).where(where).orderBy(parties.name);
    const locked = await lockedWeighings(this.db, workshopId);
    const balances = balancesByParty(locked);
    const silver = balancesByParty(locked, 'silver');
    return rows.map((p) => partyView(p, balances.get(p.id), silver.get(p.id)));
  }

  async get(workshopId: string, id: string) {
    const [p] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, id))).limit(1);
    if (!p) throw notFound('Party');
    const locked = await lockedWeighings(this.db, workshopId, { partyId: id });
    const balances = balancesByParty(locked);
    const silver = balancesByParty(locked, 'silver');
    const openLots = await this.db
      .select({ id: lots.id, ref: lots.ref, item: lots.item, dueDate: lots.dueDate })
      .from(lots)
      .where(and(eq(lots.karigarId, id), eq(lots.status, 'open')))
      .orderBy(desc(lots.createdAt));
    const pending = await this.numbers.pendingFor(id);
    return { ...partyView(p, balances.get(id), silver.get(id)), openLots, numberChange: pending ? numberChangeView(pending) : null };
  }

  async create(workshopId: string, input: z.infer<typeof createSchema>, by?: string) {
    const id = newId('pty');
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx
        .insert(parties)
        .values({
          id,
          workshopId,
          name: input.name,
          type: input.type,
          language: input.language,
          whatsapp: input.whatsapp,
          benchPinHash: input.benchPin ? await argon2.hash(input.benchPin) : null,
          voiceReceipts: input.voiceReceipts,
          ...input.terms,
        })
        .returning();
      await this.events.append(tx, workshopId, { type: 'party.added', data: { partyId: id, name: input.name, type: input.type, whatsapp: input.whatsapp, terms: input.terms, by: by ?? null } });
      return r!;
    });
    return partyView(row);
  }

  /**
   * Every change to a person or their terms is an event in the chain, and the person is told in their
   * language. A new WhatsApp number is only proposed here: it waits for him to confirm from his old
   * number or at the bench (see NumberChangeService), so nobody's number can be switched quietly to
   * one that someone else controls.
   */
  async update(workshopId: string, id: string, input: z.infer<typeof patchSchema>, by?: string) {
    const [before] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, id))).limit(1);
    if (!before) throw notFound('Party');
    const values: Partial<PartyRow> = {};
    if (input.name) values.name = input.name;
    if (input.type) values.type = input.type;
    if (input.language) values.language = input.language;
    if (input.benchPin) values.benchPinHash = await argon2.hash(input.benchPin);
    if (input.terms) Object.assign(values, input.terms);
    if (input.voiceReceipts !== undefined) values.voiceReceipts = input.voiceReceipts;

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const [key, to] of Object.entries(values)) {
      if (key === 'benchPinHash') continue;
      const from = before[key as keyof PartyRow];
      if (JSON.stringify(from ?? null) !== JSON.stringify(to ?? null)) changes[key] = { from, to };
    }
    const pinChanged = values.benchPinHash !== undefined;

    const row = await this.db.transaction(async (tx) => {
      // A patch with only a new number changes nothing here; the number is proposed below.
      if (!Object.keys(values).length) return before;
      const [r] = await tx.update(parties).set(values).where(and(eq(parties.workshopId, workshopId), eq(parties.id, id))).returning();
      if (Object.keys(changes).length || pinChanged) {
        await this.events.append(tx, workshopId, { type: 'party.updated', data: { partyId: id, changes, pinChanged, by: by ?? null } });
      }
      return r!;
    });
    await this.tell(workshopId, row, before, changes).catch((error: unknown) => this.log.warn(`change notice for ${id} failed: ${error instanceof Error ? error.message : String(error)}`));
    if (input.whatsapp !== undefined) {
      const { change } = await this.numbers.propose(workshopId, id, input.whatsapp, by ?? null);
      const [after] = await this.db.select().from(parties).where(eq(parties.id, id));
      return { ...partyView(after!), numberChange: change && change.status === 'pending' ? numberChangeView(change) : null };
    }
    return partyView(row);
  }

  private async tell(workshopId: string, after: PartyRow, before: PartyRow, changes: Record<string, { from: unknown; to: unknown }>) {
    const [ws] = await this.db.select({ name: workshops.name }).from(workshops).where(eq(workshops.id, workshopId));
    const name = ws?.name ?? 'Your workshop';
    const who = (whatsapp: string | null) => ({ id: after.id, name: after.name, language: after.language, whatsapp });
    const pct = (bp: unknown) => `${(Number(bp) / 100).toFixed(2)}%`;
    const rupees = (p: unknown) => `₹${(Number(p) / 100).toFixed(2)}/g`;
    const lines: string[] = [];
    if (changes.wastageBp) lines.push(`wastage ${pct(changes.wastageBp.from)} → ${pct(changes.wastageBp.to)}`);
    if (changes.labourPaisePerGram) lines.push(`labour ${rupees(changes.labourPaisePerGram.from)} → ${rupees(changes.labourPaisePerGram.to)}`);
    if (changes.paymentDays) lines.push(`payment ${String(changes.paymentDays.from)} → ${String(changes.paymentDays.to)} days`);
    if (changes.scaleGapMg) lines.push(`scale gap ${Number(changes.scaleGapMg.from) / 1000} → ${Number(changes.scaleGapMg.to) / 1000} g`);
    if (changes.purityPpt) lines.push(`purity ${String(changes.purityPpt.from)} → ${String(changes.purityPpt.to)}`);
    const touch = (bp: unknown) => (bp == null ? 'tested touch' : `${(Number(bp) / 100).toFixed(2)}`);
    if (changes.touchToleranceBp) lines.push(`touch tolerance ${touch(changes.touchToleranceBp.from)} → ${touch(changes.touchToleranceBp.to)}`);
    if (changes.creditTouchBp) lines.push(`credited at ${touch(changes.creditTouchBp.from)} → ${touch(changes.creditTouchBp.to)}`);
    if (changes.wastageByTypeBp) lines.push(`wastage by item type ${JSON.stringify(changes.wastageByTypeBp.from ?? {})} → ${JSON.stringify(changes.wastageByTypeBp.to ?? {})}`);
    if (changes.wastageIsWage) lines.push(`wastage as wage ${changes.wastageIsWage.from ? 'yes' : 'no'} → ${changes.wastageIsWage.to ? 'yes' : 'no'}`);
    if (lines.length && after.whatsapp) await this.messenger.sendText(workshopId, who(after.whatsapp), termsChangedText(after.language, name, lines));
  }
}

@Controller('parties')
export class PartiesController {
  constructor(
    private readonly parties: PartiesService,
    private readonly numbers: NumberChangeService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.parties.list(user.workshopId, q.type);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.parties.create(user.workshopId, body, user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.parties.get(user.workshopId, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: patchSchema }) body: z.infer<typeof patchSchema>) {
    return this.parties.update(user.workshopId, id, body, user.id);
  }

  /** Proposes a new WhatsApp number. It takes effect when he confirms from the old number or at the bench. */
  @Post(':id/number-change')
  async proposeNumber(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: numberSchema }) body: z.infer<typeof numberSchema>) {
    const { plan, change } = await this.numbers.propose(user.workshopId, id, body.whatsapp, user.id);
    return { plan, change: change ? numberChangeView(change) : null };
  }

  /** The old phone is lost: the owner changes the number without his tap, with a written reason. */
  @Post(':id/number-change/force')
  async forceNumber(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: forceSchema }) body: z.infer<typeof forceSchema>) {
    if (user.role !== 'owner') throw new AppError('OWNER_ONLY', 'Only the owner can force a number change', HttpStatus.FORBIDDEN);
    return numberChangeView(await this.numbers.force(user.workshopId, id, body.reason, user.id));
  }
}

@Module({ controllers: [PartiesController], providers: [PartiesService, NumberChangeService], exports: [PartiesService, NumberChangeService] })
export class PartiesModule {}
