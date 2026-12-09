import { Body, Controller, Get, HttpStatus, Inject, Injectable, Logger, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { balancesByParty, formatWeight, guardianProblems } from '@otto/domain';
import argon2 from 'argon2';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { OutboxService } from '../messaging/outbox.js';
import { pinChangedLine, silverLabourLine, termsChangedText } from '../messaging/texts.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { NumberChangeService, numberChangeView } from './number-change.js';
import { PrivacyService, trustView } from '../trust/privacy.service.js';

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
  /** Labour per gram of silver, in paise. Null: none agreed, so silver lots carry no labour until it is set. */
  silverLabourPaisePerGram: z.int().min(0).max(10_000_000).nullable().default(null),
});

const createSchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['karigar', 'shop', 'specialist']),
  language: z.enum(['en', 'ml', 'hi', 'bn', 'ta']).default('en'),
  whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/).nullable().default(null),
  benchPin: z.string().regex(/^[0-9]{4}$/).optional(),
  terms: termsSchema.default(termsSchema.parse({})),
  /** Under 18: a guardian with their own WhatsApp number must agree before anything is issued or confirmed. */
  under18: z.boolean().default(false),
  guardian: z
    .object({
      name: z.string().trim().min(1).max(80),
      whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/),
      optIn: z.object({ channel: z.enum(['in_person', 'paper']) }).optional(),
    })
    .optional(),
  /** He agreed to WhatsApp messages in person or on a signed paper, after being shown the opt-in words. */
  optIn: z.object({ channel: z.enum(['in_person', 'paper']) }).optional(),
  /** The owner showed him the privacy notice in his language (on the phone or on paper) before adding him. */
  noticeShown: z.object({ channel: z.enum(['in_person', 'paper']) }).optional(),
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
      silverLabourPaisePerGram: z.int().min(0).max(10_000_000).nullable(),
    })
    .partial()
    .optional(),
  under18: z.boolean().optional(),
  guardian: z
    .object({ name: z.string().trim().min(1).max(80), whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/) })
    .nullable()
    .optional(),
  voiceReceipts: z.boolean().optional(),
});
const listQuery = z.object({ type: z.enum(['karigar', 'shop', 'specialist']).optional() });
const numberSchema = z.object({ whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/).nullable() });
const forceSchema = z.object({ reason: z.string().max(500) });

type PartyRow = typeof parties.$inferSelect;

type BalanceMg = { heldFineMg: number; issuedFineMg: number; returnedFineMg: number; lostFineMg?: number };
/** heldFine is open lots only; lostFine is what closed lots lost in making. held = issued - returned - lost. */
const balanceText = (b?: BalanceMg) => ({
  heldFine: formatWeight(b?.heldFineMg ?? 0),
  issuedFine: formatWeight(b?.issuedFineMg ?? 0),
  returnedFine: formatWeight(b?.returnedFineMg ?? 0),
  lostFine: formatWeight(b?.lostFineMg ?? 0),
});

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
      /** Null: no silver rate agreed, so silver lots carry no labour (never the gold rate). */
      silverLabourPaisePerGram: p.silverLabourPaisePerGram,
    },
    balance: balanceText(balance),
    silver: silver ? balanceText(silver) : null,
    // Under 18 and the guardian, WhatsApp opt-in, the notice read, the 24-hour window.
    ...trustView(p),
  };
}

@Injectable()
export class PartiesService {
  private readonly log = new Logger('Parties');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly outbox: OutboxService,
    private readonly numbers: NumberChangeService,
    private readonly privacy: PrivacyService,
  ) {}

  private assertGuardian(input: { under18: boolean; guardianName?: string | null; guardianWhatsapp?: string | null; whatsapp?: string | null }) {
    const problems = guardianProblems(input);
    if (problems.length) {
      throw new AppError('GUARDIAN_NEEDED', "Someone under 18 needs a parent or guardian with their own WhatsApp number, who must agree first.", HttpStatus.BAD_REQUEST, { problems });
    }
  }

  /** Asks the guardian; a failure leaves the person pending and is logged (the owner can ask again). */
  private async askGuardian(workshopId: string, id: string) {
    await this.privacy.requestGuardian(workshopId, id).catch((error: unknown) => this.log.warn(`guardian request for ${id} failed: ${error instanceof Error ? error.message : String(error)}`));
  }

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
    this.assertGuardian({ under18: input.under18, guardianName: input.guardian?.name, guardianWhatsapp: input.guardian?.whatsapp, whatsapp: input.whatsapp });
    const id = newId('pty');
    const guardian = input.under18 && input.guardian ? input.guardian : null;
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
          under18: input.under18,
          guardianName: guardian?.name ?? null,
          guardianWhatsapp: guardian?.whatsapp ?? null,
          guardianStatus: guardian ? 'pending' : null,
        })
        .returning();
      await this.events.append(tx, workshopId, {
        type: 'party.added',
        data: { partyId: id, name: input.name, type: input.type, whatsapp: input.whatsapp, terms: input.terms, under18: input.under18, guardian: guardian ? { name: guardian.name, whatsapp: guardian.whatsapp } : null, by: by ?? null },
      });
      // An opt-in taken face to face or on paper, with the words he was shown, for the number he has now.
      if (input.optIn && input.whatsapp) {
        await this.privacy.recordOptIn(workshopId, id, { subject: 'self', decision: 'agreed', channel: input.optIn.channel, shown: await this.privacy.optInWordsFor(workshopId, input.language) }, tx);
      }
      if (input.noticeShown) await this.privacy.noticeShownInPerson(workshopId, id, input.noticeShown.channel, tx);
      if (guardian?.optIn) {
        await this.privacy.recordOptIn(workshopId, id, { subject: 'guardian', decision: 'agreed', channel: guardian.optIn.channel, shown: await this.privacy.optInWordsFor(workshopId, input.language) }, tx);
      }
      return r!;
    });
    if (guardian) await this.askGuardian(workshopId, id);
    return partyView(guardian || input.optIn || input.noticeShown ? await this.privacy.party(workshopId, id) : row);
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
    // Under 18 and the guardian. A new guardian, or a new guardian number, must agree again.
    const under18 = input.under18 ?? before.under18;
    const guardianIn = input.guardian === undefined ? (before.guardianName ? { name: before.guardianName, whatsapp: before.guardianWhatsapp ?? '' } : null) : input.guardian;
    let askGuardian = false;
    if (input.under18 !== undefined || input.guardian !== undefined) {
      this.assertGuardian({ under18, guardianName: guardianIn?.name, guardianWhatsapp: guardianIn?.whatsapp, whatsapp: before.whatsapp });
      values.under18 = under18;
      if (under18) {
        values.guardianName = guardianIn!.name;
        values.guardianWhatsapp = guardianIn!.whatsapp;
        const sameGuardian = before.under18 && before.guardianWhatsapp?.replace(/[^0-9]/g, '') === guardianIn!.whatsapp.replace(/[^0-9]/g, '');
        if (!sameGuardian) {
          values.guardianStatus = 'pending';
          values.guardianDecidedAt = null;
          // The old guardian's 24-hour window is not the new guardian's.
          values.guardianLastInboundAt = null;
          askGuardian = true;
        }
      } else {
        values.guardianStatus = null;
      }
    }
    if (input.voiceReceipts !== undefined) values.voiceReceipts = input.voiceReceipts;

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const [key, to] of Object.entries(values)) {
      if (key === 'benchPinHash' || key === 'guardianLastInboundAt') continue;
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
    await this.tell(workshopId, row, before, changes, pinChanged).catch((error: unknown) => this.log.warn(`change notice for ${id} failed: ${error instanceof Error ? error.message : String(error)}`));
    if (askGuardian) await this.askGuardian(workshopId, id);
    if (input.whatsapp !== undefined) {
      const { change } = await this.numbers.propose(workshopId, id, input.whatsapp, by ?? null);
      const [after] = await this.db.select().from(parties).where(eq(parties.id, id));
      return { ...partyView(after!), numberChange: change && change.status === 'pending' ? numberChangeView(change) : null };
    }
    return partyView(askGuardian ? await this.privacy.party(workshopId, id) : row);
  }

  private async tell(workshopId: string, after: PartyRow, before: PartyRow, changes: Record<string, { from: unknown; to: unknown }>, pinChanged = false) {
    const [ws] = await this.db.select({ name: workshops.name }).from(workshops).where(eq(workshops.id, workshopId));
    const name = ws?.name ?? 'Your workshop';
    const pct = (bp: unknown) => `${(Number(bp) / 100).toFixed(2)}%`;
    const rupees = (p: unknown) => `₹${(Number(p) / 100).toFixed(2)}/g`;
    const lines: string[] = [];
    if (changes.wastageBp) lines.push(`wastage ${pct(changes.wastageBp.from)} → ${pct(changes.wastageBp.to)}`);
    if (changes.labourPaisePerGram) lines.push(`labour ${rupees(changes.labourPaisePerGram.from)} → ${rupees(changes.labourPaisePerGram.to)}`);
    // Silver's own rate, in his language: "not set" means his silver work carries no labour yet.
    if (changes.silverLabourPaisePerGram) lines.push(silverLabourLine(after.language, changes.silverLabourPaisePerGram.from as number | null, changes.silverLabourPaisePerGram.to as number | null));
    if (changes.paymentDays) lines.push(`payment ${String(changes.paymentDays.from)} → ${String(changes.paymentDays.to)} days`);
    if (changes.scaleGapMg) lines.push(`scale gap ${Number(changes.scaleGapMg.from) / 1000} → ${Number(changes.scaleGapMg.to) / 1000} g`);
    if (changes.purityPpt) lines.push(`purity ${String(changes.purityPpt.from)} → ${String(changes.purityPpt.to)}`);
    const touch = (bp: unknown) => (bp == null ? 'tested touch' : `${(Number(bp) / 100).toFixed(2)}`);
    if (changes.touchToleranceBp) lines.push(`touch tolerance ${touch(changes.touchToleranceBp.from)} → ${touch(changes.touchToleranceBp.to)}`);
    if (changes.creditTouchBp) lines.push(`credited at ${touch(changes.creditTouchBp.from)} → ${touch(changes.creditTouchBp.to)}`);
    if (changes.wastageByTypeBp) lines.push(`wastage by item type ${JSON.stringify(changes.wastageByTypeBp.from ?? {})} → ${JSON.stringify(changes.wastageByTypeBp.to ?? {})}`);
    if (changes.wastageIsWage) lines.push(`wastage as wage ${changes.wastageIsWage.from ? 'yes' : 'no'} → ${changes.wastageIsWage.to ? 'yes' : 'no'}`);
    // A new bench PIN signs for him at the tablet: he is always told, so a PIN he did not set cannot sign quietly.
    if (pinChanged && before.benchPinHash) lines.push(pinChangedLine(after.language));
    if (lines.length && after.whatsapp) await this.outbox.toParty(after, { purpose: 'terms_changed', body: termsChangedText(after.language, name, lines), template: { params: [name, lines.join('; ')] } });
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
