import { Body, Controller, Get, Inject, Injectable, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { balancesByParty, formatWeight } from '@otto/domain';
import argon2 from 'argon2';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, parties } from '../db/schema.js';
import { lockedWeighings } from '../lots/ledger-read.js';

const termsSchema = z.object({
  wastageBp: z.int().min(0).max(2000).default(50),
  labourPaisePerGram: z.int().min(0).default(0),
  paymentDays: z.int().min(0).max(120).default(14),
  whoHallmarks: z.enum(['shop', 'maker']).default('shop'),
  scaleGapMg: z.int().min(0).max(5000).default(300),
  purityPpt: z.int().min(1).max(1000).default(916),
  /** In much of the trade the wastage a karigar saves is his pay. */
  wastageIsWage: z.boolean().default(false),
});

const createSchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['karigar', 'shop', 'specialist']),
  language: z.enum(['en', 'ml', 'hi', 'bn', 'ta']).default('en'),
  whatsapp: z.string().regex(/^\+?[0-9 ]{8,16}$/).nullable().default(null),
  benchPin: z.string().regex(/^[0-9]{4}$/).optional(),
  terms: termsSchema.default(termsSchema.parse({})),
});
const patchSchema = createSchema.partial();
const listQuery = z.object({ type: z.enum(['karigar', 'shop', 'specialist']).optional() });

type PartyRow = typeof parties.$inferSelect;

export function partyView(p: PartyRow, balance?: { heldFineMg: number; issuedFineMg: number; returnedFineMg: number }) {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    language: p.language,
    whatsapp: p.whatsapp,
    hasBenchPin: p.benchPinHash != null,
    terms: {
      wastageBp: p.wastageBp,
      labourPaisePerGram: p.labourPaisePerGram,
      paymentDays: p.paymentDays,
      whoHallmarks: p.whoHallmarks,
      scaleGapMg: p.scaleGapMg,
      purityPpt: p.purityPpt,
      wastageIsWage: p.wastageIsWage,
    },
    balance: {
      heldFine: formatWeight(balance?.heldFineMg ?? 0),
      issuedFine: formatWeight(balance?.issuedFineMg ?? 0),
      returnedFine: formatWeight(balance?.returnedFineMg ?? 0),
    },
  };
}

@Injectable()
export class PartiesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(workshopId: string, type?: PartyRow['type']) {
    const where = type ? and(eq(parties.workshopId, workshopId), eq(parties.type, type)) : eq(parties.workshopId, workshopId);
    const rows = await this.db.select().from(parties).where(where).orderBy(parties.name);
    const balances = balancesByParty(await lockedWeighings(this.db, workshopId));
    return rows.map((p) => partyView(p, balances.get(p.id)));
  }

  async get(workshopId: string, id: string) {
    const [p] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, id))).limit(1);
    if (!p) throw notFound('Party');
    const balances = balancesByParty(await lockedWeighings(this.db, workshopId, { partyId: id }));
    const openLots = await this.db
      .select({ id: lots.id, ref: lots.ref, item: lots.item, dueDate: lots.dueDate })
      .from(lots)
      .where(and(eq(lots.karigarId, id), eq(lots.status, 'open')))
      .orderBy(desc(lots.createdAt));
    return { ...partyView(p, balances.get(id)), openLots };
  }

  async create(workshopId: string, input: z.infer<typeof createSchema>) {
    const id = newId('pty');
    const [row] = await this.db
      .insert(parties)
      .values({
        id,
        workshopId,
        name: input.name,
        type: input.type,
        language: input.language,
        whatsapp: input.whatsapp,
        benchPinHash: input.benchPin ? await argon2.hash(input.benchPin) : null,
        ...input.terms,
      })
      .returning();
    return partyView(row!);
  }

  async update(workshopId: string, id: string, input: z.infer<typeof patchSchema>) {
    const values: Partial<PartyRow> = {};
    if (input.name) values.name = input.name;
    if (input.type) values.type = input.type;
    if (input.language) values.language = input.language;
    if (input.whatsapp !== undefined) values.whatsapp = input.whatsapp;
    if (input.benchPin) values.benchPinHash = await argon2.hash(input.benchPin);
    if (input.terms) Object.assign(values, input.terms);
    const [row] = await this.db.update(parties).set(values).where(and(eq(parties.workshopId, workshopId), eq(parties.id, id))).returning();
    if (!row) throw notFound('Party');
    return partyView(row);
  }
}

@Controller('parties')
export class PartiesController {
  constructor(private readonly parties: PartiesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.parties.list(user.workshopId, q.type);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.parties.create(user.workshopId, body);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.parties.get(user.workshopId, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: patchSchema }) body: z.infer<typeof patchSchema>) {
    return this.parties.update(user.workshopId, id, body);
  }
}

@Module({ controllers: [PartiesController], providers: [PartiesService], exports: [PartiesService] })
export class PartiesModule {}
