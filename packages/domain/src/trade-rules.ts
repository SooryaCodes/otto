/**
 * Value of metal at the owner's own rate, the Kerala e-way bill check, Part A of the e-way bill,
 * and the record of gold held, entrusted and in hand that Kerala's Trade Circular 1/2025 asks for.
 * Pure functions. Weights are integer milligrams, money integer paise, rates paise per gram.
 *
 * Sources (read 30 Nov 2026; confirm with a CA before relying on them):
 * - Kerala SGST Trade Circular No. 1/2025, 28 Jan 2025:
 *   https://keralataxes.gov.in/wp-content/uploads/2023/08/Trade_Circular_1_2025_gold_E_waybill.pdf
 *   e-way bill for intra-state movement of precious metals and jewellery "if the value of the
 *   consignment is ₹10 lakhs and above" (para I), value "inclusive of tax, if the movement is in
 *   relation to a taxable supply" (iii), only Part A of EWB-01 (iv), also for job work and hall
 *   marking with a delivery challan (viii), and "the person in possession of the goods must
 *   maintain records showing the quantities held, quantities entrusted for job work/hallmarking
 *   etc., and the balance in hand" (ix).
 * - Form GST EWB-01, Notification 12/2018-Central Tax:
 *   https://gstcouncil.gov.in/sites/default/files/2024-05/notification-12-2018-central_tax-english.pdf
 *   Part A fields A.1 to A.9; "URP" when a party is not registered; PIN codes for places.
 */
import { type Paise, type TaxSplit, gst, roundDiv } from './papers.js';
import { type Milligrams, type PurityPpt, assertInteger, fineMg } from './weight.js';

export type RateMetal = 'gold' | 'silver';

/** The owner's own rate for the day: paise per gram of metal at the purity it is quoted for (22K gold is 916). */
export interface MetalRate {
  paisePerGram: Paise;
  purityPpt: PurityPpt;
  /** The day the owner set it. */
  date?: string | null;
}

export type MetalRates = Partial<Record<RateMetal, MetalRate | null>>;

function roundDivBig(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  const q = (abs * 2n + denominator) / (denominator * 2n);
  return negative ? -q : q;
}

/**
 * weight x rate, scaled from the rate's purity to the piece's purity. 10.000 g of 18K at a 22K
 * rate of ₹11,250 is 10 x 11,250 x 750 / 916. BigInt inside, so large lots never lose a paisa.
 */
export function metalValuePaise(weightMg: Milligrams, purityPpt: PurityPpt, rate: MetalRate): Paise {
  assertInteger(purityPpt, 'purityPpt');
  return metalValueAtTouchPaise(weightMg, purityPpt * 10, rate);
}

/** The same at a touch in basis points (9170 for 91.70), for weighings tested to two decimals. */
export function metalValueAtTouchPaise(weightMg: Milligrams, touchBp: number, rate: MetalRate): Paise {
  assertInteger(weightMg, 'weightMg');
  assertInteger(touchBp, 'touchBp');
  assertInteger(rate.paisePerGram, 'rate.paisePerGram');
  assertInteger(rate.purityPpt, 'rate.purityPpt');
  if (rate.paisePerGram < 0) throw new RangeError('A rate cannot be negative');
  if (rate.purityPpt <= 0 || rate.purityPpt > 1000) throw new RangeError(`Rate purity must be 1 to 1000 ppt, got ${rate.purityPpt}`);
  if (touchBp < 0 || touchBp > 10_000) throw new RangeError(`Touch must be 0 to 10000 bp, got ${touchBp}`);
  const value = roundDivBig(BigInt(weightMg) * BigInt(rate.paisePerGram) * BigInt(touchBp), BigInt(rate.purityPpt) * 10_000n);
  return Number(value);
}

/** HSN for what moves: metal given out (7108 gold, 7106 silver) or finished pieces (7113). */
export function hsnFor(metal: RateMetal, kind: 'metal' | 'piece' | 'scrap'): string {
  if (kind === 'piece') return '7113';
  return metal === 'silver' ? '7106' : '7108';
}

/** How purity reads on papers: "22K 916" for gold, "Silver 925" for silver. */
export function purityMark(metal: RateMetal, purityPpt: PurityPpt): string {
  if (metal === 'silver') return `Silver ${purityPpt}`;
  const karat: Record<number, string> = { 999: '24K', 958: '23K', 916: '22K', 833: '20K', 750: '18K', 585: '14K' };
  return karat[purityPpt] ? `${karat[purityPpt]} ${purityPpt}` : `Gold ${purityPpt}`;
}

// Kerala e-way bill

export const KERALA_STATE_CODE = '32';
/** ₹10,00,000 in paise. Trade Circular 1/2025: "₹10 lakhs and above". */
export const KERALA_EWAY_THRESHOLD_PAISE = 100_000_000;
/** Otto starts saying "close to the limit" at 90%, so the owner can split or prepare in time. */
export const EWAY_NEAR_BP = 9_000;
/** GST on gold, silver and jewellery (HSN 7106, 7108, 7113): 3%. A setting; confirm with a CA. */
export const BULLION_GST_BP = 300;

export type TripPurpose = 'issue' | 'hallmarking' | 'delivery';

export interface TripItem {
  metal: RateMetal;
  /** Metal only: a stone-set piece counts at its net weight. */
  weightMg: Milligrams;
  purityPpt: PurityPpt;
  /** The weighing's own touch in basis points, when it was tested. Otherwise the purity counts. */
  touchBp?: number | null;
}

export interface EwayInput {
  items: readonly TripItem[];
  rates: MetalRates;
  /** The workshop's GST state code. The rule is Kerala's, so it applies only to "32". */
  stateCode: string | null;
  /** Labour that travels on the same document (a sale bill or a job-work return). */
  labourPaise?: Paise;
  gstBp?: number;
}

export type EwayLevel = 'below' | 'near' | 'required' | 'no_rate' | 'not_kerala';

export interface EwayCheck {
  level: EwayLevel;
  /** True when Otto should stop and ask before saving. */
  warn: boolean;
  goodsPaise: Paise;
  labourPaise: Paise;
  taxPaise: Paise;
  totalPaise: Paise;
  thresholdPaise: Paise;
  weightMg: Milligrams;
  missingRates: RateMetal[];
}

/**
 * Value of a trip at the owner's rate, with 3% GST counted in. The circular counts tax in for a
 * taxable supply; for job work and hallmarking trips Otto counts it in too, to be on the safe
 * side (a CA can say otherwise). Equal to ₹10 lakh already needs the e-way bill.
 */
export function ewayCheck(input: EwayInput): EwayCheck {
  const labourPaise = input.labourPaise ?? 0;
  assertInteger(labourPaise, 'labourPaise');
  const missing = new Set<RateMetal>();
  let goodsPaise = 0;
  let weightMg = 0;
  for (const item of input.items) {
    assertInteger(item.weightMg, 'weightMg');
    if (item.weightMg < 0) throw new RangeError('A trip weight cannot be negative');
    weightMg += item.weightMg;
    const rate = input.rates[item.metal];
    if (!rate) {
      missing.add(item.metal);
      continue;
    }
    goodsPaise += metalValueAtTouchPaise(item.weightMg, item.touchBp ?? item.purityPpt * 10, rate);
  }
  const tax = gst(goodsPaise + labourPaise, input.gstBp ?? BULLION_GST_BP, false);
  const taxPaise = tax.cgst + tax.sgst + tax.igst;
  const totalPaise = goodsPaise + labourPaise + taxPaise;
  const base = { goodsPaise, labourPaise, taxPaise, totalPaise, thresholdPaise: KERALA_EWAY_THRESHOLD_PAISE, weightMg, missingRates: [...missing] };
  if (input.stateCode != null && input.stateCode !== KERALA_STATE_CODE) return { ...base, level: 'not_kerala', warn: false };
  if (missing.size > 0) return { ...base, level: 'no_rate', warn: weightMg > 0 };
  if (totalPaise >= KERALA_EWAY_THRESHOLD_PAISE) return { ...base, level: 'required', warn: true };
  if (totalPaise * 10_000 >= KERALA_EWAY_THRESHOLD_PAISE * EWAY_NEAR_BP) return { ...base, level: 'near', warn: false };
  return { ...base, level: 'below', warn: false };
}

/** Most weight of one metal and purity that stays under the limit at the rate, tax included. Null without a rate. */
export function ewayHeadroomMg(purityPpt: PurityPpt, rate: MetalRate | null | undefined, gstBp = BULLION_GST_BP): Milligrams | null {
  if (!rate || rate.paisePerGram <= 0) return null;
  // value(mg) x (1 + gst) < threshold. Search the integer boundary so rounding matches ewayCheck exactly.
  let lo = 0;
  let hi = 1;
  const total = (mg: number) => {
    const goods = metalValuePaise(mg, purityPpt, rate);
    const t = gst(goods, gstBp, false);
    return goods + t.cgst + t.sgst + t.igst;
  };
  while (total(hi) < KERALA_EWAY_THRESHOLD_PAISE) {
    lo = hi;
    hi *= 2;
    if (hi > 1_000_000_000_000) return null;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (total(mid) < KERALA_EWAY_THRESHOLD_PAISE) lo = mid;
    else hi = mid;
  }
  return lo;
}

export interface PartAInput {
  supplierGstin: string | null;
  dispatchPin: string | null;
  recipientGstin: string | null;
  deliveryPin: string | null;
  documentNumber: string;
  documentDate: string;
  valuePaise: Paise;
  hsn: string;
  purpose: TripPurpose;
  /** A delivery that is a sale (the maker hallmarks and bills the piece), not a job-work return. */
  isSale?: boolean;
}

export interface PartAField {
  code: string;
  label: string;
  value: string;
  /** Left blank for the owner to fill on the portal. */
  toFill: boolean;
}

export interface PartA {
  fields: PartAField[];
  reason: { code: string; text: string };
  partBRequired: false;
  notes: string[];
}

/** "₹10,00,000.00" without the symbol: "1000000.00". */
export function rupeesPlain(paise: Paise): string {
  assertInteger(paise, 'paise');
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Reason codes are the ones printed in Form EWB-01: 1 Supply, 3 Job Work, 0 Others. Hallmarking is
 * named apart from job work in the circular (para viii), so Otto files it under Others. The portal's
 * sub-types (such as job work returns) are not in the form text; choose them on the portal.
 */
export function partAReason(purpose: TripPurpose, isSale = false): { code: string; text: string } {
  if (purpose === 'issue') return { code: '3', text: 'Job Work' };
  if (purpose === 'hallmarking') return { code: '0', text: 'Others: hallmarking' };
  return isSale ? { code: '1', text: 'Supply' } : { code: '0', text: 'Others: return after job work' };
}

export function ewayPartA(input: PartAInput): PartA {
  const gstinOrUrp = (g: string | null) => (g && g.trim() ? g.trim() : 'URP');
  const pin = (p: string | null) => (p && /^[1-9][0-9]{5}$/.test(p) ? p : '');
  const reason = partAReason(input.purpose, input.isSale);
  const fields: PartAField[] = [
    { code: 'A.1', label: 'GSTIN of Supplier', value: gstinOrUrp(input.supplierGstin), toFill: false },
    { code: 'A.2', label: 'Place of Dispatch (PIN)', value: pin(input.dispatchPin), toFill: !pin(input.dispatchPin) },
    { code: 'A.3', label: 'GSTIN of Recipient', value: gstinOrUrp(input.recipientGstin), toFill: false },
    { code: 'A.4', label: 'Place of Delivery (PIN)', value: pin(input.deliveryPin), toFill: !pin(input.deliveryPin) },
    { code: 'A.5', label: 'Document Number', value: input.documentNumber, toFill: !input.documentNumber },
    { code: 'A.6', label: 'Document Date', value: input.documentDate, toFill: !input.documentDate },
    { code: 'A.7', label: 'Value of Goods (₹)', value: rupeesPlain(input.valuePaise), toFill: false },
    { code: 'A.8', label: 'HSN Code', value: input.hsn, toFill: false },
    { code: 'A.9', label: 'Reason for Transportation', value: `${reason.code} ${reason.text}`, toFill: false },
  ];
  return {
    fields,
    reason,
    partBRequired: false,
    notes: [
      'Kerala Trade Circular 1/2025: only Part A is needed for gold and jewellery; Part B (vehicle) is not.',
      'Generate the e-way bill before the goods move, and carry the delivery challan or tax invoice with them.',
      'Value counts GST in at the owner\'s rate for the day, on the metal only: add the value of any stones. A CA should check the value and the reason code.',
    ],
  };
}

// Trade Circular 1/2025 record: held, entrusted, in hand

export type MovementKind =
  | 'received' // metal or pieces that came in (from a shop or supplier)
  | 'delivered' // pieces or metal that went out (to a shop)
  | 'issued' // given to a karigar for job work
  | 'returned' // piece or scrap back from a karigar
  | 'making_loss' // fixed when a lot closes: issued minus piece minus scrap (negative is a gain)
  | 'hallmark_out' // sent to a hallmarking centre
  | 'hallmark_back' // back from the centre
  | 'hallmark_loss'; // what the centre kept or cut for testing

export interface StockMovement {
  on: string;
  metal: RateMetal;
  kind: MovementKind;
  weightMg: Milligrams;
  purityPpt: PurityPpt;
  partyId?: string | null;
  centre?: string | null;
  /** Fine metal in this movement, worked out at its own touch. Absent: weight x purity. */
  fineMg?: Milligrams;
}

export interface EntrustedTo {
  id: string;
  mg: Milligrams;
  fineMg: Milligrams;
}

export interface HoldingsLine {
  metal: RateMetal;
  openingMg: Milligrams;
  receivedMg: Milligrams;
  deliveredMg: Milligrams;
  lostMg: Milligrams;
  /** Everything this workshop answers for: opening + received - delivered - lost. */
  heldMg: Milligrams;
  entrustedJobWorkMg: Milligrams;
  entrustedHallmarkingMg: Milligrams;
  /** held - entrusted. Negative means the opening stock is missing or too low. */
  inHandMg: Milligrams;
  jobWorkers: EntrustedTo[];
  centres: EntrustedTo[];
}

export interface HoldingsRecord {
  on: string;
  lines: HoldingsLine[];
  /** True when any metal shows less than nothing in hand: the opening stock needs entering. */
  needsOpening: boolean;
}

/**
 * Gross weights per metal on a date (inclusive). Pure arithmetic over movements; it does not
 * touch how a karigar's balance is computed in ledger.ts.
 */
export function holdingsOn(movements: readonly StockMovement[], on: string, opening: Partial<Record<RateMetal, Milligrams>> = {}): HoldingsRecord {
  const lines: HoldingsLine[] = (['gold', 'silver'] as const).map((metal) => {
    const own = movements.filter((m) => m.metal === metal && m.on <= on);
    const sum = (kind: MovementKind) => own.filter((m) => m.kind === kind).reduce((s, m) => s + m.weightMg, 0);
    const openingMg = opening[metal] ?? 0;
    assertInteger(openingMg, 'opening');
    const receivedMg = sum('received');
    const deliveredMg = sum('delivered');
    const lostMg = sum('making_loss') + sum('hallmark_loss');
    const heldMg = openingMg + receivedMg - deliveredMg - lostMg;

    const workers = new Map<string, EntrustedTo>();
    const centres = new Map<string, EntrustedTo>();
    for (const m of own) {
      const sign = m.kind === 'issued' || m.kind === 'hallmark_out' ? 1 : m.kind === 'returned' || m.kind === 'making_loss' || m.kind === 'hallmark_back' || m.kind === 'hallmark_loss' ? -1 : 0;
      if (sign === 0) continue;
      const jobWork = m.kind === 'issued' || m.kind === 'returned' || m.kind === 'making_loss';
      const key = (jobWork ? m.partyId : m.centre) ?? '-';
      const map = jobWork ? workers : centres;
      const row = map.get(key) ?? { id: key, mg: 0, fineMg: 0 };
      row.mg += sign * m.weightMg;
      row.fineMg += sign * (m.fineMg ?? fineMg(m.weightMg, m.purityPpt));
      map.set(key, row);
    }
    const nonZero = (rows: Map<string, EntrustedTo>) => [...rows.values()].filter((r) => r.mg !== 0).sort((a, b) => b.mg - a.mg);
    const jobWorkers = nonZero(workers);
    const centreRows = nonZero(centres);
    const entrustedJobWorkMg = jobWorkers.reduce((s, r) => s + r.mg, 0);
    const entrustedHallmarkingMg = centreRows.reduce((s, r) => s + r.mg, 0);
    return {
      metal,
      openingMg,
      receivedMg,
      deliveredMg,
      lostMg,
      heldMg,
      entrustedJobWorkMg,
      entrustedHallmarkingMg,
      inHandMg: heldMg - entrustedJobWorkMg - entrustedHallmarkingMg,
      jobWorkers,
      centres: centreRows,
    };
  });
  return { on, lines, needsOpening: lines.some((l) => l.inHandMg < 0) };
}

// Sale bill with one line per hallmarked article

export interface SaleArticle {
  description: string;
  huid: string | null;
  metal: RateMetal;
  purityPpt: PurityPpt;
  /** Net weight of precious metal in the article. */
  netMg: Milligrams;
  /** Labour for this article when it differs from the bill's rate (silver is usually cheaper). */
  labourPaisePerGram?: Paise;
}

export interface SaleBillPlanInput {
  articles: readonly SaleArticle[];
  rates: MetalRates;
  labourPaisePerGram: Paise;
  /** Hallmarking charges for the whole bill, from the centre's invoice. */
  hallmarkingPaise?: Paise;
  gstBp?: number;
  interState?: boolean;
}

export interface SaleBillLine extends SaleArticle {
  metalValue: Paise;
  labour: Paise;
  amount: Paise;
}

export interface SaleBillPlan {
  lines: SaleBillLine[];
  metalValue: Paise;
  labour: Paise;
  hallmarking: Paise;
  taxable: Paise;
  tax: TaxSplit;
  invoiceTotal: Paise;
  netMg: Milligrams;
  missingRates: RateMetal[];
}

/**
 * HSN 7113 sale bill at 3% on metal value, labour and hallmarking charges together. BIS (Hallmarking)
 * Regulations 2018, 5(11): each article described separately, with net weight, purity in carat and
 * fineness, and hallmarking charges.
 */
export function saleBillPlan(input: SaleBillPlanInput): SaleBillPlan {
  assertInteger(input.labourPaisePerGram, 'labourPaisePerGram');
  const hallmarking = input.hallmarkingPaise ?? 0;
  assertInteger(hallmarking, 'hallmarkingPaise');
  const missing = new Set<RateMetal>();
  const lines: SaleBillLine[] = input.articles.map((a) => {
    assertInteger(a.netMg, 'netMg');
    const rate = input.rates[a.metal];
    if (!rate) missing.add(a.metal);
    const metalValue = rate ? metalValuePaise(a.netMg, a.purityPpt, rate) : 0;
    const labour = roundDiv(a.netMg * (a.labourPaisePerGram ?? input.labourPaisePerGram), 1000);
    return { ...a, metalValue, labour, amount: metalValue + labour };
  });
  const metalValue = lines.reduce((s, l) => s + l.metalValue, 0);
  const labour = lines.reduce((s, l) => s + l.labour, 0);
  const taxable = metalValue + labour + hallmarking;
  const tax = gst(taxable, input.gstBp ?? BULLION_GST_BP, input.interState ?? false);
  return {
    lines,
    metalValue,
    labour,
    hallmarking,
    taxable,
    tax,
    invoiceTotal: taxable + tax.cgst + tax.sgst + tax.igst,
    netMg: lines.reduce((s, l) => s + l.netMg, 0),
    missingRates: [...missing],
  };
}

/**
 * The line BIS asks for on every sale bill of hallmarked articles, retail and jeweller to jeweller.
 * Clause 7.3 of the BIS Guidelines for Jewellers (July 2026) requires the bill to "mention that the
 * consumer can get the purity of the hallmarked jewellery/artefacts verified from any of the BIS
 * recognized AHC" but prescribes no fixed sentence. This is the wording BIS itself quotes in its
 * jeweller FAQ (Q19, https://www.bis.gov.in/hallmarking-jewellers/?lang=en).
 */
export const BIS_PURITY_LINE = 'Consumer can get the purity of the hallmarked jewellery/artefacts verified from any of the BIS recognized A&H centre.';

/** "11250", "11,250.50" or "₹11,250.5" typed by the owner -> paise. At most two decimals; anything else is rejected, never guessed. */
export function parseRupees(text: string): Paise {
  const clean = text.replace(/[₹,\s]/g, '');
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!m) throw new RangeError(`Amount must be rupees with at most two decimals, got "${text}"`);
  return Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
}
