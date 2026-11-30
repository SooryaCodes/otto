/**
 * The Checker: plain code that decides whether a weighing can go to the other side
 * for confirmation. Models only propose readings; this decides. No model can override it.
 */
import { type TouchBp, formatTouch, judgeTouch } from './touch.js';
import { DEFAULT_SCALE, type Milligrams, type ScaleProfile, parseScaleText } from './weight.js';

export type Direction = 'issue' | 'return' | 'deliver' | 'metal_in';

export type CheckCode =
  | 'PHONE_READING_UNREADABLE'
  | 'CLOUD_READING_UNREADABLE'
  | 'READING_MISSING'
  | 'READINGS_DISAGREE'
  | 'SINGLE_READING'
  | 'ZERO_WEIGHT'
  | 'OVER_CAPACITY'
  | 'PHOTO_REUSED'
  | 'PHOTO_STALE'
  | 'PHOTO_FROM_FUTURE'
  | 'LOT_CLOSED'
  | 'WRONG_STEP'
  | 'RETURN_EXCEEDS_ISSUED'
  | 'OUTSIDE_SCALE_GAP'
  | 'TOUCH_BELOW_ISSUE'
  | 'STONES_EXCEED_GROSS'
  | 'STONES_EXCEED_ISSUED';

export interface CheckFinding {
  code: CheckCode;
  /** block: the weighing cannot go forward. warn: it can, but the person confirming is told. */
  severity: 'block' | 'warn';
  message: string;
}

export interface WeighingCandidate {
  direction: Direction;
  /** Raw text the phone read from the display on the device itself. */
  phoneReading: string | null;
  /** Raw text the cloud vision model read from the same photo. */
  cloudReading: string | null;
  /** SHA-256 of the photo bytes, taken on the phone. */
  photoHash: string;
  /** When the photo was taken (from the phone). */
  capturedAt: Date;
  /** Stones, kundan or enamel in a returned piece, weighed or counted apart. Net gold = reading - stones. */
  stoneMg?: Milligrams | null;
}

export interface LotState {
  status: 'open' | 'closed';
  /** Gross weight issued on this lot so far. */
  issuedMg: Milligrams;
  /** Metal returned so far: net pieces (stones taken out) plus scrap. */
  returnedMg: Milligrams;
  /** How much more than issued a return may weigh (moisture, solder, stones added by agreement). */
  returnToleranceMg: Milligrams;
}

export interface CheckContext {
  now: Date;
  scale?: ScaleProfile;
  isPhotoSeen: (photoHash: string) => boolean;
  lot?: LotState;
  /** Oldest a photo may be when it reaches us. */
  maxPhotoAgeSeconds?: number;
  /** Allow a single reading (e.g. a web upload with no phone reading). Still confirmed by the other side. */
  allowSingleReading?: boolean;
  /** For deliveries weighed on the other side's scale: the weight we expect and the usual gap between the two scales. */
  expected?: { weightMg: Milligrams; scaleGapMg: Milligrams };
  /** For a return with its own touch: the touch given out on the lot and the agreed tolerance between two tests. */
  touch?: { issueBp: TouchBp; returnBp: TouchBp; toleranceBp: number };
  /** Stones issued on the lot so far and already returned inside pieces, for stone-set work. */
  stones?: { issuedMg: Milligrams; returnedMg: Milligrams };
}

export interface CheckResult {
  ok: boolean;
  /** The agreed weight, present only when nothing blocks. */
  weightMg?: Milligrams;
  findings: CheckFinding[];
}

const DEFAULT_MAX_AGE_SECONDS = 15 * 60;
const CLOCK_SKEW_SECONDS = 120;

export function checkWeighing(candidate: WeighingCandidate, ctx: CheckContext): CheckResult {
  const scale = ctx.scale ?? DEFAULT_SCALE;
  const findings: CheckFinding[] = [];
  const block = (code: CheckCode, message: string) => findings.push({ code, severity: 'block', message });
  const warn = (code: CheckCode, message: string) => findings.push({ code, severity: 'warn', message });

  // 1. The photo is fresh and never used before.
  if (ctx.isPhotoSeen(candidate.photoHash)) block('PHOTO_REUSED', 'This photo was already used for another weighing.');
  const ageSeconds = (ctx.now.getTime() - candidate.capturedAt.getTime()) / 1000;
  if (ageSeconds < -CLOCK_SKEW_SECONDS) block('PHOTO_FROM_FUTURE', 'The photo time is ahead of the server clock.');
  if (ageSeconds > (ctx.maxPhotoAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS)) block('PHOTO_STALE', 'The photo is too old. Take a new one.');

  // 2. Both readings parse and agree to the last digit.
  const phone = candidate.phoneReading == null ? null : parseScaleText(candidate.phoneReading, scale);
  const cloud = candidate.cloudReading == null ? null : parseScaleText(candidate.cloudReading, scale);
  if (phone && !phone.ok) block('PHONE_READING_UNREADABLE', `The phone could not read the display (${phone.reason}).`);
  if (cloud && !cloud.ok) block('CLOUD_READING_UNREADABLE', `The cloud reading could not be used (${cloud.reason}).`);

  let weightMg: Milligrams | undefined;
  if (phone?.ok && cloud?.ok) {
    if (phone.mg === cloud.mg) weightMg = phone.mg;
    else block('READINGS_DISAGREE', `The two readings disagree: ${phone.text} and ${cloud.text}. Retake the photo.`);
  } else if (!phone && !cloud) {
    block('READING_MISSING', 'No reading of the display was received.');
  } else if (!phone || !cloud) {
    const single = phone?.ok ? phone : cloud?.ok ? cloud : null;
    if (single && ctx.allowSingleReading) {
      weightMg = single.mg;
      warn('SINGLE_READING', 'Only one reading was available. The other side must check the photo before confirming.');
    } else if (single) {
      block('READING_MISSING', 'Only one reading was available. Two independent readings are required.');
    }
  }

  // 3. The number is possible on this scale.
  if (weightMg !== undefined) {
    if (weightMg <= 0) block('ZERO_WEIGHT', 'The scale shows zero or less.');
    if (weightMg > scale.capacityMg) block('OVER_CAPACITY', 'The reading is above what this scale can show.');
  }

  // 4. The step makes sense for the lot.
  if (ctx.lot) {
    if (ctx.lot.status === 'closed') block('LOT_CLOSED', 'This lot is closed. Open a new lot or a correction.');
    if (candidate.direction === 'return' && ctx.lot.issuedMg === 0) block('WRONG_STEP', 'Nothing has been issued on this lot yet.');
    if (candidate.direction === 'return' && weightMg !== undefined) {
      const after = ctx.lot.returnedMg + weightMg - (candidate.stoneMg ?? 0);
      if (after > ctx.lot.issuedMg + ctx.lot.returnToleranceMg) {
        block('RETURN_EXCEEDS_ISSUED', 'More would come back than was issued on this lot.');
      }
    }
  }

  // 5. Weighed on another scale: within the usual gap between the two scales.
  if (ctx.expected && weightMg !== undefined) {
    const gap = Math.abs(weightMg - ctx.expected.weightMg);
    if (gap > ctx.expected.scaleGapMg) {
      warn('OUTSIDE_SCALE_GAP', 'The two scales differ by more than their usual gap. A third weighing may be needed.');
    }
  }

  // 6. Stones in a returned piece: never as much as the piece itself, and not more than were given out.
  const stoneMg = candidate.stoneMg ?? 0;
  if (candidate.direction === 'return' && stoneMg > 0 && weightMg !== undefined) {
    if (stoneMg >= weightMg) block('STONES_EXCEED_GROSS', 'The stones weigh as much as the whole piece or more. Check the stone weight.');
    else if (ctx.stones && ctx.stones.returnedMg + stoneMg > ctx.stones.issuedMg) {
      warn('STONES_EXCEED_ISSUED', 'More stone weight is in the pieces than was given out on this lot.');
    }
  }

  // 7. Touch: a return tested lower than the gold given out, by more than the agreed tolerance.
  if (ctx.touch && candidate.direction === 'return' && judgeTouch(ctx.touch.issueBp, ctx.touch.returnBp, ctx.touch.toleranceBp) === 'below_tolerance') {
    warn(
      'TOUCH_BELOW_ISSUE',
      `Touch ${formatTouch(ctx.touch.returnBp)} is below the ${formatTouch(ctx.touch.issueBp)} given out, by more than the agreed ${formatTouch(ctx.touch.toleranceBp)}. Fine gold is short. A melt and fire assay settles it.`,
    );
  }

  const blocked = findings.some((f) => f.severity === 'block');
  return blocked ? { ok: false, findings } : { ok: true, weightMg: weightMg as Milligrams, findings };
}
