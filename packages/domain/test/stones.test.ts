import { describe, expect, it } from 'vitest';
import { formatCarats, hasStones, netGold, parseCarats, wastageFor } from '../src/stones.js';

describe('stones', () => {
  it('shows stone weight in carats, 1 ct = 200 mg', () => {
    expect(formatCarats(1_500)).toBe('7.50');
    expect(formatCarats(200)).toBe('1.00');
    expect(formatCarats(2)).toBe('0.01');
    expect(formatCarats(1)).toBe('0.01'); // half a hundredth rounds away from zero
    expect(formatCarats(0)).toBe('0.00');
  });

  it('turns carats typed at the counter into exact milligrams', () => {
    expect(parseCarats('7.50')).toBe(1_500);
    expect(parseCarats('7.5')).toBe(1_500);
    expect(parseCarats('12')).toBe(2_400);
    expect(parseCarats('0.01')).toBe(2);
    for (const bad of ['7.505', '7,5', '', 'x']) expect(() => parseCarats(bad)).toThrow(RangeError);
  });

  it('takes the stones out of the gross weight', () => {
    expect(netGold(51_100, 1_500)).toBe(49_600);
    expect(netGold(51_100)).toBe(51_100);
  });

  it('knows which work carries stones', () => {
    expect(hasStones('plain')).toBe(false);
    expect(hasStones('stone_set')).toBe(true);
    expect(hasStones('kundan')).toBe(true);
    expect(hasStones('enamel')).toBe(true);
  });

  it('uses the per-type wastage when the terms name one', () => {
    const terms = { wastageBp: 50, wastageByTypeBp: { stone_set: 250 } };
    expect(wastageFor(terms, 'stone_set')).toBe(250);
    expect(wastageFor(terms, 'kundan')).toBe(50);
    expect(wastageFor({ wastageBp: 50 }, 'plain')).toBe(50);
  });
});
