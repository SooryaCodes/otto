import { Controller, Get, Inject, Injectable, Module } from '@nestjs/common';
import { balancesByParty, formatWeight, judgeLoss, lotLoss } from '@otto/domain';
import { and, eq, inArray } from 'drizzle-orm';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { agentActions, parties } from '../db/schema.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { LotsModule, LotsService } from '../lots/lots.js';
import { partyView } from '../parties/parties.js';

/** One screen for the owner or jeweller: every karigar, what each holds, what is at risk. */
@Injectable()
export class BoardService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly lotsService: LotsService,
  ) {}

  async board(workshopId: string) {
    const karigars = await this.db
      .select()
      .from(parties)
      .where(and(eq(parties.workshopId, workshopId), inArray(parties.type, ['karigar', 'specialist'])))
      .orderBy(parties.name);
    const locked = await lockedWeighings(this.db, workshopId);
    const balances = balancesByParty(locked);
    const openLots = await this.lotsService.list(workshopId, { status: 'open' });
    const needsYou = await this.db.$count(agentActions, and(eq(agentActions.workshopId, workshopId), eq(agentActions.status, 'pending')));

    const rows = karigars.map((k) => {
      const mine = openLots.filter((l) => l.karigar.id === k.id);
      // Judge wastage only on lots where a piece has come back.
      const returnedLots = new Set(locked.filter((w) => w.partyId === k.id && w.direction === 'return' && w.grossMg > 0).map((w) => w.lotId));
      const lossAll = lotLoss(locked.filter((w) => w.partyId === k.id && returnedLots.has(w.lotId)));
      const nextDue = mine.map((l) => l.dueDate).filter((d): d is string => !!d).sort()[0] ?? null;
      const risk = mine.some((l) => l.risk === 'late') ? 'late' : mine.some((l) => l.risk === 'watch') ? 'watch' : 'on_track';
      return {
        party: partyView(k, balances.get(k.id)),
        heldFine: formatWeight(balances.get(k.id)?.heldFineMg ?? 0),
        openLots: mine.length,
        nextDue,
        risk,
        lossVerdict: lossAll.pieceMg === 0 ? null : judgeLoss(lossAll, k.wastageBp),
        owedPaise: 0,
      };
    });
    const heldMg = [...balances.values()].reduce((sum, b) => sum + b.heldFineMg, 0);
    return {
      totals: {
        heldFine: formatWeight(heldMg),
        openLots: openLots.length,
        atRisk: openLots.filter((l) => l.risk !== 'on_track').length,
        owedPaise: 0,
        needsYou,
      },
      karigars: rows,
      lots: openLots,
      alerts: openLots.filter((l) => l.risk === 'late').map((l) => ({ kind: 'late', lotId: l.id, text: `${l.ref} ${l.item} for ${l.karigar.name} is past its due date` })),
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

@Module({ imports: [LotsModule], controllers: [BoardController], providers: [BoardService] })
export class BoardModule {}

