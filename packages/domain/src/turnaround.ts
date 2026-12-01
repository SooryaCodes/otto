/**
 * Hallmarking turnaround, measured from real trips: when the pieces left for the centre and when
 * they came back, read from the centre's receipt. Durations are integer minutes; plans use whole days.
 */
import { DEFAULT_PLAN } from './planner.js';

export interface HallmarkTripTimes {
  /** ISO 8601 time the pieces were handed to the centre. */
  sentAt: string;
  /** ISO 8601 time they came back; null while they are still at the centre. */
  receivedAt: string | null;
}

/** Fewer measured trips than this and the Planner keeps the fixed allowance. */
export const TURNAROUND_MIN_TRIPS = 3;
/** The median is taken over the most recent trips only, so a centre that got faster shows it. */
export const TURNAROUND_LAST_TRIPS = 10;

const MINUTE_MS = 60_000;
const DAY_MINUTES = 1440;

/** Whole minutes from sent to received. Throws when the times are missing, unreadable or backwards. */
export function tripMinutes(sentAt: string, receivedAt: string): number {
  const sent = Date.parse(sentAt);
  const received = Date.parse(receivedAt);
  if (Number.isNaN(sent) || Number.isNaN(received)) throw new RangeError('Trip times must be ISO 8601');
  if (received < sent) throw new RangeError('A trip cannot come back before it was sent');
  return Math.round((received - sent) / MINUTE_MS);
}

/** Median of whole numbers. With an even count, the lower whole number of the two middle values' mean. */
export function medianInt(values: readonly number[]): number {
  if (values.length === 0) throw new RangeError('No values');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.floor((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/** Minutes to plan days: any part of a day counts as a day, and at least one day. */
export function minutesToPlanDays(minutes: number): number {
  return Math.max(1, Math.floor((minutes + DAY_MINUTES - 1) / DAY_MINUTES));
}

export interface Turnaround {
  /** Completed trips the median is taken over (at most TURNAROUND_LAST_TRIPS). */
  trips: number;
  medianMinutes: number | null;
  /** medianMinutes as plan days, or null with no completed trip. */
  days: number | null;
  /** True once there are enough trips for the Planner to use this instead of the fixed allowance. */
  measured: boolean;
}

/** Turnaround at one centre: the median of its most recent completed trips. */
export function turnaround(
  trips: readonly HallmarkTripTimes[],
  opts: { minTrips?: number; lastTrips?: number } = {},
): Turnaround {
  const minTrips = opts.minTrips ?? TURNAROUND_MIN_TRIPS;
  const lastTrips = opts.lastTrips ?? TURNAROUND_LAST_TRIPS;
  const done = trips
    .filter((t): t is HallmarkTripTimes & { receivedAt: string } => t.receivedAt != null)
    .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))
    .slice(0, lastTrips);
  if (done.length === 0) return { trips: 0, medianMinutes: null, days: null, measured: false };
  const median = medianInt(done.map((t) => tripMinutes(t.sentAt, t.receivedAt)));
  return { trips: done.length, medianMinutes: median, days: minutesToPlanDays(median), measured: done.length >= minTrips };
}

export interface HallmarkAllowance {
  days: number;
  source: 'measured' | 'default';
}

/** Days the Planner allows for hallmarking: the measured turnaround once there are enough trips, else the fixed allowance. */
export function hallmarkAllowance(t: Turnaround | null, fallbackDays: number = DEFAULT_PLAN.hallmarkDays): HallmarkAllowance {
  if (t?.measured && t.days != null) return { days: t.days, source: 'measured' };
  return { days: fallbackDays, source: 'default' };
}

/** One spelling per centre: trimmed, single spaces. Compare with centreKey. */
export function centreName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Two spellings of the same centre (case, spaces) share a key. */
export function centreKey(name: string): string {
  return centreName(name).toLowerCase();
}
