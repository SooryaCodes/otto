import { describe, expect, it } from 'vitest';
import { centreKey, centreName, hallmarkAllowance, medianInt, minutesToPlanDays, tripMinutes, turnaround } from '../src/turnaround.js';

const trip = (sent: string, hours: number | null) => ({
  sentAt: `${sent}T10:00:00+05:30`,
  receivedAt: hours == null ? null : new Date(Date.parse(`${sent}T10:00:00+05:30`) + hours * 3_600_000).toISOString(),
});

describe('tripMinutes', () => {
  it('counts whole minutes across offsets', () => {
    expect(tripMinutes('2026-12-01T10:00:00+05:30', '2026-12-02T04:30:00Z')).toBe(1440);
  });

  it('refuses a trip that came back before it went', () => {
    expect(() => tripMinutes('2026-12-02T10:00:00Z', '2026-12-01T10:00:00Z')).toThrow(RangeError);
    expect(() => tripMinutes('yesterday', '2026-12-01T10:00:00Z')).toThrow(RangeError);
  });
});

describe('medianInt', () => {
  it('takes the middle value, and the lower whole mean of two', () => {
    expect(medianInt([300, 100, 200])).toBe(200);
    expect(medianInt([100, 200, 301, 400])).toBe(250);
    expect(medianInt([1, 2])).toBe(1);
  });
});

describe('minutesToPlanDays', () => {
  it('counts any part of a day as a day', () => {
    expect(minutesToPlanDays(0)).toBe(1);
    expect(minutesToPlanDays(240)).toBe(1);
    expect(minutesToPlanDays(1440)).toBe(1);
    expect(minutesToPlanDays(1441)).toBe(2);
    expect(minutesToPlanDays(30 * 60)).toBe(2);
  });
});

describe('turnaround', () => {
  it('is not measured until three trips are back', () => {
    const two = [trip('2026-11-02', 30), trip('2026-11-09', 26)];
    expect(turnaround(two)).toEqual({ trips: 2, medianMinutes: 28 * 60, days: 2, measured: false });
    expect(hallmarkAllowance(turnaround(two))).toEqual({ days: 3, source: 'default' });
    const three = [...two, trip('2026-11-16', 20)];
    expect(turnaround(three)).toEqual({ trips: 3, medianMinutes: 26 * 60, days: 2, measured: true });
    expect(hallmarkAllowance(turnaround(three))).toEqual({ days: 2, source: 'measured' });
  });

  it('ignores trips still at the centre', () => {
    const t = turnaround([trip('2026-11-02', 30), trip('2026-11-09', null), trip('2026-11-16', null)]);
    expect(t.trips).toBe(1);
    expect(t.measured).toBe(false);
  });

  it('uses only the most recent trips, so a centre that got slower shows it', () => {
    const old = Array.from({ length: 10 }, (_, i) => trip(`2026-09-${String(i + 1).padStart(2, '0')}`, 24));
    const recent = Array.from({ length: 10 }, (_, i) => trip(`2026-11-${String(i + 1).padStart(2, '0')}`, 5 * 24));
    const t = turnaround([...old, ...recent]);
    expect(t.trips).toBe(10);
    expect(t.days).toBe(5);
  });

  it('falls back to the fixed allowance with no trips at all', () => {
    expect(turnaround([])).toEqual({ trips: 0, medianMinutes: null, days: null, measured: false });
    expect(hallmarkAllowance(null, 4)).toEqual({ days: 4, source: 'default' });
  });
});

describe('centre names', () => {
  it('treats spellings that differ only in case and spaces as one centre', () => {
    expect(centreName('  Sample   Hallmarking Centre ')).toBe('Sample Hallmarking Centre');
    expect(centreKey('sample hallmarking  centre')).toBe(centreKey('Sample Hallmarking Centre'));
  });
});
