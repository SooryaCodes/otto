import { describe, expect, it } from 'vitest';
import { type LockedWeighing, balancesByParty, judgeLoss, lotLoss } from '../src/ledger.js';

const issue = (partyId: string, lotId: string, grossMg: number): LockedWeighing => ({ partyId, lotId, direction: 'issue', grossMg, scrapMg: 0, purityPpt: 916 });
const ret = (partyId: string, lotId: string, grossMg: number, scrapMg: number): LockedWeighing => ({ partyId, lotId, direction: 'return', grossMg, scrapMg, purityPpt: 916 });

describe('lotLoss', () => {
  it('keeps issued = piece + scrap + loss to the milligram', () => {
    const loss = lotLoss([issue('k1', 'L1', 62_000), ret('k1', 'L1', 59_650, 1_820)]);
    expect(loss).toEqual({ issuedMg: 62_000, pieceMg: 59_650, scrapMg: 1_820, lossMg: 530, lossBp: 85 });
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
  const at = (lossBp: number) => ({ issuedMg: 100_000, pieceMg: 0, scrapMg: 0, lossMg: lossBp * 10, lossBp });

  it('sorts a loss against the agreed wastage', () => {
    expect(judgeLoss(at(30), 50)).toBe('within_terms');
    expect(judgeLoss(at(45), 50)).toBe('near_limit');
    expect(judgeLoss(at(50), 50)).toBe('near_limit');
    expect(judgeLoss(at(51), 50)).toBe('over_terms');
  });

  it('flags a gain separately (more came back than went out)', () => {
    expect(judgeLoss({ issuedMg: 1_000, pieceMg: 1_010, scrapMg: 0, lossMg: -10, lossBp: -100 }, 50)).toBe('gain');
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
});
