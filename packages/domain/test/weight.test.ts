import { describe, expect, it } from 'vitest';
import { fineMg, formatWeight, karatToPurity, parseScaleText, parseWeight } from '../src/weight.js';

describe('parseScaleText', () => {
  it('reads a three-decimal display with a unit and spaces', () => {
    expect(parseScaleText(' 62.000 g')).toEqual({ ok: true, mg: 62_000, text: '62.000' });
  });

  it('accepts a comma as the decimal mark', () => {
    expect(parseScaleText('62,120g')).toMatchObject({ ok: true, mg: 62_120 });
  });

  it('rejects a reading with the wrong number of decimals instead of guessing', () => {
    expect(parseScaleText('62.00')).toEqual({ ok: false, reason: 'wrong_decimals' });
    expect(parseScaleText('62.0001')).toEqual({ ok: false, reason: 'wrong_decimals' });
  });

  it('reads a two-decimal pocket scale', () => {
    expect(parseScaleText('12.34', { decimals: 2, capacityMg: 500_000 })).toEqual({ ok: true, mg: 12_340, text: '12.34' });
  });

  it('reports empty and unreadable text', () => {
    expect(parseScaleText('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseScaleText(null)).toEqual({ ok: false, reason: 'empty' });
    expect(parseScaleText('Err')).toEqual({ ok: false, reason: 'no_number' });
  });
});

describe('formatWeight and parseWeight', () => {
  it('round-trips three decimals', () => {
    for (const mg of [0, 1, 999, 1_000, 62_000, 1_842_600, 123_456]) {
      expect(parseWeight(formatWeight(mg))).toBe(mg);
    }
  });

  it('keeps the sign', () => {
    expect(formatWeight(-1_250)).toBe('-1.250');
    expect(parseWeight('-1.250')).toBe(-1_250);
  });

  it('refuses anything but exactly three decimals', () => {
    expect(() => parseWeight('62')).toThrow(RangeError);
    expect(() => parseWeight('62.0')).toThrow(RangeError);
    expect(() => parseWeight('62.0000')).toThrow(RangeError);
  });

  it('refuses fractional milligrams', () => {
    expect(() => formatWeight(1.5)).toThrow(RangeError);
  });
});

describe('fineMg', () => {
  it('computes 22K fine gold exactly when it divides', () => {
    expect(fineMg(62_000, karatToPurity(22))).toBe(56_792);
  });

  it('rounds to the nearest milligram, half away from zero', () => {
    expect(fineMg(50_120, 916)).toBe(45_910); // 45909.92
    expect(fineMg(1, 916)).toBe(1); // 0.916
    expect(fineMg(1, 500)).toBe(1); // 0.5 rounds up
    expect(fineMg(-1, 500)).toBe(-1);
  });

  it('rejects impossible purity', () => {
    expect(() => fineMg(1_000, 1_001)).toThrow(RangeError);
    expect(() => karatToPurity(21)).toThrow(RangeError);
  });
});
