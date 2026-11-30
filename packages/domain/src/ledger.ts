/**
 * Balances are always computed from locked weighings, never typed by hand.
 */
import { type Milligrams, type PurityPpt, fineMg } from './weight.js';

export interface LockedWeighing {
  partyId: string;
  lotId: string;
  direction: 'issue' | 'return';
  /** Gross weight of the piece or metal. */
  grossMg: Milligrams;
  /** Scrap weighed back with a return (filings, dust, cut-offs). */
  scrapMg: Milligrams;
  purityPpt: PurityPpt;
}

export interface PartyBalance {
  partyId: string;
  /** Fine gold the party holds that belongs to the giver. */
  heldFineMg: Milligrams;
  issuedFineMg: Milligrams;
  returnedFineMg: Milligrams;
}

export function balancesByParty(weighings: readonly LockedWeighing[]): Map<string, PartyBalance> {
  const out = new Map<string, PartyBalance>();
  for (const w of weighings) {
    const b = out.get(w.partyId) ?? { partyId: w.partyId, heldFineMg: 0, issuedFineMg: 0, returnedFineMg: 0 };
    if (w.direction === 'issue') {
      b.issuedFineMg += fineMg(w.grossMg, w.purityPpt);
    } else {
      b.returnedFineMg += fineMg(w.grossMg + w.scrapMg, w.purityPpt);
    }
    b.heldFineMg = b.issuedFineMg - b.returnedFineMg;
    out.set(w.partyId, b);
  }
  return out;
}

export interface LotLoss {
  issuedMg: Milligrams;
  pieceMg: Milligrams;
  scrapMg: Milligrams;
  /** issued - piece - scrap. Positive means metal lost in making. */
  lossMg: Milligrams;
  /** Loss as basis points of issued (100 bp = 1%). */
  lossBp: number;
}

/** issued = piece + scrap + loss, to the milligram. */
export function lotLoss(weighings: readonly LockedWeighing[]): LotLoss {
  let issuedMg = 0;
  let pieceMg = 0;
  let scrapMg = 0;
  for (const w of weighings) {
    if (w.direction === 'issue') issuedMg += w.grossMg;
    else {
      pieceMg += w.grossMg;
      scrapMg += w.scrapMg;
    }
  }
  const lossMg = issuedMg - pieceMg - scrapMg;
  const lossBp = issuedMg === 0 ? 0 : Math.round((lossMg * 10_000) / issuedMg);
  return { issuedMg, pieceMg, scrapMg, lossMg, lossBp };
}

export type LossVerdict = 'within_terms' | 'near_limit' | 'over_terms' | 'gain';

/**
 * Compares a lot's loss with the agreed wastage (or the party's usual if no term was written).
 * "near_limit" starts at 90% of the allowance so the Watcher can ask before it is crossed.
 */
export function judgeLoss(loss: LotLoss, allowedBp: number): LossVerdict {
  if (loss.lossMg < 0) return 'gain';
  if (loss.lossBp > allowedBp) return 'over_terms';
  if (loss.lossBp * 10 >= allowedBp * 9) return 'near_limit';
  return 'within_terms';
}

/** DGFT norms, shown only as a neutral reference when no wastage term was written. */
export const DGFT_WASTAGE_BP = { handmade: 225, machineMade: 45 } as const;
