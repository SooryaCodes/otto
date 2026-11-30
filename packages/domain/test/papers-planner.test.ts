import { describe, expect, it } from 'vitest';
import { formatRupees, gst, labourBill, saleBill } from '../src/papers.js';
import { addDays, daysBetween, planBack, riskFor } from '../src/planner.js';

describe('labourBill', () => {
  it('bills labour at 350 rupees a gram with 5% GST and 1% TDS', () => {
    const bill = labourBill({ netMg: 50_120, ratePaisePerGram: 35_000 });
    expect(bill.labour).toBe(1_754_200); // 17,542.00
    expect(bill.tax).toEqual({ cgst: 43_855, sgst: 43_855, igst: 0 });
    expect(bill.invoiceTotal).toBe(1_841_910);
    expect(bill.tds).toBe(17_542);
    expect(bill.expectedPayment).toBe(1_824_368);
  });

  it('uses IGST across states', () => {
    expect(gst(100_000, 500, true)).toEqual({ cgst: 0, sgst: 0, igst: 5_000 });
  });
});

describe('saleBill', () => {
  it('charges 3% GST on gold value plus labour', () => {
    const bill = saleBill({ netMg: 10_000, goldRatePaisePerGram: 1_125_000, labourPaisePerGram: 35_000 });
    expect(bill.goldValue).toBe(11_250_000);
    expect(bill.labour).toBe(350_000);
    expect(bill.taxable).toBe(11_600_000);
    expect(bill.tax).toEqual({ cgst: 174_000, sgst: 174_000, igst: 0 });
    expect(bill.invoiceTotal).toBe(11_948_000);
  });
});

describe('formatRupees', () => {
  it('uses Indian grouping', () => {
    expect(formatRupees(2_344_720)).toBe('₹23,447.20');
    expect(formatRupees(10_000_000)).toBe('₹1,00,000.00');
    expect(formatRupees(5)).toBe('₹0.05');
  });
});

describe('planner', () => {
  it('works back from a 2 Feb wedding to a 15 Jan karigar due date', () => {
    expect(planBack('2027-02-02')).toEqual({
      occasion: '2027-02-02',
      fitting: '2027-01-22',
      hallmarkFrom: '2027-01-19',
      dueFromKarigar: '2027-01-15',
    });
  });

  it('crosses month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });

  it('marks risk from days left', () => {
    expect(riskFor('2027-01-15', '2027-01-01', false)).toBe('on_track');
    expect(riskFor('2027-01-15', '2027-01-13', false)).toBe('watch');
    expect(riskFor('2027-01-15', '2027-01-16', false)).toBe('late');
    expect(riskFor('2027-01-15', '2027-01-16', true)).toBe('on_track');
  });
});

import { financialYear, rupeesInWords } from '../src/papers.js';

describe('rupeesInWords', () => {
  it('writes amounts the Indian way', () => {
    expect(rupeesInWords(1_841_910)).toBe('Rupees Eighteen Thousand Four Hundred Nineteen and Ten Paise Only');
    expect(rupeesInWords(10_000_000)).toBe('Rupees One Lakh Only');
    expect(rupeesInWords(1_234_567_800)).toBe('Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only');
    expect(rupeesInWords(0)).toBe('Rupees Zero Only');
  });
});

describe('financialYear', () => {
  it('starts in April', () => {
    expect(financialYear('2026-11-30')).toBe('2026-27');
    expect(financialYear('2027-03-31')).toBe('2026-27');
    expect(financialYear('2027-04-01')).toBe('2027-28');
  });
});
