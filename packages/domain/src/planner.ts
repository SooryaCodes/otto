/**
 * Date maths for the Planner. Dates are calendar days (YYYY-MM-DD) in IST; no times.
 * The agent proposes plans, but every date it shows comes from here.
 */

export type IsoDate = string;

export interface PlanSettings {
  /** Days before the occasion the customer comes for a fitting. */
  fittingDaysBefore: number;
  /** Days the hallmarking centre needs. */
  hallmarkDays: number;
  /** Spare days between the karigar's due date and hallmarking. */
  bufferDays: number;
}

export const DEFAULT_PLAN: PlanSettings = { fittingDaysBefore: 11, hallmarkDays: 3, bufferDays: 4 };

export interface Plan {
  occasion: IsoDate;
  fitting: IsoDate;
  hallmarkFrom: IsoDate;
  dueFromKarigar: IsoDate;
}

/** Works back from the occasion: occasion -> fitting -> hallmarking -> karigar due date. */
export function planBack(occasion: IsoDate, settings: PlanSettings = DEFAULT_PLAN): Plan {
  const fitting = addDays(occasion, -settings.fittingDaysBefore);
  const hallmarkFrom = addDays(fitting, -settings.hallmarkDays);
  const dueFromKarigar = addDays(hallmarkFrom, -settings.bufferDays);
  return { occasion, fitting, hallmarkFrom, dueFromKarigar };
}

export type RiskLevel = 'on_track' | 'watch' | 'late';

/** Late after the due date; "watch" inside the last few days if the piece is not reported done. */
export function riskFor(due: IsoDate, today: IsoDate, reportedDone: boolean, watchDays = 3): RiskLevel {
  if (reportedDone) return 'on_track';
  const left = daysBetween(today, due);
  if (left < 0) return 'late';
  if (left <= watchDays) return 'watch';
  return 'on_track';
}

/** Reminder ladder when a confirmation is not answered: text, then voice, then tell the owner. */
export const REMINDER_LADDER = [
  { afterHours: 2, action: 'text_reminder' },
  { afterHours: 6, action: 'voice_reminder' },
  { afterHours: 24, action: 'tell_owner' },
] as const;

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

function toUtc(date: IsoDate): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError(`Expected YYYY-MM-DD, got "${date}"`);
  return new Date(`${date}T00:00:00Z`);
}
