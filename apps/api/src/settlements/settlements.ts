import { Body, Controller, Get, Inject, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { fineOf, formatRupees, formatWeight, settle } from '@otto/domain';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, parties, settlements } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { MESSENGER, type Messenger } from '../messaging/messenger.js';

type Row = typeof settlements.$inferSelect;

export function settlementView(s: Row) {
  const data = s.data as ReturnType<typeof settle>;
  return {
    id: s.id,
    partyId: s.partyId,
    status: s.status,
    labour: formatRupees(s.labourPaise),
    saved: formatWeight(data.savedMg),
    over: formatWeight(data.overMg),
    /** Saved and over per metal: gold and silver never add. Older settlements have gold only. */
    byMetal: Object.fromEntries(
      Object.entries(data.byMetal ?? { gold: { savedMg: data.savedMg, overMg: data.overMg, fineShortMg: 0 } }).map(([m, t]) => [m, { saved: formatWeight(t.savedMg), over: formatWeight(t.overMg), fineShort: formatWeight(t.fineShortMg) }]),
    ),
    wastageIsWage: data.wastageIsWage,
    lines: data.lines.map((l) => ({
      ref: l.ref,
      item: l.item,
      metal: l.metal ?? 'gold',
      issued: formatWeight(l.issuedMg),
      piece: formatWeight(l.pieceMg),
      scrap: formatWeight(l.scrapMg),
      loss: formatWeight(l.lossMg),
      allowed: formatWeight(l.allowedMg),
      saved: formatWeight(l.savedMg),
      labour: formatRupees(l.labour),
      issuedFine: l.issuedFineMg == null ? null : formatWeight(l.issuedFineMg),
      returnedFine: l.returnedFineMg == null ? null : formatWeight(l.returnedFineMg),
      fineShort: l.fineShortMg == null ? null : formatWeight(l.fineShortMg),
    })),
    karigarNote: s.karigarNote,
    createdAt: s.createdAt,
    sentAt: s.sentAt,
    decidedAt: s.decidedAt,
  };
}

/** Settlements go to both parties for approval: the owner first, then the karigar, who sees every line. */
@Injectable()
export class SettlementsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly links: LinksService,
    @Inject(MESSENGER) private readonly messenger: Messenger,
  ) {}

  /** Lots with a confirmed returned piece that are not in any settlement yet (questioned ones are redone). */
  async unsettledLots(workshopId: string, partyId: string) {
    const used = await this.db.select({ lotIds: settlements.lotIds }).from(settlements).where(and(eq(settlements.partyId, partyId), ne(settlements.status, 'questioned')));
    const settled = new Set(used.flatMap((u) => u.lotIds as string[]));
    const locked = await lockedWeighings(this.db, workshopId, { partyId });
    const returned = [...new Set(locked.filter((w) => w.direction === 'return' && w.grossMg > 0).map((w) => w.lotId))].filter((id) => !settled.has(id));
    return { returned, locked };
  }

  async partiesToSettle(workshopId: string) {
    const ps = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), inArray(parties.type, ['karigar', 'specialist'])));
    const out = [];
    for (const p of ps) {
      const { returned } = await this.unsettledLots(workshopId, p.id);
      if (returned.length) out.push({ party: p, lotIds: returned });
    }
    return out;
  }

  /** Builds the settlement (code does every sum) as a draft, not yet sent to anyone. */
  async build(workshopId: string, partyId: string) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Party');
    const { returned, locked } = await this.unsettledLots(workshopId, partyId);
    if (!returned.length) throw new AppError('NOTHING_TO_SETTLE', 'No confirmed returns waiting to be settled');
    const lotRows = await this.db.select().from(lots).where(inArray(lots.id, returned));
    const inputs = lotRows.map((l) => {
      const ws = locked.filter((w) => w.lotId === l.id);
      const issued = ws.filter((w) => w.direction === 'issue');
      const returned = ws.filter((w) => w.direction === 'return');
      return {
        lotId: l.id,
        ref: l.ref,
        item: l.item,
        metal: l.metal,
        issuedMg: issued.reduce((s, w) => s + w.grossMg, 0),
        // Labour and wastage are on net gold: stones in the pieces are not gold.
        pieceMg: returned.reduce((s, w) => s + w.grossMg - (w.stoneMg ?? 0), 0),
        scrapMg: returned.reduce((s, w) => s + w.scrapMg, 0),
        // Fine at each weighing's own touch; a touch-based lot credits pieces at the agreed touch.
        issuedFineMg: issued.reduce((s, w) => s + fineOf(w), 0),
        returnedFineMg: returned.reduce((s, w) => s + fineOf(w), 0),
        // Each lot is settled on the terms agreed when it was issued.
        wastageBp: l.wastageBp ?? undefined,
        labourPaisePerGram: l.labourPaisePerGram ?? undefined,
      };
    });
    const result = settle(inputs, { labourPaisePerGram: party.labourPaisePerGram, wastageBp: party.wastageBp, wastageIsWage: party.wastageIsWage });
    const id = newId('stl');
    const [row] = await this.db.insert(settlements).values({ id, workshopId, partyId, lotIds: returned, data: result, labourPaise: result.labourTotal }).returning();
    return { row: row!, party };
  }

  /** After the owner approves: send it to the karigar with a link to his account. */
  async send(workshopId: string, settlementId: string, userId: string) {
    const [s] = await this.db.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.id, settlementId)));
    if (!s) throw notFound('Settlement');
    const [p] = await this.db.select().from(parties).where(eq(parties.id, s.partyId));
    await this.db.transaction(async (tx) => {
      await tx.update(settlements).set({ status: 'sent', sentAt: new Date() }).where(eq(settlements.id, settlementId));
      await this.events.append(tx, workshopId, { type: 'settlement.sent', data: { settlementId, partyId: s.partyId, labour: s.labourPaise, by: userId } });
    });
    const link = this.links.accountUrl(this.links.sign({ kind: 'account', partyId: s.partyId, workshopId }, 90));
    await this.messenger.sendText(workshopId, { id: p!.id, name: p!.name, language: p!.language, whatsapp: p!.whatsapp }, `Settlement ready: ${formatRupees(s.labourPaise)} labour. Please check each line and approve or question it.\n${link}`);
    return settlementView({ ...s, status: 'sent' });
  }

  async decideByKarigar(workshopId: string, partyId: string, settlementId: string, decision: 'approve' | 'question', note?: string) {
    return this.db.transaction(async (tx) => {
      const [s] = await tx.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.id, settlementId), eq(settlements.partyId, partyId))).for('update');
      if (!s) throw notFound('Settlement');
      if (s.status !== 'sent') throw new AppError('NOT_SENT', 'This settlement is not waiting for you');
      const status = decision === 'approve' ? 'approved' : 'questioned';
      const [row] = await tx.update(settlements).set({ status, karigarNote: note ?? null, decidedAt: new Date() }).where(eq(settlements.id, settlementId)).returning();
      await this.events.append(tx, workshopId, { type: `settlement.${status}`, data: { settlementId, partyId, note: note ?? null } });
      return settlementView(row!);
    });
  }

  async forParty(partyId: string) {
    const rows = await this.db.select().from(settlements).where(and(eq(settlements.partyId, partyId), ne(settlements.status, 'draft'))).orderBy(desc(settlements.createdAt));
    return rows.map(settlementView);
  }

  async list(workshopId: string) {
    const rows = await this.db.select().from(settlements).where(eq(settlements.workshopId, workshopId)).orderBy(desc(settlements.createdAt));
    return rows.map(settlementView);
  }
}

const decisionSchema = z.object({ decision: z.enum(['approve', 'question']), note: z.string().max(500).optional() });

@Controller()
export class SettlementsController {
  constructor(
    private readonly settlementsService: SettlementsService,
    private readonly links: LinksService,
  ) {}

  @Get('settlements')
  list(@CurrentUser() user: AuthUser) {
    return this.settlementsService.list(user.workshopId);
  }

  /** The karigar approves or questions his settlement from his own account link. */
  @Public()
  @Post('account/settlements/:id')
  decide(@Query('t') token: string, @Param('id') id: string, @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>) {
    const claims = this.links.verify(token, 'account');
    return this.settlementsService.decideByKarigar(claims.workshopId, claims.partyId, id, body.decision, body.note);
  }
}

@Module({ controllers: [SettlementsController], providers: [SettlementsService], exports: [SettlementsService] })
export class SettlementsModule {}
