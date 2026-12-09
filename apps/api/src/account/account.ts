import { Controller, Get, Inject, Injectable, Module, Query } from '@nestjs/common';
import { balancesByParty, formatWeight } from '@otto/domain';
import { and, desc, eq } from 'drizzle-orm';
import { Public } from '../auth/auth.js';
import { notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, lots, parties, weighings } from '../db/schema.js';
import { LinksService } from '../links/links.js';
import { lockedWeighings, lotTouchBp } from '../lots/ledger-read.js';
import { weighingExtras } from '../touch/touch-views.js';
import { LotsModule, LotsService } from '../lots/lots.js';
import { purityLabel } from '../messaging/texts.js';
import { partyView } from '../parties/parties.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { SettlementsModule, SettlementsService } from '../settlements/settlements.js';
import { moneyWithConfirmations } from '../money/money-read.js';
import { disputeFacts } from '../disputes/dispute-read.js';

/** The karigar's own account, opened from a signed WhatsApp link. He sees everything about himself and nothing else. */
@Injectable()
export class AccountService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly lotsService: LotsService,
    private readonly settlements: SettlementsService,
    private readonly links: LinksService,
  ) {}

  async forParty(workshopId: string, partyId: string) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Account');
    const locked = await lockedWeighings(this.db, workshopId, { partyId });
    const balance = balancesByParty(locked).get(partyId);
    const silver = balancesByParty(locked, 'silver').get(partyId);
    const lotRows = await this.db.select().from(lots).where(eq(lots.karigarId, partyId)).orderBy(desc(lots.createdAt));
    const lotViews = lotRows.map((l) => this.lotsService.view(l, party.name, locked.filter((w) => w.lotId === l.id), l.wastageBp ?? party.wastageBp));
    const rows = await this.db
      .select({ w: weighings, lot: lots })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(and(eq(lots.karigarId, partyId), eq(weighings.workshopId, workshopId)))
      .orderBy(desc(weighings.createdAt))
      .limit(100);
    const confirmUrl = (weighingId: string) => this.links.confirmUrl(this.links.sign({ kind: 'confirm', partyId, weighingId, workshopId }, 7));
    // A disputed weight shows its step; an agreed one says what it stands in for, and waits for his OK.
    const facts = await disputeFacts(this.db, rows.map((r) => r.w.id), confirmUrl);
    const entries = await Promise.all(
      rows
        .filter((r) => r.w.status !== 'blocked')
        .map(async (r) => {
          const cs = await this.db.select().from(confirmations).where(eq(confirmations.weighingId, r.w.id));
          return {
            id: r.w.id,
            lot: { id: r.lot.id, ref: r.lot.ref, item: r.lot.item, purity: purityLabel(r.lot.purityPpt), metal: r.lot.metal, itemType: r.lot.itemType },
            direction: r.w.direction,
            kind: r.w.kind,
            weight: r.w.weightMg == null ? null : formatWeight(r.w.weightMg),
            status: r.w.status,
            photoUrl: await this.files.url(r.w.photoKey),
            confirmations: cs.map((c) => ({ side: c.side, via: c.via, decision: c.decision, at: c.createdAt })),
            createdAt: r.w.createdAt,
            // A weight still waiting for his OK carries its own answer link, so his account is never a dead end.
            confirmUrl: r.w.status === 'pending' ? confirmUrl(r.w.id) : null,
            dispute: facts.onDisputed.get(r.w.id) ?? null,
            correctionOf: facts.onCorrection.get(r.w.id) ?? null,
            ...weighingExtras(r.w, lotTouchBp(r.lot), r.w.slipKey ? await this.files.url(r.w.slipKey) : null),
          };
        }),
    );
    const view = partyView(party, balance, silver);
    // Money he was given, signed or waiting, newest first. He sees every entry about himself.
    // Money still waiting for his OK carries its own answer link, like a weight does.
    const money = (await moneyWithConfirmations(this.db, workshopId, { partyId })).map((e) => ({
      ...e,
      confirmUrl: e.status === 'pending' ? this.links.confirmUrl(this.links.sign({ kind: 'money', partyId, moneyId: e.id, workshopId }, 7)) : null,
    }));
    // `balance` is gold; `silver` is his silver account, null when he has none.
    return { party: view, balance: view.balance, silver: view.silver, lots: lotViews, entries, settlements: await this.settlements.forParty(partyId), money };
  }
}

@Controller('account')
export class AccountController {
  constructor(
    private readonly links: LinksService,
    private readonly account: AccountService,
  ) {}

  @Public()
  @Get()
  get(@Query('t') token: string) {
    const claims = this.links.verify(token, 'account');
    return this.account.forParty(claims.workshopId, claims.partyId);
  }
}

@Module({ imports: [LotsModule, SettlementsModule], controllers: [AccountController], providers: [AccountService], exports: [AccountService] })
export class AccountModule {}
