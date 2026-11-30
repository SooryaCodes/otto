/**
 * Touch: how pure a piece of metal is, as the trade says it ("91.70 touch" for 22K made at 91.70%).
 *
 * Inside Otto touch is an integer of basis points of purity: 9170 means 91.70%.
 * Why basis points and not parts per thousand: testing slips and the trade quote touch to two
 * decimals (91.70, 91.75), and parts per thousand would lose the second one. A lot's purity in
 * parts per thousand (916) is the same as 9160 basis points.
 *
 * The one rounding rule for fine metal, used everywhere (balances, lot loss, settlement, the
 * karigar's account, the board):
 *
 *   fine of one weighing = its gold weight in mg x its touch in bp / 10 000,
 *   rounded to the nearest milligram, half away from zero.
 *
 * Rounding happens once per weighing; totals are sums of those rounded figures, so every screen
 * that adds the same weighings gets the same number. 99.780 g at 91.70 touch is 91.498 g fine.
 */
import { type Milligrams, type PurityPpt, assertInteger } from './weight.js';

/** Purity in basis points: 9170 for 91.70 touch, 9250 for sterling silver. */
export type TouchBp = number;

export type Metal = 'gold' | 'silver';

/** 916 parts per thousand -> 9160 basis points. */
export function pptToTouch(ppt: PurityPpt): TouchBp {
  assertInteger(ppt, 'purity');
  return ppt * 10;
}

/** Fine metal in one weighing. The single rounding rule; see the top of this file. */
export function fineFromTouch(weightMg: Milligrams, touchBp: TouchBp): Milligrams {
  assertInteger(weightMg, 'fineFromTouch weight');
  assertTouch(touchBp);
  const product = weightMg * touchBp;
  const sign = product < 0 ? -1 : 1;
  return sign * Math.floor((Math.abs(product) + 5_000) / 10_000);
}

export function assertTouch(touchBp: number): void {
  assertInteger(touchBp, 'touch');
  if (touchBp < 0 || touchBp > 10_000) throw new RangeError(`Touch must be 0 to 10000 bp, got ${touchBp}`);
}

/** 9170 -> "91.70". */
export function formatTouch(touchBp: TouchBp): string {
  assertTouch(touchBp);
  return `${Math.floor(touchBp / 100)}.${String(touchBp % 100).padStart(2, '0')}`;
}

/**
 * Strict parse for a touch typed or read from a slip: "91.70", "91.7" or "92". At most two decimals,
 * never more than 100. Anything else is rejected, never guessed.
 */
export function parseTouch(text: string): TouchBp {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) throw new RangeError(`Touch must look like 91.70, got "${text}"`);
  const bp = Number(match[1]) * 100 + Number((match[2] ?? '0').padEnd(2, '0'));
  if (bp > 10_000 || bp === 0) throw new RangeError(`Touch must be above 0 and at most 100, got "${text}"`);
  return bp;
}

/**
 * The touch of everything issued on a lot: weight-weighted, so a big issue at 91.70 and a small one
 * at 91.60 average to nearly 91.70. Rounded half up to the basis point. Null when nothing is issued.
 */
export function averageTouch(parts: readonly { weightMg: Milligrams; touchBp: TouchBp }[]): TouchBp | null {
  let weight = 0;
  let product = 0;
  for (const p of parts) {
    if (p.weightMg <= 0) continue;
    weight += p.weightMg;
    product += p.weightMg * p.touchBp;
  }
  if (weight === 0) return null;
  return Math.floor((product * 2 + weight) / (weight * 2));
}

export type TouchVerdict = 'same' | 'within_tolerance' | 'below_tolerance' | 'higher';

/**
 * A return's touch against the touch given out. Below by more than the agreed tolerance is flagged:
 * fine gold is missing even if the weight is right. A higher touch is never a problem for the giver.
 */
export function judgeTouch(issueBp: TouchBp, returnBp: TouchBp, toleranceBp: number): TouchVerdict {
  assertTouch(issueBp);
  assertTouch(returnBp);
  assertInteger(toleranceBp, 'touch tolerance');
  if (returnBp === issueBp) return 'same';
  if (returnBp > issueBp) return 'higher';
  return issueBp - returnBp > toleranceBp ? 'below_tolerance' : 'within_tolerance';
}

/**
 * Default touch tolerance between two tests of the same gold: 40 bp (0.40 touch).
 * A handheld XRF reads about +/-0.4% with standard calibration, so two honest tests can differ by that.
 */
export const DEFAULT_TOUCH_TOLERANCE_BP = 40;

/**
 * The touch a return is credited at. With touch-based settlement the karigar is credited at the touch
 * agreed for the relationship (for example 92.00 for work made at 91.70), whatever the test says.
 * Otherwise his own tested touch counts, and with no test, the lot's touch.
 */
export function creditTouch(measuredBp: TouchBp | null | undefined, lotTouchBp: TouchBp, agreedCreditBp?: TouchBp | null): TouchBp {
  if (agreedCreditBp != null) return agreedCreditBp;
  return measuredBp ?? lotTouchBp;
}
