/**
 * Advances and cash as signed entries. The owner records money given to a karigar (a weekly
 * advance, a part payment); like a weighing it waits for the karigar's OK before it counts.
 * Only locked entries are netted against labour at settlement, one line each. Money is integer
 * paise; nothing here uses floating point.
 */
import { type Paise, formatRupees } from './papers.js';

/**
 * advance: money given ahead of work, taken back from his labour at settlement.
 * part_payment: money paid against labour already earned, before the settlement.
 * Both reduce what he is paid at settlement; they are kept apart because the trade names them apart.
 */
export const MONEY_KINDS = ['advance', 'part_payment'] as const;
export type MoneyKind = (typeof MONEY_KINDS)[number];

/** pending: waiting for him; locked: both sides signed; disputed: he said Problem. */
export type ConfirmStatus = 'pending' | 'locked' | 'disputed';
export type ConfirmDecision = 'ok' | 'problem';

/** The most one entry can be: ₹10,00,000. Anything larger is a typing mistake or not an advance. */
export const MAX_ENTRY_PAISE: Paise = 100_000_000;

/**
 * The second signature on anything that waits for the other side. OK locks, Problem disputes.
 * Deciding again is harmless: a locked or disputed entry stays as it is.
 */
export function confirmStep(status: ConfirmStatus, decision: ConfirmDecision): { status: ConfirmStatus; changed: boolean } {
  if (status !== 'pending') return { status, changed: false };
  return { status: decision === 'ok' ? 'locked' : 'disputed', changed: true };
}

export interface MoneyEntryInput {
  kind: string;
  amountPaise: number;
  /** The day the money changed hands, YYYY-MM-DD. */
  date: string;
}

export type MoneyFinding = 'UNKNOWN_KIND' | 'AMOUNT_NOT_WHOLE_PAISE' | 'AMOUNT_NOT_POSITIVE' | 'AMOUNT_TOO_LARGE' | 'BAD_DATE' | 'DATE_IN_FUTURE';

/** What is wrong with a money entry before it is recorded. Empty means it can go to the karigar. */
export function checkMoneyEntry(input: MoneyEntryInput, today: string): MoneyFinding[] {
  const out: MoneyFinding[] = [];
  if (!(MONEY_KINDS as readonly string[]).includes(input.kind)) out.push('UNKNOWN_KIND');
  if (!Number.isSafeInteger(input.amountPaise)) out.push('AMOUNT_NOT_WHOLE_PAISE');
  else if (input.amountPaise <= 0) out.push('AMOUNT_NOT_POSITIVE');
  else if (input.amountPaise > MAX_ENTRY_PAISE) out.push('AMOUNT_TOO_LARGE');
  if (!isIsoDate(input.date)) out.push('BAD_DATE');
  else if (input.date > today) out.push('DATE_IN_FUTURE');
  return out;
}

function isIsoDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Rupees typed by a person ("2000", "2,000.50", "₹ 1,500") to paise. Up to two decimals.
 * Returns null for anything else; it never rounds a third decimal away.
 */
export function parseRupees(text: string | null | undefined): Paise | null {
  if (text == null) return null;
  const clean = text.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const [, whole = '0', frac = ''] = match;
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export interface MoneyEntryForNetting {
  id: string;
  kind: MoneyKind;
  amountPaise: Paise;
  date: string;
  status: ConfirmStatus;
}

export interface MoneyLine {
  id: string;
  kind: MoneyKind;
  date: string;
  amountPaise: Paise;
}

export interface MoneyNetting {
  /** Locked entries, oldest first, each taken off as its own line. */
  lines: MoneyLine[];
  deductedPaise: Paise;
  /** Labour less every locked entry. Negative when more was given than earned: he owes the rest. */
  netPaise: Paise;
  /** Not signed by him yet: shown, never taken off. */
  waiting: MoneyLine[];
  /** He said Problem: shown, never taken off, until the owner records a corrected entry. */
  disputed: MoneyLine[];
}

/**
 * Nets money already given against the labour a settlement pays. Only entries both sides signed
 * are taken off, line by line; unsigned and disputed ones are listed so nobody is surprised.
 */
export function netMoney(labourPaise: Paise, entries: readonly MoneyEntryForNetting[]): MoneyNetting {
  if (!Number.isSafeInteger(labourPaise)) throw new RangeError('labourPaise must be whole paise');
  const byDate = [...entries].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
  const line = (e: MoneyEntryForNetting): MoneyLine => {
    if (!Number.isSafeInteger(e.amountPaise) || e.amountPaise <= 0) throw new RangeError(`Money entry ${e.id} must be a positive whole number of paise`);
    return { id: e.id, kind: e.kind, date: e.date, amountPaise: e.amountPaise };
  };
  const lines = byDate.filter((e) => e.status === 'locked').map(line);
  const deductedPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
  return {
    lines,
    deductedPaise,
    netPaise: labourPaise - deductedPaise,
    waiting: byDate.filter((e) => e.status === 'pending').map(line),
    disputed: byDate.filter((e) => e.status === 'disputed').map(line),
  };
}

/** "Advance" or "Part payment", for screens and messages in English. */
export function moneyKindLabel(kind: MoneyKind): string {
  return kind === 'advance' ? 'Advance' : 'Part payment';
}

/** A money line as a settlement line: always a deduction, so the amount shows with a minus. */
export function moneyLineText(line: MoneyLine): string {
  return `${moneyKindLabel(line.kind)}, ${line.date}: ${formatRupees(-line.amountPaise)}`;
}

// Payments against an approved settlement.

/**
 * How a settlement was paid. Cash, a bank transfer (often with TDS taken off by the payer) or UPI.
 * Each payment waits for his OK like any money entry; only a confirmed one counts as paid.
 */
export const PAYMENT_MODES = ['cash', 'bank_transfer', 'upi'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/** Every kind a money entry can be: given before a settlement (netted), or paid against one (never netted). */
export type MoneyEntryKind = MoneyKind | 'payment';

export interface PaymentForSettlement {
  amountPaise: Paise;
  /** TDS the owner took off this payment and pays to the government for him, as he wrote it. Otto never works it out. */
  tdsPaise: Paise;
  status: ConfirmStatus;
}

export interface SettlementPaid {
  /** What the settlement pays him: labour less the money taken off. */
  netPaise: Paise;
  /** Confirmed payments, TDS included: money he got plus tax paid for him. */
  paidPaise: Paise;
  /** The TDS inside paidPaise. */
  tdsPaise: Paise;
  /** Recorded and waiting for his OK: not paid yet. */
  waitingPaise: Paise;
  /** Still to pay: net less what he confirmed. Never below zero. */
  leftPaise: Paise;
  /** Left after the waiting payments too: the most a new payment may be. Never below zero. */
  openPaise: Paise;
}

/**
 * What an approved settlement has been paid. A payment counts once he confirms it; one he said
 * Problem to never counts. Part payments are fine: the rest stays owed.
 */
export function settlementPaid(netPaise: Paise, payments: readonly PaymentForSettlement[]): SettlementPaid {
  if (!Number.isSafeInteger(netPaise)) throw new RangeError('netPaise must be whole paise');
  const sum = (status: ConfirmStatus, part: (p: PaymentForSettlement) => number) => payments.filter((p) => p.status === status).reduce((s, p) => s + part(p), 0);
  const paidPaise = sum('locked', (p) => p.amountPaise + p.tdsPaise);
  const waitingPaise = sum('pending', (p) => p.amountPaise + p.tdsPaise);
  const due = Math.max(0, netPaise);
  return {
    netPaise,
    paidPaise,
    tdsPaise: sum('locked', (p) => p.tdsPaise),
    waitingPaise,
    leftPaise: Math.max(0, due - paidPaise),
    openPaise: Math.max(0, due - paidPaise - waitingPaise),
  };
}

export interface PaymentInput {
  amountPaise: number;
  tdsPaise?: number | null;
  mode: string;
  date: string;
  reference?: string | null;
}

export type PaymentFinding =
  | MoneyFinding
  | 'UNKNOWN_MODE'
  | 'TDS_NOT_WHOLE_PAISE'
  | 'TDS_NEGATIVE'
  | 'REFERENCE_TOO_LONG'
  | 'NOTHING_LEFT'
  | 'MORE_THAN_LEFT';

/**
 * What is wrong with a payment before it is recorded against a settlement. `openPaise` is what is
 * left after confirmed and waiting payments; a payment (with its TDS) may not go over it.
 */
export function checkPayment(input: PaymentInput, openPaise: Paise, today: string): PaymentFinding[] {
  const out: PaymentFinding[] = checkMoneyEntry({ kind: 'advance', amountPaise: input.amountPaise, date: input.date }, today);
  if (!(PAYMENT_MODES as readonly string[]).includes(input.mode)) out.push('UNKNOWN_MODE');
  const tds = input.tdsPaise ?? 0;
  if (!Number.isSafeInteger(tds)) out.push('TDS_NOT_WHOLE_PAISE');
  else if (tds < 0) out.push('TDS_NEGATIVE');
  if ((input.reference ?? '').length > 60) out.push('REFERENCE_TOO_LONG');
  if (out.length) return out;
  if (openPaise <= 0) return ['NOTHING_LEFT'];
  if (input.amountPaise + tds > openPaise) return ['MORE_THAN_LEFT'];
  return [];
}
