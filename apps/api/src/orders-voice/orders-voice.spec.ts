import { describe, expect, it } from 'vitest';
import { todayWithWeekday } from './orders-voice.js';

describe('todayWithWeekday', () => {
  it('names the weekday of the India calendar day', () => {
    expect(todayWithWeekday(new Date('2026-12-16T06:00:00Z'))).toBe('Wednesday, 2026-12-16');
  });

  it('rolls to the next day after midnight IST, before midnight UTC', () => {
    // 20:00 UTC on Friday is 01:30 IST on Saturday.
    expect(todayWithWeekday(new Date('2026-12-18T20:00:00Z'))).toBe('Saturday, 2026-12-19');
  });
});
