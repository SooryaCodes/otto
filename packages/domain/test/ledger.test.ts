import { describe, expect, it } from 'vitest';
import { type LockedWeighing, balancesByParty, judgeLoss, lotLoss, metalsIn } from '../src/ledger.js';

const issue = (partyId: string, lotId: string, grossMg: number): LockedWeighing => ({ partyId, lotId, direction: 'issue', grossMg, scrapMg: 0, purityPpt: 916 });
const ret = (partyId: string, lotId: string, grossMg: number, scrapMg: number): LockedWeighing => ({ partyId, lotId, direction: 'return', grossMg, scrapMg, purityPpt: 916 });

describe('lotLoss', () => {
  it('keeps issued = piece + scrap + loss to the milligram', () => {
    const loss = lotLoss([issue('k1', 'L1', 62_000), ret('k1', 'L1', 59_650, 1_820)]);
    expect(loss).toMatchObject({ issuedMg: 62_000, pieceMg: 59_650, scrapMg: 1_820, lossMg: 530, lossBp: 85, grossMg: 59_650, stoneMg: 0 });
    expect(loss.pieceMg + loss.scrapMg + loss.lossMg).toBe(loss.issuedMg);
  });

  it('handles a lot returned in parts', () => {
    const loss = lotLoss([issue('k1', 'L1', 100_000), ret('k1', 'L1', 40_000, 300), ret('k1', 'L1', 59_000, 400)]);
    expect(loss.lossMg).toBe(300);
    expect(loss.lossBp).toBe(30);
  });

  it('reports zero loss for nothing issued', () => {
    expect(lotLoss([]).lossBp).toBe(0);
  });
});

describe('judgeLoss', () => {
  const at = (lossBp: number) => ({ lossMg: lossBp * 10, lossBp });

  it('sorts a loss against the agreed wastage', () => {
    expect(judgeLoss(at(30), 50)).toBe('within_terms');
    expect(judgeLoss(at(45), 50)).toBe('near_limit');
    expect(judgeLoss(at(50), 50)).toBe('near_limit');
    expect(judgeLoss(at(51), 50)).toBe('over_terms');
  });

  it('flags a gain separately (more came back than went out)', () => {
    expect(judgeLoss({ lossMg: -10, lossBp: -100 }, 50)).toBe('gain');
  });
});

describe('balancesByParty', () => {
  it('computes fine gold held per karigar from locked weighings only', () => {
    const balances = balancesByParty([
      issue('ravi', 'L1', 62_000),
      issue('manoj', 'L2', 50_000),
      ret('ravi', 'L1', 59_650, 1_820),
    ]);
    const ravi = balances.get('ravi');
    expect(ravi?.issuedFineMg).toBe(56_792);
    expect(ravi?.returnedFineMg).toBe(56_307); // (59650 + 1820) x 0.916 = 56306.52
    expect(ravi?.heldFineMg).toBe(485);
    expect(balances.get('manoj')?.heldFineMg).toBe(45_800);
  });

  it('counts a closed lot\'s loss as lost, not as gold he still holds', () => {
    const closed = (w: LockedWeighing): LockedWeighing => ({ ...w, lotClosed: true });
    const ravi = balancesByParty([
      // L1 is closed: 0.485 g fine went in making and was judged at close.
      closed(issue('ravi', 'L1', 62_000)),
      closed(ret('ravi', 'L1', 59_650, 1_820)),
      // L2 is still open: all of it is with him.
      issue('ravi', 'L2', 10_000),
    ]).get('ravi');
    expect(ravi).toMatchObject({ issuedFineMg: 65_952, returnedFineMg: 56_307, lostFineMg: 485, heldFineMg: 9_160 });
    expect(ravi!.issuedFineMg - ravi!.returnedFineMg - ravi!.lostFineMg).toBe(ravi!.heldFineMg);
  });
});

describe('touch on every weighing', () => {
  const w = (over: Partial<LockedWeighing>): LockedWeighing => ({ partyId: 'k1', lotId: 'L1', direction: 'issue', grossMg: 0, scrapMg: 0, purityPpt: 916, ...over });

  it('works fine gold out from each weighing\'s own touch, rounded once per weighing', () => {
    // 99.780 g at 91.70 touch = 91.498 g fine (91498.26 rounds down).
    const b = balancesByParty([w({ grossMg: 99_780, touchBp: 9170 })]).get('k1');
    expect(b?.issuedFineMg).toBe(91_498);
  });

  it('falls back to the lot purity when a weighing has no touch', () => {
    const withTouch = balancesByParty([w({ grossMg: 62_000, touchBp: 9160 })]).get('k1');
    const without = balancesByParty([w({ grossMg: 62_000 })]).get('k1');
    expect(withTouch?.issuedFineMg).toBe(without?.issuedFineMg);
    expect(without?.issuedFineMg).toBe(56_792);
  });

  it('shows a touch shortfall as fine gold still held, even when the weight is all back', () => {
    const ws = [w({ grossMg: 40_000, touchBp: 9170 }), w({ direction: 'return', grossMg: 39_700, touchBp: 9120 }), w({ direction: 'return', scrapMg: 300, touchBp: 9170 })];
    const loss = lotLoss(ws);
    expect(loss.lossMg).toBe(0);
    expect(loss.issuedFineMg).toBe(36_680);
    expect(loss.returnedFineMg).toBe(36_206 + 275); // 39700 x 0.9120 = 36206.4; 300 x 0.9170 = 275.1
    expect(loss.lossFineMg).toBe(199);
    expect(balancesByParty(ws).get('k1')?.heldFineMg).toBe(199);
  });
});

describe('stones', () => {
  const w = (over: Partial<LockedWeighing>): LockedWeighing => ({ partyId: 'k1', lotId: 'L1', direction: 'issue', grossMg: 0, scrapMg: 0, purityPpt: 916, ...over });

  it('keeps issued gold = net pieces + scrap + loss when the pieces carry stones', () => {
    const loss = lotLoss([w({ grossMg: 50_120 }), w({ direction: 'return', grossMg: 51_100, stoneMg: 1_500 }), w({ direction: 'return', scrapMg: 380 })]);
    expect(loss).toMatchObject({ issuedMg: 50_120, grossMg: 51_100, stoneMg: 1_500, pieceMg: 49_600, scrapMg: 380, lossMg: 140 });
    expect(loss.pieceMg + loss.scrapMg + loss.lossMg).toBe(loss.issuedMg);
  });

  it('never counts stone weight as gold held', () => {
    const b = balancesByParty([w({ grossMg: 50_000 }), w({ direction: 'return', grossMg: 51_500, stoneMg: 1_500 })]).get('k1');
    expect(b?.heldFineMg).toBe(0);
  });
});

describe('metals kept apart', () => {
  it('never adds silver into a gold balance', () => {
    const ws: LockedWeighing[] = [
      { partyId: 'k1', lotId: 'G1', direction: 'issue', grossMg: 10_000, scrapMg: 0, purityPpt: 916 },
      { partyId: 'k1', lotId: 'S1', direction: 'issue', grossMg: 250_000, scrapMg: 0, purityPpt: 925, metal: 'silver' },
    ];
    expect(balancesByParty(ws).get('k1')?.heldFineMg).toBe(9_160);
    expect(balancesByParty(ws, 'silver').get('k1')?.heldFineMg).toBe(231_250);
    expect(metalsIn(ws)).toEqual(['gold', 'silver']);
  });
});
