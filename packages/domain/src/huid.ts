/**
 * HUID: the six character code BIS gives each hallmarked article (gold, and silver since
 * 1 Sep 2025). Otto stores it from the hallmarking centre's receipt and keeps its status.
 *
 * Format: BIS Guidelines for Jewellers, July 2026, clause 4.8(i), "the six-digit alphanumeric
 * number" (https://www.bis.gov.in/wp-content/uploads/2026/07/Guidelines-for-Jewellers.pdf).
 *
 * Statuses follow clause 7.4 of the same guidelines: "A jeweller may transfer/update the status
 * of HUIDs of their articles such as sale to another jeweller, sale to consumer (Sold),
 * damaged/melted as well as return from customer (unsold) through HUID Transfer module in
 * manak online." No public Manak Online manual names more states than these, so Otto keeps:
 * in_stock (hallmarked, with us), sold (to a consumer or to another jeweller), melted
 * (damaged or melted, final) and returned (back from the customer, unsold).
 */

export type HuidStatus = 'in_stock' | 'sold' | 'melted' | 'returned';
export type HuidSoldTo = 'consumer' | 'jeweller';

export const HUID_STATUSES: readonly HuidStatus[] = ['in_stock', 'sold', 'melted', 'returned'];

export type HuidCheck = { ok: true; huid: string } | { ok: false; reason: 'empty' | 'length' | 'characters' };

/** Upper case, with spaces and dashes people type between groups removed. */
export function normaliseHuid(raw: string | null | undefined): string {
  return (raw ?? '').replace(/[\s-]+/g, '').toUpperCase();
}

/** Six characters, A to Z and 0 to 9 only. Anything else is rejected, never guessed. */
export function checkHuid(raw: string | null | undefined): HuidCheck {
  const huid = normaliseHuid(raw);
  if (huid === '') return { ok: false, reason: 'empty' };
  if (huid.length !== 6) return { ok: false, reason: 'length' };
  if (!/^[A-Z0-9]{6}$/.test(huid)) return { ok: false, reason: 'characters' };
  return { ok: true, huid };
}

export function isHuid(raw: string | null | undefined): boolean {
  return checkHuid(raw).ok;
}

const NEXT: Record<HuidStatus, readonly HuidStatus[]> = {
  in_stock: ['sold', 'melted'],
  sold: ['returned'],
  returned: ['sold', 'melted'],
  melted: [],
};

/** Which status changes make sense. Melted is final; a sold piece can only come back first. */
export function canMoveHuid(from: HuidStatus, to: HuidStatus): boolean {
  return NEXT[from].includes(to);
}

export function nextHuidStatuses(from: HuidStatus): readonly HuidStatus[] {
  return NEXT[from];
}

/** A piece can go on a sale bill only while it is with us. */
export function isHuidSellable(status: HuidStatus): boolean {
  return status === 'in_stock' || status === 'returned';
}
