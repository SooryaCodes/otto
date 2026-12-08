/**
 * Balances are always computed from locked weighings, never typed by hand.
 *
 * Fine metal is worked out per weighing from that weighing's own touch (see touch.ts for the one
 * rounding rule). Gold and silver are separate accounts and never add into each other.
 */
import { type Metal, type TouchBp, fineFromTouch, pptToTouch } from './touch.js';
import { type Milligrams, type PurityPpt } from './weight.js';

export interface LockedWeighing {
  partyId: string;
  lotId: string;
  direction: 'issue' | 'return';
  /** Gross weight on the scale: the metal issued, or the piece returned (with any stones in it). */
  grossMg: Milligrams;
  /** Scrap weighed back with a return (filings, dust, cut-offs). */
  scrapMg: Milligrams;
  /** The lot's purity, used when the weighing has no touch of its own. */
  purityPpt: PurityPpt;
  /** Touch tested on this weighing, in basis points. Absent: the lot's purity. */
  touchBp?: TouchBp | null;
  /** Stones, kundan or enamel inside a returned piece. Net gold = gross - stones. */
  stoneMg?: Milligrams | null;
  /** Gold unless the lot says silver. */
  metal?: Metal;
  /** The lot is closed: its loss is final, so none of its metal is held by anyone any more. */
  lotClosed?: boolean;
}

/** The touch this weighing counts at. */
export function touchOf(w: Pick<LockedWeighing, 'touchBp' | 'purityPpt'>): TouchBp {
  return w.touchBp ?? pptToTouch(w.purityPpt);
}

/** Metal in the weighing that belongs to the account: issued metal, or net piece plus scrap. */
export function metalMg(w: LockedWeighing): Milligrams {
  if (w.direction === 'issue') return w.grossMg;
  return w.grossMg - (w.stoneMg ?? 0) + w.scrapMg;
}

/** Fine metal in one weighing, rounded once (touch.ts). */
export function fineOf(w: LockedWeighing): Milligrams {
  return fineFromTouch(metalMg(w), touchOf(w));
}

export function metalOf(w: Pick<LockedWeighing, 'metal'>): Metal {
  return w.metal ?? 'gold';
}

export interface PartyBalance {
  partyId: string;
  /** Fine metal the party holds that belongs to the giver: open lots only. */
  heldFineMg: Milligrams;
  issuedFineMg: Milligrams;
  returnedFineMg: Milligrams;
  /**
   * Fine metal lost in making on closed lots (issued less returned, fixed when the lot closed). It is
   * judged against the agreed wastage and settled; nobody holds it. held = issued - returned - lost.
   */
  lostFineMg: Milligrams;
}

/**
 * Fine metal held per party, for one metal (gold unless asked). Silver weighings never reach a gold
 * balance and gold never reaches a silver one. A closed lot's loss is final: it is counted as lost,
 * not as metal the karigar still holds, as in the record of gold held and entrusted.
 */
export function balancesByParty(weighings: readonly LockedWeighing[], metal: Metal = 'gold'): Map<string, PartyBalance> {
  const out = new Map<string, PartyBalance>();
  for (const w of weighings) {
    if (metalOf(w) !== metal) continue;
    const b = out.get(w.partyId) ?? { partyId: w.partyId, heldFineMg: 0, issuedFineMg: 0, returnedFineMg: 0, lostFineMg: 0 };
    const fine = fineOf(w);
    if (w.direction === 'issue') b.issuedFineMg += fine;
    else b.returnedFineMg += fine;
    if (w.lotClosed) b.lostFineMg += w.direction === 'issue' ? fine : -fine;
    b.heldFineMg = b.issuedFineMg - b.returnedFineMg - b.lostFineMg;
    out.set(w.partyId, b);
  }
  return out;
}

/** The metals that appear in these weighings, gold first. */
export function metalsIn(weighings: readonly LockedWeighing[]): Metal[] {
  const seen = new Set(weighings.map(metalOf));
  return (['gold', 'silver'] as const).filter((m) => seen.has(m));
}

export interface LotLoss {
  issuedMg: Milligrams;
  /** Net metal in the returned pieces (gross minus stones). */
  pieceMg: Milligrams;
  scrapMg: Milligrams;
  /** issued - piece - scrap. Positive means metal lost in making. */
  lossMg: Milligrams;
  /** Loss as basis points of issued (100 bp = 1%). */
  lossBp: number;
  /** Gross weight of the returned pieces, stones included. */
  grossMg: Milligrams;
  /** Stones in the returned pieces. */
  stoneMg: Milligrams;
  /** Fine metal issued and returned, each weighing at its own touch. */
  issuedFineMg: Milligrams;
  returnedFineMg: Milligrams;
  /** issued fine - returned fine. Covers both weight lost and touch lost. */
  lossFineMg: Milligrams;
}

/** issued = net piece + scrap + loss, to the milligram. One lot is one metal. */
export function lotLoss(weighings: readonly LockedWeighing[]): LotLoss {
  let issuedMg = 0;
  let grossMg = 0;
  let stoneMg = 0;
  let scrapMg = 0;
  let issuedFineMg = 0;
  let returnedFineMg = 0;
  for (const w of weighings) {
    if (w.direction === 'issue') {
      issuedMg += w.grossMg;
      issuedFineMg += fineOf(w);
    } else {
      grossMg += w.grossMg;
      stoneMg += w.stoneMg ?? 0;
      scrapMg += w.scrapMg;
      returnedFineMg += fineOf(w);
    }
  }
  const pieceMg = grossMg - stoneMg;
  const lossMg = issuedMg - pieceMg - scrapMg;
  const lossBp = issuedMg === 0 ? 0 : Math.round((lossMg * 10_000) / issuedMg);
  return { issuedMg, pieceMg, scrapMg, lossMg, lossBp, grossMg, stoneMg, issuedFineMg, returnedFineMg, lossFineMg: issuedFineMg - returnedFineMg };
}

export type LossVerdict = 'within_terms' | 'near_limit' | 'over_terms' | 'gain';

/**
 * Compares a lot's loss with the agreed wastage (or the party's usual if no term was written).
 * "near_limit" starts at 90% of the allowance so the Watcher can ask before it is crossed.
 */
export function judgeLoss(loss: Pick<LotLoss, 'lossMg' | 'lossBp'>, allowedBp: number): LossVerdict {
  if (loss.lossMg < 0) return 'gain';
  if (loss.lossBp > allowedBp) return 'over_terms';
  if (loss.lossBp * 10 >= allowedBp * 9) return 'near_limit';
  return 'within_terms';
}

/** DGFT norms, shown only as a neutral reference when no wastage term was written. */
export const DGFT_WASTAGE_BP = { handmade: 225, machineMade: 45 } as const;
