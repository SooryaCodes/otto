/**
 * A karigar's settlement for a period: labour earned on pieces returned and confirmed,
 * and wastage against terms. When wastage is the wage, savings under the allowance
 * are shown as his earnings, never as a loss to cut.
 */
import { type Paise, roundDiv } from './papers.js';
import { type Milligrams } from './weight.js';

export interface SettlementLotInput {
  lotId: string;
  ref: string;
  item: string;
  issuedMg: Milligrams;
  pieceMg: Milligrams;
  scrapMg: Milligrams;
  /** Terms agreed when this lot was issued; when absent, the settlement's terms apply. */
  labourPaisePerGram?: Paise;
  wastageBp?: number;
}

export interface SettlementTerms {
  labourPaisePerGram: Paise;
  wastageBp: number;
  /** In much of the trade the allowance a karigar saves is his pay. */
  wastageIsWage: boolean;
}

export interface SettlementLine extends SettlementLotInput {
  labour: Paise;
  lossMg: Milligrams;
  allowedMg: Milligrams;
  /** allowed - loss: positive is saved (his, if wastage is the wage), negative is over the allowance. */
  savedMg: Milligrams;
}

export interface Settlement {
  lines: SettlementLine[];
  labourTotal: Paise;
  savedMg: Milligrams;
  overMg: Milligrams;
  wastageIsWage: boolean;
}

export function settle(lots: readonly SettlementLotInput[], terms: SettlementTerms): Settlement {
  const lines = lots.map((l) => {
    const labour = roundDiv(l.pieceMg * (l.labourPaisePerGram ?? terms.labourPaisePerGram), 1000);
    const lossMg = l.issuedMg - l.pieceMg - l.scrapMg;
    const allowedMg = roundDiv(l.issuedMg * (l.wastageBp ?? terms.wastageBp), 10_000);
    return { ...l, labour, lossMg, allowedMg, savedMg: allowedMg - lossMg };
  });
  return {
    lines,
    labourTotal: lines.reduce((s, l) => s + l.labour, 0),
    savedMg: lines.reduce((s, l) => s + Math.max(0, l.savedMg), 0),
    overMg: lines.reduce((s, l) => s + Math.max(0, -l.savedMg), 0),
    wastageIsWage: terms.wastageIsWage,
  };
}
