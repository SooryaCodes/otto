import { Controller, Get, Inject, Injectable, Module } from '@nestjs/common';
import { balancesByParty, formatTouch, formatWeight, judgeLoss, lotLoss, parseWeight } from '@otto/domain';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { agentActions, disputes, lots, parties, weighings } from '../db/schema.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { LotsModule, LotsService } from '../lots/lots.js';
import { partyView } from '../parties/parties.js';
import { SettlementsModule, SettlementsService } from '../settlements/settlements.js';

/** One screen for the owner or jeweller: every karigar, what each holds, what is at risk. */
@Injectable()
export class BoardService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly lotsService: LotsService,
    private readonly settlements: SettlementsService,
  ) {}

  async board(workshopId: string) {
    const karigars = await this.db
      .select()
      .from(parties)
      .where(and(eq(parties.workshopId, workshopId), inArray(parties.type, ['karigar', 'specialist'])))
      .orderBy(parties.name);
    const locked = await lockedWeighings(this.db, workshopId);
    // Gold and silver are separate accounts: the board's gold figure never includes silver.
    const balances = balancesByParty(locked);
    const silver = balancesByParty(locked, 'silver');
    const openLots = await this.lotsService.list(workshopId, { status: 'open' });
    const closedViews = await this.lotsService.list(workshopId, { status: 'closed' });
    const closedLots = new Set(closedViews.map((l) => l.id));
    const needsYou = await this.db.$count(agentActions, and(eq(agentActions.workshopId, workshopId), eq(agentActions.status, 'pending')));
    // Labour earned and not settled yet, less the money each one signed for.
    const owed = await this.settlements.owedByParty(workshopId);

    const rows = karigars.map((k) => {
      const mine = openLots.filter((l) => l.karigar.id === k.id);
      // Judge wastage only on closed lots, where the loss is final.
      const lossAll = lotLoss(locked.filter((w) => w.partyId === k.id && closedLots.has(w.lotId) && (w.metal ?? 'gold') === 'gold'));
      const nextDue = mine.map((l) => l.dueDate).filter((d): d is string => !!d).sort()[0] ?? null;
      const risk = mine.some((l) => l.risk === 'late') ? 'late' : mine.some((l) => l.risk === 'watch') ? 'watch' : 'on_track';
      return {
        party: partyView(k, balances.get(k.id), silver.get(k.id)),
        heldFine: formatWeight(balances.get(k.id)?.heldFineMg ?? 0),
        /** Fine silver held, or null when this person has no silver lots. */
        heldFineSilver: silver.has(k.id) ? formatWeight(silver.get(k.id)!.heldFineMg) : null,
        openLots: mine.length,
        nextDue,
        risk,
        lossVerdict: lossAll.pieceMg === 0 ? null : judgeLoss(lossAll, agreedBp(closedViews.filter((l) => l.karigar.id === k.id && l.metal === 'gold'), k.wastageBp)),
        owedPaise: owed.get(k.id) ?? 0,
      };
    });
    // A problem raised on a weighing waits on the owner: each open one is its own line in Needs you.
    const openDisputes = await this.db
      .select({ id: disputes.id, kind: disputes.kind, weightMg: weighings.weightMg, touchBp: weighings.touchBp, lotId: lots.id, ref: lots.ref, item: lots.item, partyId: parties.id, name: parties.name })
      .from(disputes)
      .innerJoin(weighings, eq(weighings.id, disputes.weighingId))
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(eq(disputes.workshopId, workshopId), ne(disputes.stage, 'closed')))
      .orderBy(asc(disputes.createdAt));
    const heldMg = [...balances.values()].reduce((sum, b) => sum + b.heldFineMg, 0);
    const silverMg = [...silver.values()].reduce((sum, b) => sum + b.heldFineMg, 0);
    return {
      totals: {
        heldFine: formatWeight(heldMg),
        /** Fine silver out, kept apart from gold. Null when the workshop has no silver lots. */
        heldFineSilver: silver.size ? formatWeight(silverMg) : null,
        openLots: openLots.length,
        atRisk: openLots.filter((l) => l.risk !== 'on_track').length,
        owedPaise: rows.reduce((sum, r) => sum + r.owedPaise, 0),
        needsYou,
      },
      karigars: rows,
      lots: openLots,
      alerts: [
        ...openDisputes.map((d) => ({
          kind: 'dispute',
          disputeId: d.id,
          lotId: d.lotId,
          partyId: d.partyId,
          text:
            d.kind === 'touch' && d.touchBp != null
              ? `${d.name} and the workshop differ on touch ${formatTouch(d.touchBp)}: ${d.ref} ${d.item}`
              : `${d.name} and the workshop differ on ${d.weightMg == null ? 'a weight' : `${formatWeight(d.weightMg)} g`}: ${d.ref} ${d.item}`,
        })),
        ...openLots
          .filter((l) => l.risk === 'late')
          .map((l) =>
            l.away
              ? { kind: 'away', lotId: l.id, text: `${l.ref} ${l.item} will run ${l.away.lateByDays} days past its due date: ${l.karigar.name} is away ${l.away.from} to ${l.away.to}` }
              : { kind: 'late', lotId: l.id, text: `${l.ref} ${l.item} for ${l.karigar.name} is past its due date` },
          ),
      ],
    };
  }
}

@Controller('board')
export class BoardController {
  constructor(private readonly boardService: BoardService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.boardService.board(user.workshopId);
  }
}

@Module({ imports: [LotsModule, SettlementsModule], controllers: [BoardController], providers: [BoardService] })
export class BoardModule {}


/** The allowance over several lots, each judged on the terms agreed when it was issued: weighted by gold issued. */
function agreedBp(closed: { issued: string; agreedWastageBp: number | null }[], fallbackBp: number): number {
  let issuedMg = 0;
  let allowedTimesMg = 0;
  for (const l of closed) {
    const mg = parseWeight(l.issued);
    issuedMg += mg;
    allowedTimesMg += mg * (l.agreedWastageBp ?? fallbackBp);
  }
  return issuedMg === 0 ? fallbackBp : Math.round(allowedTimesMg / issuedMg);
}
