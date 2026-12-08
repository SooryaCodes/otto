import { describe, expect, it } from 'vitest';
import { billingMonth, chooseRoute, inServiceWindow, meterOf, milliToPaise, priceMessages, windowOpenFor, windowOpenUntil } from '../src/whatsapp.js';

const rates = { utilityPaisePer1000: 11_500, servicePaisePer1000: 11_500, serviceFreePerMonth: 3, gstBp: 1800 };

describe('24-hour service window', () => {
  it('is open for 24 hours after the last message from the person', () => {
    const now = new Date('2026-11-30T12:00:00Z');
    expect(inServiceWindow(new Date('2026-11-29T12:00:01Z'), now)).toBe(true);
    expect(inServiceWindow(new Date('2026-11-29T12:00:00Z'), now)).toBe(false);
    expect(inServiceWindow(null, now)).toBe(false);
    expect(windowOpenUntil('2026-11-30T10:00:00Z', now)?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });

  it('belongs to the number on file: a new or old number never shares it', () => {
    const now = new Date('2026-11-30T12:00:00Z');
    const wrote = new Date('2026-11-30T11:00:00Z');
    expect(windowOpenFor('+91 10000 00011', '+911000000011', wrote, now)).toBe(true);
    // He wrote from 0011 an hour ago; 0021 (the number being proposed) never wrote in.
    expect(windowOpenFor('+911000000021', '+911000000011', wrote, now)).toBe(false);
    expect(windowOpenFor(null, '+911000000011', wrote, now)).toBe(false);
    expect(windowOpenFor('+911000000011', '+911000000011', null, now)).toBe(false);
  });
});

describe('route for a message', () => {
  it('sends free-form inside the window, a template outside it only with opt-in, else the link', () => {
    const base = { hasNumber: true, inWindow: false, optedIn: false, hasTemplate: true };
    expect(chooseRoute({ ...base, inWindow: true })).toEqual({ route: 'session', category: 'service', reason: 'IN_WINDOW' });
    expect(chooseRoute({ ...base, optedIn: true })).toEqual({ route: 'template', category: 'utility', reason: 'OPTED_IN' });
    expect(chooseRoute(base)).toEqual({ route: 'link_only', category: null, reason: 'NO_OPT_IN' });
    expect(chooseRoute({ ...base, hasNumber: false, optedIn: true })).toMatchObject({ route: 'link_only', reason: 'NO_NUMBER' });
  });

  it('never starts a conversation with a reply that has no template', () => {
    expect(chooseRoute({ hasNumber: true, inWindow: false, optedIn: true, hasTemplate: false })).toEqual({ route: 'skip', category: null, reason: 'WINDOW_CLOSED' });
    expect(chooseRoute({ hasNumber: true, inWindow: true, optedIn: false, hasTemplate: false })).toMatchObject({ route: 'session' });
  });
});

describe('message cost meter', () => {
  it('charges every utility template and service replies only after the free allowance each month', () => {
    const msgs = [
      { id: 'a', category: 'service' as const, at: '2026-11-01T10:00:00Z' },
      { id: 'b', category: 'utility' as const, at: '2026-11-01T09:00:00Z' },
      { id: 'c', category: 'service' as const, at: '2026-11-02T10:00:00Z' },
      { id: 'd', category: 'service' as const, at: '2026-11-03T10:00:00Z' },
      { id: 'e', category: 'service' as const, at: '2026-11-04T10:00:00Z' },
      { id: 'f', category: 'service' as const, at: '2026-12-01T00:00:00Z' },
    ];
    const priced = priceMessages(msgs, rates);
    expect(priced.map((p) => [p.id, p.costMilliPaise, p.free])).toEqual([
      ['b', 11_500, false],
      ['a', 0, true],
      ['c', 0, true],
      ['d', 0, true],
      ['e', 11_500, false],
      ['f', 0, true],
    ]);
    const nov = meterOf(priced.filter((p) => p.month === '2026-11'), rates.gstBp);
    expect(nov).toEqual({ utility: { count: 1, costPaise: 12 }, service: { count: 4, freeCount: 3, chargedCount: 1, costPaise: 12 }, totalPaise: 23, totalWithGstPaise: 27 });
  });

  it('rounds once, at the end, in integers', () => {
    expect(milliToPaise(11_500)).toBe(12);
    expect(milliToPaise(11_499)).toBe(11);
    const three = priceMessages(['x', 'y', 'z'].map((id) => ({ id, category: 'utility' as const, at: '2026-11-01T00:00:00Z' })), rates);
    expect(meterOf(three, 1800)).toMatchObject({ totalPaise: 35, totalWithGstPaise: 41 });
    expect(Number.isInteger(meterOf(three, 1800).totalWithGstPaise)).toBe(true);
  });

  it('bills in calendar months', () => {
    expect(billingMonth('2026-11-30T23:59:59Z')).toBe('2026-11');
    expect(billingMonth(new Date('2026-12-01T00:00:00Z'))).toBe('2026-12');
  });
});
