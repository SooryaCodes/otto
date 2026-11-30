/**
 * Money is integer paise. Rates are basis points (100 bp = 1%).
 * Rates are settings, not constants in the code: confirm them with a CA.
 */
import { type Milligrams, assertInteger } from './weight.js';

export type Paise = number;

export interface TaxSplit {
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
}

/** Half away from zero, to the paisa. */
export function roundDiv(numerator: number, denominator: number): number {
  const sign = numerator < 0 ? -1 : 1;
  return sign * Math.floor((Math.abs(numerator) + denominator / 2) / denominator);
}

export function gst(taxable: Paise, rateBp: number, interState: boolean): TaxSplit {
  assertInteger(taxable, 'taxable');
  if (interState) return { cgst: 0, sgst: 0, igst: roundDiv(taxable * rateBp, 10_000) };
  const half = roundDiv(taxable * rateBp, 20_000);
  return { cgst: half, sgst: half, igst: 0 };
}

export interface LabourBillInput {
  /** Net weight the labour is charged on. */
  netMg: Milligrams;
  /** Labour rate per gram, in paise (350 rupees = 35000). */
  ratePaisePerGram: Paise;
  /** GST on job-work labour (SAC 9988). 500 bp by default; confirm with a CA. */
  gstBp?: number;
  /** TDS the payer deducts on labour (1% or 2%). */
  tdsBp?: number;
  interState?: boolean;
}

export interface LabourBill {
  labour: Paise;
  tax: TaxSplit;
  invoiceTotal: Paise;
  tds: Paise;
  /** What the payer actually transfers after TDS. */
  expectedPayment: Paise;
}

export function labourBill(input: LabourBillInput): LabourBill {
  assertInteger(input.netMg, 'netMg');
  assertInteger(input.ratePaisePerGram, 'ratePaisePerGram');
  const labour = roundDiv(input.netMg * input.ratePaisePerGram, 1000);
  const tax = gst(labour, input.gstBp ?? 500, input.interState ?? false);
  const invoiceTotal = labour + tax.cgst + tax.sgst + tax.igst;
  const tds = roundDiv(labour * (input.tdsBp ?? 100), 10_000);
  return { labour, tax, invoiceTotal, tds, expectedPayment: invoiceTotal - tds };
}

export interface SaleBillInput {
  netMg: Milligrams;
  /** Gold rate per gram for this purity, in paise. */
  goldRatePaisePerGram: Paise;
  labourPaisePerGram: Paise;
  /** GST on jewellery (HSN 7113). 300 bp by default; confirm with a CA. */
  gstBp?: number;
  interState?: boolean;
}

export interface SaleBill {
  goldValue: Paise;
  labour: Paise;
  taxable: Paise;
  tax: TaxSplit;
  invoiceTotal: Paise;
}

export function saleBill(input: SaleBillInput): SaleBill {
  const goldValue = roundDiv(input.netMg * input.goldRatePaisePerGram, 1000);
  const labour = roundDiv(input.netMg * input.labourPaisePerGram, 1000);
  const taxable = goldValue + labour;
  const tax = gst(taxable, input.gstBp ?? 300, input.interState ?? false);
  return { goldValue, labour, taxable, tax, invoiceTotal: taxable + tax.cgst + tax.sgst + tax.igst };
}

/** "₹23,447.20" in Indian grouping. */
export function formatRupees(paise: Paise): string {
  assertInteger(paise, 'paise');
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const p = String(abs % 100).padStart(2, '0');
  const digits = String(rupees);
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
  return `${sign}₹${grouped}.${p}`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n]!;
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rest ? belowHundred(rest) : ''].filter(Boolean).join(' ');
}

/** Indian system: crore, lakh, thousand. 1841910 paise -> "Rupees Eighteen Thousand Four Hundred Nineteen and Ten Paise Only". */
export function rupeesInWords(paise: Paise): string {
  assertInteger(paise, 'paise');
  if (paise < 0) throw new RangeError('Amount in words needs a positive amount');
  let rupees = Math.floor(paise / 100);
  const p = paise % 100;
  const parts: string[] = [];
  const crore = Math.floor(rupees / 10_000_000);
  rupees %= 10_000_000;
  const lakh = Math.floor(rupees / 100_000);
  rupees %= 100_000;
  const thousand = Math.floor(rupees / 1000);
  rupees %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (rupees) parts.push(belowThousand(rupees));
  const words = parts.length ? parts.join(' ') : 'Zero';
  return `Rupees ${words}${p ? ` and ${belowHundred(p)} Paise` : ''} Only`;
}

/** Indian financial year for a date: 2026-11-30 -> "2026-27". */
export function financialYear(isoDate: string): string {
  const [y, m] = isoDate.split('-').map(Number) as [number, number];
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
