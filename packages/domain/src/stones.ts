/**
 * Stone-set, kundan and enamel work: the piece that comes back weighs more than its gold.
 * Stones are weighed in milligrams inside Otto and shown in carats where the trade does
 * (1 carat = 200 mg, exactly). Net gold = gross weight of the piece minus its stones.
 */
import { type Milligrams, assertInteger } from './weight.js';

export type ItemType = 'plain' | 'stone_set' | 'kundan' | 'enamel';

export const ITEM_TYPES: readonly ItemType[] = ['plain', 'stone_set', 'kundan', 'enamel'];

/** Work where the returned piece carries stones, kundan or enamel that are not gold. */
export function hasStones(itemType: ItemType): boolean {
  return itemType !== 'plain';
}

export const MG_PER_CARAT = 200;

/** 1500 mg -> "7.50" ct. Hundredths of a carat, half away from zero (only an odd milligram rounds). */
export function formatCarats(mg: Milligrams): string {
  assertInteger(mg, 'stone weight');
  const sign = mg < 0 ? '-' : '';
  const hundredths = Math.floor((Math.abs(mg) + 1) / 2);
  return `${sign}${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, '0')}`;
}

/** "7.50" or "7.5" ct -> 1500 mg. Exact, since a hundredth of a carat is 2 mg. */
export function parseCarats(text: string): Milligrams {
  const match = /^(\d{1,4})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) throw new RangeError(`Carats must look like 7.50, got "${text}"`);
  const hundredths = Number(match[1]) * 100 + Number((match[2] ?? '0').padEnd(2, '0'));
  return hundredths * 2;
}

/** Net gold in a returned piece: gross minus stones. Never below zero is checked by the Checker, not here. */
export function netGold(grossMg: Milligrams, stoneMg: Milligrams = 0): Milligrams {
  assertInteger(grossMg, 'gross');
  assertInteger(stoneMg, 'stones');
  return grossMg - stoneMg;
}

/**
 * Wastage terms can differ by item type: stone-set work is usually allowed more than plain work.
 * The per-type allowance applies when the person's terms name one; otherwise their usual one.
 */
export function wastageFor(terms: { wastageBp: number; wastageByTypeBp?: Partial<Record<ItemType, number>> | null }, itemType: ItemType): number {
  return terms.wastageByTypeBp?.[itemType] ?? terms.wastageBp;
}
