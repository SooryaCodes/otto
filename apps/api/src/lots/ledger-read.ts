import { type LockedWeighing, type LotLoss, formatWeight, lotLoss } from '@otto/domain';
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '../db/db.module.js';
import { lots, weighings } from '../db/schema.js';

/**
 * Turns locked weighings into the domain's shape. A return is weighed as two rows
 * (kind "piece" and kind "scrap"); the domain wants gross and scrap on one record.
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
      partyId: lots.karigarId,
      purityPpt: lots.purityPpt,
    })
    .from(weighings)
    .innerJoin(lots, eq(lots.id, weighings.lotId))
    .where(and(...conds));
  const out: LockedWeighing[] = [];
  for (const r of rows) {
    if (r.weightMg == null) continue;
    if (r.direction === 'issue') out.push({ partyId: r.partyId, lotId: r.lotId, direction: 'issue', grossMg: r.weightMg, scrapMg: 0, purityPpt: r.purityPpt });
    else if (r.direction === 'return') {
      const piece = r.kind === 'scrap' ? 0 : r.weightMg;
      const scrap = r.kind === 'scrap' ? r.weightMg : 0;
      out.push({ partyId: r.partyId, lotId: r.lotId, direction: 'return', grossMg: piece, scrapMg: scrap, purityPpt: r.purityPpt });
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
  };
}

export { lotLoss };
