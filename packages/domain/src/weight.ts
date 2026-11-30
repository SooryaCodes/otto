/**
 * Weights are integers of milligrams inside Otto. Strings with a fixed number of
 * decimals only exist at the edges (scale displays, screens, papers).
 * Floating point is never used for gold.
 */

export type Milligrams = number;

/** Purity in parts per thousand: 916 for 22K, 750 for 18K, 925 for sterling silver. */
export type PurityPpt = number;

export interface ScaleProfile {
  /** Digits after the decimal point that this scale shows (3 for 0.001 g, 2 for 0.01 g). */
  decimals: 2 | 3;
  /** Largest weight the scale can show, in milligrams. */
  capacityMg: Milligrams;
}

export const DEFAULT_SCALE: ScaleProfile = { decimals: 3, capacityMg: 6_000_000 };

export type ParseResult =
  | { ok: true; mg: Milligrams; text: string }
  | { ok: false; reason: 'empty' | 'no_number' | 'wrong_decimals' | 'too_many_digits' };

const NUMBER_IN_TEXT = /(\d{1,6})[.,](\d{1,4})/;

/**
 * Pulls the weight out of raw text read from a scale display ("62.000 g", "62,000g", " 62.000").
 * Accepts a comma as the decimal mark, which some displays and OCR engines produce.
 * The number of decimals must match the scale exactly; anything else is rejected, never guessed.
 */
export function parseScaleText(raw: string | null | undefined, scale: ScaleProfile = DEFAULT_SCALE): ParseResult {
  if (raw == null || raw.trim() === '') return { ok: false, reason: 'empty' };
  const match = NUMBER_IN_TEXT.exec(raw.replace(/\s+/g, ''));
  if (!match) return { ok: false, reason: 'no_number' };
  const [, whole = '', frac = ''] = match;
  if (frac.length !== scale.decimals) return { ok: false, reason: 'wrong_decimals' };
  if (whole.length > 5) return { ok: false, reason: 'too_many_digits' };
  const fracMg = Number(frac) * (scale.decimals === 2 ? 10 : 1);
  const mg = Number(whole) * 1000 + fracMg;
  return { ok: true, mg, text: formatWeight(mg, scale.decimals) };
}

/** 62000 -> "62.000". Negative values keep their sign. */
export function formatWeight(mg: Milligrams, decimals: 2 | 3 = 3): string {
  assertInteger(mg, 'formatWeight');
  const sign = mg < 0 ? '-' : '';
  const abs = Math.abs(mg);
  const whole = Math.floor(abs / 1000);
  const frac = abs % 1000;
  const fracText = decimals === 3 ? String(frac).padStart(3, '0') : String(Math.round(frac / 10)).padStart(2, '0');
  return `${sign}${whole}.${fracText}`;
}

/** Strict parse for values typed into forms and APIs: "62.000" only. */
export function parseWeight(text: string): Milligrams {
  if (!/^-?\d{1,5}\.\d{3}$/.test(text)) {
    throw new RangeError(`Weight must have exactly three decimals, got "${text}"`);
  }
  const negative = text.startsWith('-');
  const [whole = '0', frac = '0'] = text.replace('-', '').split('.');
  const mg = Number(whole) * 1000 + Number(frac);
  return negative ? -mg : mg;
}

const KARAT_TO_PPT: Record<number, PurityPpt> = { 24: 999, 23: 958, 22: 916, 20: 833, 18: 750, 14: 585 };

export function karatToPurity(karat: number): PurityPpt {
  const ppt = KARAT_TO_PPT[karat];
  if (ppt === undefined) throw new RangeError(`Unknown karat ${karat}`);
  return ppt;
}

/**
 * Fine (pure) metal in a piece: weight x purity. Rounded to the nearest milligram,
 * half away from zero, so both sides of a handover always get the same number.
 */
export function fineMg(weightMg: Milligrams, purityPpt: PurityPpt): Milligrams {
  assertInteger(weightMg, 'fineMg weight');
  assertInteger(purityPpt, 'fineMg purity');
  if (purityPpt < 0 || purityPpt > 1000) throw new RangeError(`Purity must be 0 to 1000 ppt, got ${purityPpt}`);
  const product = weightMg * purityPpt;
  const sign = product < 0 ? -1 : 1;
  return sign * Math.floor((Math.abs(product) + 500) / 1000);
}

export function assertInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${label} must be a safe integer, got ${value}`);
}
