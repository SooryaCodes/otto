import { describe, expect, it } from 'vitest';
import { awayDaysIn, awayImpact, awayLength, awayProblem, currentOrNextAway, finishAfterAway, firstWorkingDay, isAway, latestDue, replanForAway } from '../src/away.js';
import { DEFAULT_PLAN, planBack } from '../src/planner.js';

const trip = { from: '2026-12-08', to: '2026-12-11' };

describe('away periods', () => {
  it('counts both ends', () => {
    expect(awayLength(trip)).toBe(4);
    expect(isAway('2026-12-08', [trip])).toBe(true);
    expect(isAway('2026-12-11', [trip])).toBe(true);
    expect(isAway('2026-12-12', [trip])).toBe(false);
  });

  it('counts an overlapping day once', () => {
    expect(awayDaysIn('2026-12-01', '2026-12-31', [trip, { from: '2026-12-10', to: '2026-12-12' }])).toBe(5);
    expect(awayDaysIn('2026-12-10', '2026-12-09', [trip])).toBe(0);
  });

  it('refuses dates that cannot be right', () => {
    expect(awayProblem(trip, '2026-12-01')).toBeNull();
    expect(awayProblem({ from: '2026-12-11', to: '2026-12-08' }, '2026-12-01')).toBe('ends_before_start');
    expect(awayProblem({ from: '2026-12-01', to: '2027-06-01' }, '2026-12-01')).toBe('too_long');
    expect(awayProblem({ from: '2026-11-01', to: '2026-11-03' }, '2026-12-01')).toBe('in_the_past');
    expect(awayProblem({ from: '8 Dec', to: '2026-12-11' }, '2026-12-01')).toBe('bad_date');
  });

  it('finds the trip he is on or the next one', () => {
    const later = { from: '2027-01-20', to: '2027-01-25' };
    expect(currentOrNextAway([later, trip], '2026-12-01')).toEqual(trip);
    expect(currentOrNextAway([later, trip], '2026-12-09')).toEqual(trip);
    expect(currentOrNextAway([later, trip], '2026-12-12')).toEqual(later);
    expect(currentOrNextAway([trip], '2026-12-12')).toBeNull();
  });
});

describe('finishAfterAway', () => {
  it('moves the finish one day for each away day inside the work', () => {
    // Issued on the 1st with 14 working days (due the 15th), away four days from the 8th: done on the 19th.
    expect(finishAfterAway('2026-12-01', 14, [trip])).toBe('2026-12-19');
  });

  it('leaves the date alone when the trip is after the work', () => {
    expect(finishAfterAway('2026-12-01', 4, [trip])).toBe('2026-12-05');
  });

  it('runs on through a second trip the finish lands in', () => {
    const second = { from: '2026-12-17', to: '2026-12-18' };
    expect(finishAfterAway('2026-12-01', 14, [trip, second])).toBe('2026-12-21');
  });

  it('does not count the issue day', () => {
    expect(finishAfterAway('2026-12-08', 1, [{ from: '2026-12-08', to: '2026-12-08' }])).toBe('2026-12-09');
    expect(finishAfterAway('2026-12-08', 0, [trip])).toBe('2026-12-08');
  });

  it('finds the first day he is back', () => {
    expect(firstWorkingDay('2026-12-09', [trip])).toBe('2026-12-12');
    expect(firstWorkingDay('2026-12-05', [trip])).toBe('2026-12-05');
  });
});

describe('awayImpact', () => {
  const work = { start: '2026-12-01', workDays: 14, due: '2026-12-15' };

  it('flags a lot that now misses its due date, with the trip that causes it', () => {
    expect(awayImpact(work, '2026-12-03', [trip])).toEqual({ dueDate: '2026-12-15', projected: '2026-12-19', lateByDays: 4, away: trip });
  });

  it('counts days already spent away since the lot was issued', () => {
    expect(awayImpact(work, '2026-12-12', [trip])?.projected).toBe('2026-12-19');
  });

  it('settles once the due date is moved past the finish', () => {
    expect(awayImpact({ ...work, due: '2026-12-19' }, '2026-12-03', [trip])).toBeNull();
  });

  it('says nothing when the work still fits, or when the lot is already past due', () => {
    expect(awayImpact({ start: '2026-12-01', workDays: 4, due: '2026-12-05' }, '2026-12-02', [trip])).toBeNull();
    expect(awayImpact(work, '2026-12-16', [trip])).toBeNull();
    expect(awayImpact(work, '2026-12-03', [])).toBeNull();
  });
});

describe('replanForAway', () => {
  it('proposes the projected finish when there is no occasion', () => {
    expect(replanForAway({ projected: '2026-12-19' }, '2026-12-01', [trip], null)).toEqual({ newDueDate: '2026-12-19', shortByDays: 0 });
  });

  it('never goes past the last date the occasion allows, and says how short it is', () => {
    const occasion = '2027-01-10';
    const latest = latestDue(occasion);
    expect(planBack(occasion).hallmarkFrom).toBe('2026-12-27');
    expect(latest).toBe('2026-12-26');
    expect(replanForAway({ projected: '2026-12-29' }, '2026-12-01', [trip], occasion)).toEqual({ newDueDate: '2026-12-26', shortByDays: 3 });
    expect(replanForAway({ projected: '2026-12-20' }, '2026-12-01', [trip], occasion)).toEqual({ newDueDate: '2026-12-20', shortByDays: 0 });
  });

  it('uses the measured hallmarking days when the Planner has them', () => {
    const fast = { ...DEFAULT_PLAN, hallmarkDays: 1 };
    expect(latestDue('2027-01-10', fast)).toBe('2026-12-28');
    expect(replanForAway({ projected: '2026-12-29' }, '2026-12-01', [trip], '2027-01-10', fast)).toEqual({ newDueDate: '2026-12-28', shortByDays: 1 });
  });

  it('never lands on a day he is away', () => {
    const long = { from: '2026-12-20', to: '2026-12-30' };
    expect(replanForAway({ projected: '2027-01-03' }, '2026-12-01', [long], '2027-01-10')).toEqual({ newDueDate: '2026-12-19', shortByDays: 15 });
  });
});
