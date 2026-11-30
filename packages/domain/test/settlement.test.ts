import { describe, expect, it } from 'vitest';
import { settle } from '../src/settlement.js';

describe('settle', () => {
  const lot = { lotId: 'L1', ref: 'L1', item: 'Bangles', issuedMg: 100_000, pieceMg: 98_500, scrapMg: 1_200 };

  it('pays labour on the returned piece and measures wastage against the allowance', () => {
    const s = settle([lot], { labourPaisePerGram: 20_000, wastageBp: 50, wastageIsWage: false });
    expect(s.lines[0]).toMatchObject({ labour: 1_970_000, lossMg: 300, allowedMg: 500, savedMg: 200 });
    expect(s).toMatchObject({ labourTotal: 1_970_000, savedMg: 200, overMg: 0 });
  });

  it('reports wastage over the allowance separately, never netting it against savings', () => {
    const over = { ...lot, lotId: 'L2', ref: 'L2', pieceMg: 98_000, scrapMg: 1_000 };
    const s = settle([lot, over], { labourPaisePerGram: 0, wastageBp: 50, wastageIsWage: true });
    expect(s.savedMg).toBe(200);
    expect(s.overMg).toBe(500);
    expect(s.wastageIsWage).toBe(true);
  });

  it('uses the terms agreed when each lot was issued, not today\'s', () => {
    const earlier = { ...lot, lotId: 'L3', ref: 'L3', wastageBp: 100, labourPaisePerGram: 10_000 };
    const s = settle([earlier, lot], { labourPaisePerGram: 20_000, wastageBp: 50, wastageIsWage: false });
    expect(s.lines[0]).toMatchObject({ labour: 985_000, allowedMg: 1_000, savedMg: 700 });
    expect(s.lines[1]).toMatchObject({ labour: 1_970_000, allowedMg: 500, savedMg: 200 });
  });
});
