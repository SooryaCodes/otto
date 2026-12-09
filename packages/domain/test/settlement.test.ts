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

describe('settle across metals and touch', () => {
  const gold = { lotId: 'L1', ref: 'L1', item: 'Chain', issuedMg: 40_000, pieceMg: 39_600, scrapMg: 300, issuedFineMg: 36_680, returnedFineMg: 36_481 };
  const silver = { lotId: 'S1', ref: 'S1', item: 'Anklets', issuedMg: 250_000, pieceMg: 247_000, scrapMg: 1_000, metal: 'silver' as const };

  it('keeps gold and silver wastage apart and adds only the money', () => {
    const s = settle([gold, silver], { labourPaisePerGram: 10_000, silverLabourPaisePerGram: 1_500, wastageBp: 50, wastageIsWage: false });
    expect(s.labourTotal).toBe(396_000 + 370_500);
    expect(s.silverLabourMissing).toBe(false);
    expect(s.byMetal.gold).toEqual({ savedMg: 100, overMg: 0, fineShortMg: 199 });
    expect(s.byMetal.silver).toEqual({ savedMg: 0, overMg: 750, fineShortMg: 0 });
    expect(s.savedMg).toBe(100);
    expect(s.overMg).toBe(0);
  });

  it('pays silver at the silver rate, never at the gold rate', () => {
    const s = settle([silver], { labourPaisePerGram: 30_000, silverLabourPaisePerGram: 2_000, wastageBp: 50, wastageIsWage: false });
    expect(s.lines[0]).toMatchObject({ metal: 'silver', labour: 494_000, labourRatePaise: 2_000, labourMissing: false });
  });

  it('settles silver with no labour, and says so, until a silver rate is agreed', () => {
    const s = settle([gold, silver], { labourPaisePerGram: 30_000, wastageBp: 50, wastageIsWage: false });
    expect(s.lines[1]).toMatchObject({ metal: 'silver', labour: 0, labourRatePaise: null, labourMissing: true });
    expect(s.lines[0]).toMatchObject({ metal: 'gold', labour: 1_188_000, labourMissing: false });
    expect(s.labourTotal).toBe(1_188_000);
    expect(s.silverLabourMissing).toBe(true);
  });

  it('uses the silver rate the lot was issued with over the current terms', () => {
    const s = settle([{ ...silver, labourPaisePerGram: 1_000 }], { labourPaisePerGram: 30_000, silverLabourPaisePerGram: 2_000, wastageBp: 50, wastageIsWage: false });
    expect(s.lines[0]).toMatchObject({ labour: 247_000, labourRatePaise: 1_000 });
  });

  it('reports fine gold short per line when the touch came back lower', () => {
    const s = settle([gold], { labourPaisePerGram: 0, wastageBp: 50, wastageIsWage: false });
    expect(s.lines[0]).toMatchObject({ metal: 'gold', fineShortMg: 199 });
  });
});
