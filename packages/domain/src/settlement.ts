/**
 * A karigar's settlement for a period: labour earned on pieces returned and confirmed,
 * and wastage against terms. When wastage is the wage, savings under the allowance
 * are shown as his earnings, never as a loss to cut.
 *
 * Gold and silver lots settle side by side but their weights never add: saved and over
 * are kept per metal. Money (labour) is one total.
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
  /** Terms agreed when this lot was issued; when absent, the settlement's terms apply. */
  labourPaisePerGram?: Paise;
  wastageBp?: number;
  /** Gold unless the lot says silver. */
  metal?: Metal;
  /** Fine metal given and credited back, each weighing at its own touch (or the agreed credit touch). */
  issuedFineMg?: Milligrams;
  returnedFineMg?: Milligrams;
}

export interface SettlementTerms {
  labourPaisePerGram: Paise;
  wastageBp: number;
  /** In much of the trade the allowance a karigar saves is his pay. */
  wastageIsWage: boolean;
}

export interface SettlementLine extends SettlementLotInput {
  metal: Metal;
  labour: Paise;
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
}

export function settle(lots: readonly SettlementLotInput[], terms: SettlementTerms): Settlement {
  const lines: SettlementLine[] = lots.map((l) => {
    const labour = roundDiv(l.pieceMg * (l.labourPaisePerGram ?? terms.labourPaisePerGram), 1000);
    const lossMg = l.issuedMg - l.pieceMg - l.scrapMg;
    const allowedMg = roundDiv(l.issuedMg * (l.wastageBp ?? terms.wastageBp), 10_000);
    const fineShortMg = l.issuedFineMg != null && l.returnedFineMg != null ? l.issuedFineMg - l.returnedFineMg : null;
    return { ...l, metal: l.metal ?? 'gold', labour, lossMg, allowedMg, savedMg: allowedMg - lossMg, fineShortMg };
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
  };
}
