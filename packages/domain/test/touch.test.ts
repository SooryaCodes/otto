import { describe, expect, it } from 'vitest';
import { averageTouch, creditTouch, fineFromTouch, formatTouch, judgeTouch, parseTouch, pptToTouch } from '../src/touch.js';
import { fineMg } from '../src/weight.js';

describe('touch', () => {
  it('reads and writes touch to two decimals', () => {
    expect(parseTouch('91.70')).toBe(9170);
    expect(parseTouch('91.7')).toBe(9170);
    expect(parseTouch('92')).toBe(9200);
    expect(parseTouch(' 99.99 ')).toBe(9999);
    expect(formatTouch(9170)).toBe('91.70');
    expect(formatTouch(9205)).toBe('92.05');
    expect(formatTouch(10_000)).toBe('100.00');
  });

  it('rejects anything it would have to guess', () => {
    for (const bad of ['91.705', '91,70', 'abc', '', '100.01', '0', '-91.70', '1000']) expect(() => parseTouch(bad)).toThrow(RangeError);
  });

  it('uses one rounding rule: nearest milligram, half away from zero', () => {
    expect(fineFromTouch(99_780, 9170)).toBe(91_498);
    expect(fineFromTouch(1, 5000)).toBe(1); // 0.5 mg rounds away from zero
    expect(fineFromTouch(-1, 5000)).toBe(-1);
    expect(fineFromTouch(3, 1000)).toBe(0); // 0.3 mg
  });

  it('agrees with the parts-per-thousand rule for a lot purity', () => {
    for (const mg of [62_000, 59_650 + 1_820, 1, 333, 99_780]) expect(fineFromTouch(mg, pptToTouch(916))).toBe(fineMg(mg, 916));
  });

  it('averages the touch given out by weight', () => {
    expect(averageTouch([{ weightMg: 90_000, touchBp: 9170 }, { weightMg: 10_000, touchBp: 9160 }])).toBe(9169);
    expect(averageTouch([])).toBeNull();
  });

  it('flags a return below the touch given out by more than the tolerance', () => {
    expect(judgeTouch(9170, 9170, 40)).toBe('same');
    expect(judgeTouch(9170, 9140, 40)).toBe('within_tolerance');
    expect(judgeTouch(9170, 9130, 40)).toBe('within_tolerance');
    expect(judgeTouch(9170, 9120, 40)).toBe('below_tolerance');
    expect(judgeTouch(9170, 9200, 40)).toBe('higher');
  });

  it('credits a return at the agreed touch when the settlement is touch-based', () => {
    expect(creditTouch(9120, 9170, 9200)).toBe(9200);
    expect(creditTouch(9120, 9170, null)).toBe(9120);
    expect(creditTouch(null, 9170)).toBe(9170);
  });
});
