import { describe, expect, it } from 'vitest';
import { NOTICE_VERSION } from '../src/privacy.js';
import { sameNumber } from '../src/number-change.js';
import { confirmGate, grievanceClock, grievanceDueDate, guardianProblems, issueGate, optInStatus } from '../src/trust.js';

describe('guardian for a person under 18', () => {
  it('asks for nothing when the person is 18 or over', () => {
    expect(guardianProblems({ under18: false })).toEqual([]);
  });

  it("needs a guardian's name and their own number", () => {
    expect(guardianProblems({ under18: true })).toEqual(['GUARDIAN_NAME_NEEDED', 'GUARDIAN_NUMBER_NEEDED']);
    expect(guardianProblems({ under18: true, guardianName: 'Tapan', guardianWhatsapp: '+91 10000 00001', whatsapp: '911000000001' })).toEqual(['GUARDIAN_SAME_NUMBER']);
    expect(guardianProblems({ under18: true, guardianName: 'Tapan', guardianWhatsapp: '+911000000007', whatsapp: '+911000000006' })).toEqual([]);
  });

  it('blocks issuing gold and every confirmation until the guardian agrees', () => {
    const pending = { under18: true, guardianStatus: 'pending' as const, noticeVersion: NOTICE_VERSION };
    expect(issueGate(pending)).toMatchObject({ ok: false, code: 'GUARDIAN_PENDING' });
    expect(confirmGate(pending)).toMatchObject({ ok: false, code: 'GUARDIAN_PENDING' });
    expect(confirmGate({ ...pending, guardianStatus: 'refused' })).toMatchObject({ ok: false, code: 'GUARDIAN_REFUSED' });
    expect(confirmGate({ ...pending, guardianStatus: 'confirmed' })).toEqual({ ok: true });
    expect(issueGate({ under18: false, guardianStatus: null })).toEqual({ ok: true });
  });

  it('asks for the guardian before the notice', () => {
    expect(confirmGate({ under18: true, guardianStatus: 'pending', noticeVersion: null })).toMatchObject({ code: 'GUARDIAN_PENDING' });
  });
});

describe('privacy notice before the first confirmation', () => {
  it('needs the current version to have been read', () => {
    const adult = { under18: false, guardianStatus: null };
    expect(confirmGate({ ...adult, noticeVersion: null })).toMatchObject({ ok: false, code: 'NOTICE_NEEDED' });
    expect(confirmGate({ ...adult, noticeVersion: 'notice-2020-01-01' })).toMatchObject({ ok: false, code: 'NOTICE_NEEDED' });
    expect(confirmGate({ ...adult, noticeVersion: NOTICE_VERSION })).toEqual({ ok: true });
  });
});

describe('WhatsApp opt-in', () => {
  it('counts only for the number it was given on', () => {
    expect(optInStatus({ status: 'in', phone: '+911000000001' }, '91 1000000001')).toBe('in');
    expect(optInStatus({ status: 'in', phone: '+911000000001' }, '+911000000077')).toBe('none');
    expect(optInStatus({ status: 'out', phone: '+911000000001' }, '+911000000001')).toBe('out');
    expect(optInStatus({ status: null, phone: null }, '+911000000001')).toBe('none');
    expect(sameNumber(null, null)).toBe(false);
  });
});

describe('grievance clock', () => {
  it('gives the workshop 90 days to answer', () => {
    expect(grievanceDueDate('2026-11-30')).toBe('2027-02-28');
  });

  it('counts down, goes overdue, and stops when answered', () => {
    expect(grievanceClock({ dueDate: '2027-02-28', answeredOn: null, today: '2026-11-30' })).toEqual({ daysLeft: 90, overdue: false, state: 'open', answeredLate: false });
    expect(grievanceClock({ dueDate: '2027-02-28', answeredOn: null, today: '2027-03-02' })).toMatchObject({ daysLeft: -2, overdue: true, state: 'overdue' });
    expect(grievanceClock({ dueDate: '2027-02-28', answeredOn: '2026-12-10', today: '2027-05-01' })).toMatchObject({ state: 'answered', overdue: false, answeredLate: false });
    expect(grievanceClock({ dueDate: '2027-02-28', answeredOn: '2027-03-01', today: '2027-05-01' })).toMatchObject({ state: 'answered', answeredLate: true });
  });
});
