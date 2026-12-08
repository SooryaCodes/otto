import { type LockedWeighing, type LotLoss, creditTouch, formatWeight, lotLoss, pptToTouch } from '@otto/domain';
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '../db/db.module.js';
import { lots, weighings } from '../db/schema.js';

/** The lot's own touch: the one agreed at issue, or its purity when none was written. */
export function lotTouchBp(lot: { touchBp: number | null; purityPpt: number }): number {
  return lot.touchBp ?? pptToTouch(lot.purityPpt);
}

/**
 * Turns locked weighings into the domain's shape. A return is weighed as two rows
 * (kind "piece" and kind "scrap"); the domain wants gross and scrap on one record.
 *
 * Each record carries the touch it counts at: the weighing's own test, else the lot's touch.
 * A returned piece on a lot settled touch-based counts at the agreed credit touch instead.
 */
export async function lockedWeighings(db: DbOrTx, workshopId: string, filter: { lotIds?: string[]; partyId?: string } = {}): Promise<LockedWeighing[]> {
  const conds = [eq(weighings.workshopId, workshopId), eq(weighings.status, 'locked')];
  if (filter.lotIds) conds.push(inArray(weighings.lotId, filter.lotIds.length ? filter.lotIds : ['']));
  if (filter.partyId) conds.push(eq(lots.karigarId, filter.partyId));
  const rows = await db
    .select({
      lotId: weighings.lotId,
      direction: weighings.direction,
      kind: weighings.kind,
      weightMg: weighings.weightMg,
      touchBp: weighings.touchBp,
      stoneMg: weighings.stoneMg,
      partyId: lots.karigarId,
      purityPpt: lots.purityPpt,
      lotTouchBp: lots.touchBp,
      creditTouchBp: lots.creditTouchBp,
      metal: lots.metal,
      lotStatus: lots.status,
    })
    .from(weighings)
    .innerJoin(lots, eq(lots.id, weighings.lotId))
    .where(and(...conds));
  const out: LockedWeighing[] = [];
  for (const r of rows) {
    if (r.weightMg == null) continue;
    const lotTouch = lotTouchBp({ touchBp: r.lotTouchBp, purityPpt: r.purityPpt });
    // A closed lot's loss is final: balances count it as lost, not as metal still held.
    const base = { partyId: r.partyId, lotId: r.lotId, purityPpt: r.purityPpt, metal: r.metal, lotClosed: r.lotStatus === 'closed' };
    if (r.direction === 'issue') out.push({ ...base, direction: 'issue', grossMg: r.weightMg, scrapMg: 0, touchBp: r.touchBp ?? lotTouch });
    else if (r.direction === 'return') {
      const scrap = r.kind === 'scrap';
      out.push({
        ...base,
        direction: 'return',
        grossMg: scrap ? 0 : r.weightMg,
        scrapMg: scrap ? r.weightMg : 0,
        stoneMg: scrap ? 0 : (r.stoneMg ?? 0),
        touchBp: scrap ? (r.touchBp ?? lotTouch) : creditTouch(r.touchBp, lotTouch, r.creditTouchBp),
      });
    }
  }
  return out;
}

export function lossView(loss: LotLoss) {
  return {
    issued: formatWeight(loss.issuedMg),
    piece: formatWeight(loss.pieceMg),
    scrap: formatWeight(loss.scrapMg),
    loss: formatWeight(loss.lossMg),
    lossBp: loss.lossBp,
    gross: formatWeight(loss.grossMg),
    stones: formatWeight(loss.stoneMg),
    issuedFine: formatWeight(loss.issuedFineMg),
    returnedFine: formatWeight(loss.returnedFineMg),
    lossFine: formatWeight(loss.lossFineMg),
  };
}

export { lotLoss };
