import { describe, expect, it } from 'vitest';
import { checkMoneyEntry, checkPayment, confirmStep, MAX_ENTRY_PAISE, moneyLineText, netMoney, parseRupees, settlementPaid } from '../src/money.js';
import { settle } from '../src/settlement.js';

describe('confirmStep', () => {
  it('locks on OK and disputes on Problem, only while pending', () => {
    expect(confirmStep('pending', 'ok')).toEqual({ status: 'locked', changed: true });
    expect(confirmStep('pending', 'problem')).toEqual({ status: 'disputed', changed: true });
  });

  it('leaves a decided entry as it is when a second answer arrives', () => {
    expect(confirmStep('locked', 'problem')).toEqual({ status: 'locked', changed: false });
    expect(confirmStep('disputed', 'ok')).toEqual({ status: 'disputed', changed: false });
  });
});

describe('checkMoneyEntry', () => {
  const today = '2026-11-30';

  it('accepts an advance in whole paise dated today or earlier', () => {
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: 200_000, date: today }, today)).toEqual([]);
    expect(checkMoneyEntry({ kind: 'part_payment', amountPaise: 1, date: '2026-02-28' }, today)).toEqual([]);
  });

  it('refuses fractions of a paisa, zero, negatives and huge amounts', () => {
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: 100.5, date: today }, today)).toEqual(['AMOUNT_NOT_WHOLE_PAISE']);
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: 0, date: today }, today)).toEqual(['AMOUNT_NOT_POSITIVE']);
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: -500, date: today }, today)).toEqual(['AMOUNT_NOT_POSITIVE']);
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: MAX_ENTRY_PAISE + 1, date: today }, today)).toEqual(['AMOUNT_TOO_LARGE']);
  });

  it('refuses unknown kinds, impossible dates and dates after today', () => {
    expect(checkMoneyEntry({ kind: 'gift', amountPaise: 100, date: today }, today)).toEqual(['UNKNOWN_KIND']);
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: 100, date: '2026-02-30' }, today)).toEqual(['BAD_DATE']);
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: 100, date: '30-11-2026' }, today)).toEqual(['BAD_DATE']);
    expect(checkMoneyEntry({ kind: 'advance', amountPaise: 100, date: '2026-12-01' }, today)).toEqual(['DATE_IN_FUTURE']);
  });
});

describe('parseRupees', () => {
  it('reads rupees as people type them, to whole paise', () => {
    expect(parseRupees('2000')).toBe(200_000);
    expect(parseRupees('2,000.5')).toBe(200_050);
    expect(parseRupees('₹ 1,50,000.75')).toBe(15_000_075);
    expect(parseRupees('Rs. 300')).toBe(30_000);
    expect(parseRupees('0.10')).toBe(10);
  });

  it('never guesses: a third decimal, letters or a minus are refused', () => {
    expect(parseRupees('10.005')).toBeNull();
    expect(parseRupees('ten')).toBeNull();
    expect(parseRupees('-100')).toBeNull();
    expect(parseRupees('')).toBeNull();
    expect(parseRupees(null)).toBeNull();
  });
});

describe('netMoney', () => {
  const entries = [
    { id: 'm3', kind: 'advance' as const, amountPaise: 300_000, date: '2026-11-20', status: 'locked' as const },
    { id: 'm1', kind: 'advance' as const, amountPaise: 500_000, date: '2026-11-12', status: 'locked' as const },
    { id: 'm2', kind: 'part_payment' as const, amountPaise: 150_050, date: '2026-11-15', status: 'locked' as const },
    { id: 'm4', kind: 'advance' as const, amountPaise: 200_000, date: '2026-11-27', status: 'pending' as const },
    { id: 'm5', kind: 'advance' as const, amountPaise: 99_900, date: '2026-11-25', status: 'disputed' as const },
  ];

  it('takes off each signed entry as its own line, oldest first, in whole paise', () => {
    const n = netMoney(2_000_000, entries);
    expect(n.lines.map((l) => l.id)).toEqual(['m1', 'm2', 'm3']);
    expect(n.deductedPaise).toBe(950_050);
    expect(n.netPaise).toBe(1_049_950);
  });

  it('shows unsigned and disputed entries but never takes them off', () => {
    const n = netMoney(2_000_000, entries);
    expect(n.waiting.map((l) => l.id)).toEqual(['m4']);
    expect(n.disputed.map((l) => l.id)).toEqual(['m5']);
  });

  it('goes below zero when more was given than earned, so the balance he owes is plain', () => {
    const n = netMoney(400_000, entries);
    expect(n.netPaise).toBe(-550_050);
  });

  it('nets the labour a real settlement computes, with nothing typed in by hand', () => {
    const s = settle([{ lotId: 'L1', ref: 'L1', item: 'Bangles', issuedMg: 100_000, pieceMg: 98_500, scrapMg: 1_200 }], { labourPaisePerGram: 20_000, wastageBp: 50, wastageIsWage: false });
    const n = netMoney(s.labourTotal, entries);
    expect(s.labourTotal).toBe(1_970_000);
    expect(n.netPaise).toBe(1_970_000 - 950_050);
  });

  it('refuses an entry that is not a positive whole number of paise', () => {
    expect(() => netMoney(100, [{ id: 'x', kind: 'advance', amountPaise: 10.5, date: '2026-11-01', status: 'locked' }])).toThrow(RangeError);
    expect(() => netMoney(100.5, [])).toThrow(RangeError);
  });

  it('writes each line as a deduction', () => {
    expect(moneyLineText({ id: 'm1', kind: 'advance', date: '2026-11-12', amountPaise: 500_000 })).toBe('Advance, 2026-11-12: -₹5,000.00');
  });
});

describe('settlementPaid', () => {
  it('counts only confirmed payments, TDS included, and keeps the rest owed', () => {
    const p = settlementPaid(1_000_000, [
      { amountPaise: 400_000, tdsPaise: 0, status: 'locked' },
      { amountPaise: 99_000, tdsPaise: 1_000, status: 'locked' },
      { amountPaise: 200_000, tdsPaise: 0, status: 'pending' },
      { amountPaise: 300_000, tdsPaise: 0, status: 'disputed' },
    ]);
    expect(p).toEqual({ netPaise: 1_000_000, paidPaise: 500_000, tdsPaise: 1_000, waitingPaise: 200_000, leftPaise: 500_000, openPaise: 300_000 });
  });

  it('never says less than nothing is left, and owes nothing on a settlement he owes back', () => {
    expect(settlementPaid(100, [{ amountPaise: 100, tdsPaise: 0, status: 'locked' }]).leftPaise).toBe(0);
    expect(settlementPaid(-5_000, []).leftPaise).toBe(0);
  });
});

describe('checkPayment', () => {
  const today = '2026-12-09';
  const ok = { amountPaise: 500_000, mode: 'bank_transfer', date: today };

  it('accepts a part payment by cash, bank transfer or UPI, with or without TDS', () => {
    expect(checkPayment(ok, 1_000_000, today)).toEqual([]);
    expect(checkPayment({ ...ok, mode: 'cash' }, 500_000, today)).toEqual([]);
    expect(checkPayment({ ...ok, mode: 'upi', tdsPaise: 5_000, reference: 'UTR 1234' }, 505_000, today)).toEqual([]);
  });

  it('refuses more than is left, counting the TDS, and a settlement already paid', () => {
    expect(checkPayment({ ...ok, tdsPaise: 1 }, 500_000, today)).toEqual(['MORE_THAN_LEFT']);
    expect(checkPayment(ok, 0, today)).toEqual(['NOTHING_LEFT']);
  });

  it('refuses unknown modes, bad TDS and the usual bad amounts and dates', () => {
    expect(checkPayment({ ...ok, mode: 'gold' }, 1_000_000, today)).toEqual(['UNKNOWN_MODE']);
    expect(checkPayment({ ...ok, tdsPaise: -1 }, 1_000_000, today)).toEqual(['TDS_NEGATIVE']);
    expect(checkPayment({ ...ok, tdsPaise: 1.5 }, 1_000_000, today)).toEqual(['TDS_NOT_WHOLE_PAISE']);
    expect(checkPayment({ ...ok, amountPaise: 0, date: '2026-12-10' }, 1_000_000, today)).toEqual(['AMOUNT_NOT_POSITIVE', 'DATE_IN_FUTURE']);
    expect(checkPayment({ ...ok, reference: 'x'.repeat(61) }, 1_000_000, today)).toEqual(['REFERENCE_TOO_LONG']);
  });
});
