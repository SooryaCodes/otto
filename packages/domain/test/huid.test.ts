import { describe, expect, it } from 'vitest';
import { canMoveHuid, checkHuid, isHuidSellable, nextHuidStatuses, normaliseHuid } from '../src/huid.js';

describe('checkHuid', () => {
  it('accepts six letters and digits, upper-cased', () => {
    expect(checkHuid('ab12cd')).toEqual({ ok: true, huid: 'AB12CD' });
    expect(checkHuid('9X7K2M')).toEqual({ ok: true, huid: '9X7K2M' });
  });

  it('drops the spaces and dashes people type between groups', () => {
    expect(normaliseHuid(' AB 12-CD ')).toBe('AB12CD');
    expect(checkHuid(' AB 12-CD ')).toEqual({ ok: true, huid: 'AB12CD' });
  });

  it('rejects anything that is not exactly six characters', () => {
    expect(checkHuid('')).toEqual({ ok: false, reason: 'empty' });
    expect(checkHuid(null)).toEqual({ ok: false, reason: 'empty' });
    expect(checkHuid('AB12C')).toEqual({ ok: false, reason: 'length' });
    expect(checkHuid('AB12CDE')).toEqual({ ok: false, reason: 'length' });
  });

  it('rejects symbols and letters outside A to Z', () => {
    expect(checkHuid('AB12C!')).toEqual({ ok: false, reason: 'characters' });
    expect(checkHuid('AB12CÉ')).toEqual({ ok: false, reason: 'characters' });
  });
});

describe('HUID status', () => {
  it('follows the BIS HUID Transfer states: sold, melted, returned', () => {
    expect(canMoveHuid('in_stock', 'sold')).toBe(true);
    expect(canMoveHuid('in_stock', 'melted')).toBe(true);
    expect(canMoveHuid('sold', 'returned')).toBe(true);
    expect(canMoveHuid('returned', 'sold')).toBe(true);
    expect(canMoveHuid('returned', 'melted')).toBe(true);
  });

  it('keeps melted final and stops a sold piece being melted before it comes back', () => {
    expect(nextHuidStatuses('melted')).toEqual([]);
    expect(canMoveHuid('sold', 'melted')).toBe(false);
    expect(canMoveHuid('in_stock', 'returned')).toBe(false);
    expect(canMoveHuid('in_stock', 'in_stock')).toBe(false);
  });

  it('sells only what is with us', () => {
    expect(isHuidSellable('in_stock')).toBe(true);
    expect(isHuidSellable('returned')).toBe(true);
    expect(isHuidSellable('sold')).toBe(false);
    expect(isHuidSellable('melted')).toBe(false);
  });
});
