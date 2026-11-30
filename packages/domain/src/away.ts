/**
 * Away days for the Planner: a karigar's home trip, a festival, a wedding at home.
 * The workshop sees only that he is away and the dates, never why; nothing here takes a reason.
 * Dates are calendar days (YYYY-MM-DD) in IST, both ends included.
 */
import { DEFAULT_PLAN, type IsoDate, type PlanSettings, addDays, daysBetween, planBack } from './planner.js';

export interface AwayPeriod {
  from: IsoDate;
  to: IsoDate;
}

/** The longest single trip we accept. A month at home is common; a year is a typing mistake. */
export const MAX_AWAY_DAYS = 120;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Why a period cannot be saved, or null when it is fine. `today` stops trips that ended already. */
export function awayProblem(p: AwayPeriod, today: IsoDate): 'bad_date' | 'ends_before_start' | 'too_long' | 'in_the_past' | null {
  if (!ISO.test(p.from) || !ISO.test(p.to)) return 'bad_date';
  if (p.to < p.from) return 'ends_before_start';
  if (awayLength(p) > MAX_AWAY_DAYS) return 'too_long';
  if (p.to < today) return 'in_the_past';
  return null;
}

/** Days in a period, both ends included. */
export function awayLength(p: AwayPeriod): number {
  return daysBetween(p.from, p.to) + 1;
}

export function isAway(date: IsoDate, periods: readonly AwayPeriod[]): boolean {
  return periods.some((p) => p.from <= date && date <= p.to);
}

/** Away days between two dates, both included. Overlapping periods count a day once. */
export function awayDaysIn(from: IsoDate, to: IsoDate, periods: readonly AwayPeriod[]): number {
  if (to < from) return 0;
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isAway(d, periods)) n += 1;
  return n;
}

/** The period he is in today, or the next one to start. Past periods are ignored. */
export function currentOrNextAway(periods: readonly AwayPeriod[], today: IsoDate): AwayPeriod | null {
  const ahead = periods.filter((p) => p.to >= today).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return ahead[0] ?? null;
}

/**
 * When the work will be done once away days are taken out. The due date was planned as if he works
 * every day after today, so he needs that many working days; each away day before the due date
 * pushes the finish one day later (and away days after it count too, if the finish runs into them).
 */
export function finishAfterAway(today: IsoDate, due: IsoDate, periods: readonly AwayPeriod[]): IsoDate {
  const needed = daysBetween(today, due);
  if (needed <= 0 || periods.length === 0) return due;
  let d = today;
  let worked = 0;
  // Bounded: every period is at most MAX_AWAY_DAYS long, so this always ends.
  for (let guard = 0; worked < needed && guard < needed + periods.length * (MAX_AWAY_DAYS + 1) + 1; guard += 1) {
    d = addDays(d, 1);
    if (!isAway(d, periods)) worked += 1;
  }
  return d;
}

export interface AwayImpact {
  dueDate: IsoDate;
  /** The day the work is now expected to be done. */
  projected: IsoDate;
  lateByDays: number;
  /** The away period that causes it (the first one that overlaps the work). */
  away: AwayPeriod;
}

/** Null when the away days do not push the work past its due date (or the lot is already late for other reasons). */
export function awayImpact(due: IsoDate, today: IsoDate, periods: readonly AwayPeriod[]): AwayImpact | null {
  if (due <= today) return null;
  const projected = finishAfterAway(today, due, periods);
  const lateByDays = daysBetween(due, projected);
  if (lateByDays <= 0) return null;
  const away = [...periods].filter((p) => p.to > today && p.from <= projected).sort((a, b) => (a.from < b.from ? -1 : 1))[0];
  if (!away) return null;
  return { dueDate: due, projected, lateByDays, away };
}

/** The last due date that still leaves the hallmarking and fitting time before the occasion. */
export function latestDue(occasion: IsoDate, settings: PlanSettings = DEFAULT_PLAN): IsoDate {
  return addDays(planBack(occasion, settings).hallmarkFrom, -1);
}

export interface Replan {
  newDueDate: IsoDate;
  /** Days still missing even at the latest date the occasion allows; 0 when it fits. */
  shortByDays: number;
}

/**
 * A new due date for work pushed by away days: the projected finish, but never past the latest date
 * the occasion allows, and never on a day he is away. The owner approves it before anything changes.
 */
export function replanForAway(
  impact: Pick<AwayImpact, 'projected'>,
  today: IsoDate,
  periods: readonly AwayPeriod[],
  occasion: IsoDate | null,
  settings: PlanSettings = DEFAULT_PLAN,
): Replan {
  let date = impact.projected;
  if (occasion) {
    const latest = latestDue(occasion, settings);
    if (latest < date) date = latest;
  }
  const tomorrow = addDays(today, 1);
  while (date > tomorrow && isAway(date, periods)) date = addDays(date, -1);
  if (date < tomorrow) date = tomorrow;
  return { newDueDate: date, shortByDays: Math.max(0, daysBetween(date, impact.projected)) };
}
