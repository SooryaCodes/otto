/**
 * A karigar's settlement for a period: labour earned on pieces returned and confirmed,
 * and wastage against terms. When wastage is the wage, savings under the allowance
 * are shown as his earnings, never as a loss to cut.
 *
 * Gold and silver lots settle side by side but their weights never add: saved and over
 * are kept per metal. Money (labour) is one total.
 *
 * Silver has its own labour rate. When none is agreed, a silver lot is settled with no labour and
 * the settlement says so; it is never paid at the gold rate.
 */
import { type Paise, roundDiv } from './papers.js';
import { type Metal } from './touch.js';
import { type Milligrams } from './weight.js';

export interface SettlementLotInput {
  lotId: string;
  ref: string;
  item: string;
  issuedMg: Milligrams;
  /** Net metal in the returned pieces (gross minus stones). Labour is paid on this. */
  pieceMg: Milligrams;
  scrapMg: Milligrams;
  /**
   * The labour rate agreed when this lot was issued, for its metal (a silver lot carries the silver
   * rate). When absent, the settlement's terms apply.
   */
  labourPaisePerGram?: Paise;
  wastageBp?: number;
  /** Gold unless the lot says silver. */
  metal?: Metal;
  /** Fine metal given and credited back, each weighing at its own touch (or the agreed credit touch). */
  issuedFineMg?: Milligrams;
  returnedFineMg?: Milligrams;
}

export interface SettlementTerms {
  /** Gold labour per gram. */
  labourPaisePerGram: Paise;
  /** Silver labour per gram. Null or absent: none agreed yet, so silver lots carry no labour. */
  silverLabourPaisePerGram?: Paise | null;
  wastageBp: number;
  /** In much of the trade the allowance a karigar saves is his pay. */
  wastageIsWage: boolean;
}

export interface SettlementLine extends SettlementLotInput {
  metal: Metal;
  labour: Paise;
  /** The rate the labour was worked out at, or null when no rate was agreed for this metal. */
  labourRatePaise: Paise | null;
  /** True when no labour rate was agreed for this lot's metal, so its labour is 0 until one is set. */
  labourMissing: boolean;
  lossMg: Milligrams;
  allowedMg: Milligrams;
  /** allowed - loss: positive is saved (his, if wastage is the wage), negative is over the allowance. */
  savedMg: Milligrams;
  /** issued fine - credited fine, when both are known. */
  fineShortMg: Milligrams | null;
}

export interface MetalTotals {
  savedMg: Milligrams;
  overMg: Milligrams;
  /** Fine metal short across the lines that carry fine figures (negative: more came back). */
  fineShortMg: Milligrams;
}

export interface Settlement {
  lines: SettlementLine[];
  labourTotal: Paise;
  /** Gold only. Silver is in byMetal.silver. */
  savedMg: Milligrams;
  overMg: Milligrams;
  byMetal: Partial<Record<Metal, MetalTotals>>;
  wastageIsWage: boolean;
  /** At least one silver lot has no agreed silver labour rate, so it is settled with no labour. */
  silverLabourMissing: boolean;
}

/** The rate a lot is paid at: its own, else the terms for its metal. Null when silver has no rate. */
export function labourRateFor(l: Pick<SettlementLotInput, 'labourPaisePerGram' | 'metal'>, terms: Pick<SettlementTerms, 'labourPaisePerGram' | 'silverLabourPaisePerGram'>): Paise | null {
  if (l.labourPaisePerGram != null) return l.labourPaisePerGram;
  return (l.metal ?? 'gold') === 'silver' ? (terms.silverLabourPaisePerGram ?? null) : terms.labourPaisePerGram;
}

export function settle(lots: readonly SettlementLotInput[], terms: SettlementTerms): Settlement {
  const lines: SettlementLine[] = lots.map((l) => {
    const rate = labourRateFor(l, terms);
    const labour = rate == null ? 0 : roundDiv(l.pieceMg * rate, 1000);
    const lossMg = l.issuedMg - l.pieceMg - l.scrapMg;
    const allowedMg = roundDiv(l.issuedMg * (l.wastageBp ?? terms.wastageBp), 10_000);
    const fineShortMg = l.issuedFineMg != null && l.returnedFineMg != null ? l.issuedFineMg - l.returnedFineMg : null;
    return { ...l, metal: l.metal ?? 'gold', labour, labourRatePaise: rate, labourMissing: rate == null, lossMg, allowedMg, savedMg: allowedMg - lossMg, fineShortMg };
  });
  const byMetal: Partial<Record<Metal, MetalTotals>> = {};
  for (const l of lines) {
    const t = (byMetal[l.metal] ??= { savedMg: 0, overMg: 0, fineShortMg: 0 });
    t.savedMg += Math.max(0, l.savedMg);
    t.overMg += Math.max(0, -l.savedMg);
    t.fineShortMg += l.fineShortMg ?? 0;
  }
  return {
    lines,
    labourTotal: lines.reduce((s, l) => s + l.labour, 0),
    savedMg: byMetal.gold?.savedMg ?? 0,
    overMg: byMetal.gold?.overMg ?? 0,
    byMetal,
    wastageIsWage: terms.wastageIsWage,
    silverLabourMissing: lines.some((l) => l.labourMissing),
  };
}
