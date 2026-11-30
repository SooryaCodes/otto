import { describe, expect, it } from 'vitest';
import { decideNumberChange, planNumberChange, sameNumber } from '../src/number-change.js';

describe('number changes', () => {
  const pending = { status: 'pending' as const, fromNumber: '+911000000001' };

  it('compares numbers by their digits only', () => {
    expect(sameNumber('+91 10000 00001', '911000000001')).toBe(true);
    expect(sameNumber('+911000000001', '+911000000002')).toBe(false);
    expect(sameNumber(null, '')).toBe(false);
  });

  it('sets a first number at once and waits for him on a real change', () => {
    expect(planNumberChange(null, '+911000000007')).toBe('first');
    expect(planNumberChange('+911000000001', '+91 10000 00001')).toBe('same');
    expect(planNumberChange('+911000000001', '+911000000007')).toBe('confirm');
    expect(planNumberChange('+911000000001', null)).toBe('confirm');
  });

  it('takes a tap only from the old number', () => {
    expect(decideNumberChange(pending, { via: 'whatsapp', decision: 'ok', fromNumber: '911000000001' })).toEqual({ ok: true, status: 'confirmed', applies: true });
    expect(decideNumberChange(pending, { via: 'whatsapp', decision: 'ok', fromNumber: '911000000007' })).toEqual({ ok: false, code: 'WRONG_NUMBER' });
  });

  it('takes the bench only with his PIN', () => {
    expect(decideNumberChange(pending, { via: 'bench', decision: 'ok', pinOk: true })).toMatchObject({ ok: true, status: 'confirmed' });
    expect(decideNumberChange(pending, { via: 'bench', decision: 'ok', pinOk: false })).toEqual({ ok: false, code: 'BAD_PIN' });
  });

  it('keeps the old number when he says Problem', () => {
    expect(decideNumberChange(pending, { via: 'whatsapp', decision: 'problem', fromNumber: '911000000001' })).toEqual({ ok: true, status: 'refused', applies: false });
  });

  it('lets the owner force it only with a written reason', () => {
    expect(decideNumberChange(pending, { via: 'forced', reason: 'lost' })).toEqual({ ok: false, code: 'REASON_TOO_SHORT' });
    expect(decideNumberChange(pending, { via: 'forced', reason: 'Old phone lost on the train, he came in person' })).toEqual({ ok: true, status: 'forced', applies: true });
  });

  it('decides a change only once', () => {
    expect(decideNumberChange({ ...pending, status: 'confirmed' }, { via: 'forced', reason: 'Old phone lost on the train' })).toEqual({ ok: false, code: 'NOT_PENDING' });
  });
});
