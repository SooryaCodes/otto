import { describe, expect, it } from 'vitest';
import { type OpenItem, itemSubject, resolution } from '../src/needs-you.js';

const withheld = (id: string, purpose: string, recipient: 'self' | 'guardian' = 'self', extra: Record<string, unknown> = {}): OpenItem => ({
  kind: 'alert',
  partyId: 'pty_1',
  data: { key: `withheld:${id}:${recipient}:${purpose}`, purpose, link: 'https://otto.example/c/x', recipient, ...extra },
});

describe('itemSubject', () => {
  it('reads the subject from the data, or from the key of an older item', () => {
    expect(itemSubject(withheld('wgh_1', 'confirm_weighing'))).toEqual({ role: 'answer', purpose: 'confirm_weighing', recipient: 'self', ids: ['wgh_1'] });
    expect(itemSubject({ kind: 'alert', data: { key: 'wgh_2:tell_owner', weighingId: 'wgh_2' } })).toMatchObject({ role: 'answer', ids: ['wgh_2'] });
    expect(itemSubject({ kind: 'alert', data: { key: 'touch:wgh_3' } })).toMatchObject({ role: 'touch', ids: ['wgh_3'] });
    expect(itemSubject({ kind: 'replan', lotId: 'lot_1', data: { key: 'replan:lot_1:2026-12-10' } })).toMatchObject({ role: 'plan', ids: ['lot_1'] });
    expect(itemSubject({ kind: 'alert', data: { key: 'money-dispute:mny_1', moneyId: 'mny_1' } })).toMatchObject({ role: 'other' });
  });
});

describe('resolution', () => {
  it('resolves "give him this link" once he answers the weight, either way', () => {
    const item = withheld('wgh_1', 'confirm_weighing');
    expect(resolution(item, { subject: 'weighing', id: 'wgh_1', outcome: 'locked' })).toBe('Confirmed by both sides. The weight is locked.');
    expect(resolution(item, { subject: 'weighing', id: 'wgh_1', outcome: 'disputed' })).toBe('A problem was raised. A dispute is open.');
    expect(resolution(item, { subject: 'weighing', id: 'wgh_9', outcome: 'locked' })).toBeNull();
    expect(resolution({ kind: 'alert', data: { key: 'wgh_1:tell_owner', weighingId: 'wgh_1' } }, { subject: 'weighing', id: 'wgh_1', outcome: 'locked' })).not.toBeNull();
  });

  it('resolves money and payments he was never sent once he signs them', () => {
    const item = withheld('mny_1', 'confirm_money', 'self', { subject: 'mny_1' });
    expect(resolution(item, { subject: 'money', id: 'mny_1', outcome: 'locked' })).toBe('He confirmed he got the money. It is locked.');
    expect(resolution(item, { subject: 'weighing', id: 'mny_1', outcome: 'locked' })).toBeNull();
  });

  it('keeps an alert about money he disputed: the owner still has to record the right amount', () => {
    expect(resolution({ kind: 'alert', data: { key: 'money-dispute:mny_1', moneyId: 'mny_1' } }, { subject: 'money', id: 'mny_1', outcome: 'disputed' })).toBeNull();
  });

  it('keeps a touch alert through the dispute and resolves it when the dispute closes or the return locks', () => {
    const touch: OpenItem = { kind: 'alert', data: { key: 'touch:wgh_5', weighingId: 'wgh_5' } };
    expect(resolution(touch, { subject: 'weighing', id: 'wgh_5', outcome: 'disputed' })).toBeNull();
    expect(resolution(touch, { subject: 'dispute', id: 'dsp_1', weighingId: 'wgh_5', outcome: 'closed' })).toBe('The dispute is closed.');
    expect(resolution(touch, { subject: 'weighing', id: 'wgh_5', outcome: 'locked' })).not.toBeNull();
  });

  it('resolves away dates, number changes and settlements he was not sent once he decides them', () => {
    expect(resolution(withheld('awy_1', 'away_proposed', 'self', { subject: 'awy_1' }), { subject: 'away', id: 'awy_1', outcome: 'confirmed' })).toBe('He confirmed the away dates.');
    expect(resolution(withheld('awy_1', 'away_proposed', 'self', { subject: 'awy_1' }), { subject: 'away', id: 'awy_1', outcome: 'cancelled' })).toBe('The away dates were taken off.');
    expect(resolution(withheld('num_1', 'number_change_ask', 'self', { subject: 'num_1' }), { subject: 'number_change', id: 'num_1', outcome: 'refused' })).toBe('He said Problem. His number stays as it was.');
    expect(resolution(withheld('stl_1', 'settlement_ready', 'self', { subject: 'stl_1' }), { subject: 'settlement', id: 'stl_1', outcome: 'approved' })).toBe('He approved the settlement.');
  });

  it("resolves a guardian alert when that minor's guardian answers, not anyone else's", () => {
    const g = withheld('pty_1', 'guardian_consent', 'guardian');
    expect(resolution(g, { subject: 'guardian', id: 'pty_1', outcome: 'confirmed' })).toBe('The guardian agreed.');
    expect(resolution(g, { subject: 'guardian', id: 'pty_2', outcome: 'confirmed' })).toBeNull();
    // His own messages are not answered by his guardian.
    expect(resolution(withheld('pty_1', 'confirm_money'), { subject: 'guardian', id: 'pty_1', outcome: 'confirmed' })).toBeNull();
  });

  it("resolves a complaint's alert once it is answered, and a lot's re-plan once the lot closes", () => {
    expect(resolution({ kind: 'alert', data: { key: 'grievance:grv_1', grievanceId: 'grv_1' } }, { subject: 'grievance', id: 'grv_1', outcome: 'answered' })).toBe('The complaint was answered.');
    expect(resolution({ kind: 'replan', lotId: 'lot_1', data: { key: 'replan:lot_1:2026-12-10' } }, { subject: 'lot', id: 'lot_1', outcome: 'closed' })).toBe('The lot is closed.');
    expect(resolution({ kind: 'labour_bill', lotId: 'lot_1', data: { key: 'bill:lot_1' } }, { subject: 'lot', id: 'lot_1', outcome: 'closed' })).toBeNull();
  });
});
