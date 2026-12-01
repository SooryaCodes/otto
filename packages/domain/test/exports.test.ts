import { describe, expect, it } from 'vitest';
import {
  ITC04_TABLE4_HEADERS,
  ITC04_TABLE5A_HEADERS,
  ddmmyyyy,
  gramsTwoDecimals,
  itc04ChallanNumber,
  itc04Half,
  itc04Table4Rows,
  itc04Table5aRows,
  stateLabel,
  tallyVouchersXml,
  toCsv,
} from '../src/exports.js';

describe('ITC-04 rows', () => {
  it('writes Table 4 in the offline tool\'s column order', () => {
    const [row] = itc04Table4Rows([
      { jobWorkerGstin: null, jobWorkerStateCode: '32', challanNumber: 'JW/L1/1', challanDate: '2026-11-10', metal: 'gold', purityPpt: 916, description: 'Bridal necklace', weightMg: 62_000, taxableValuePaise: 69_750_000, gstBp: 300, interState: false },
    ]);
    expect(row).toEqual(['', '32-Kerala', 'Non SEZ', 'JW/L1/1', '10-11-2026', 'Inputs', '22K 916 Bridal necklace', 'GMS', '62.00', '697500.00', '0.00', '1.50', '1.50', '', 'Add']);
    expect(row).toHaveLength(ITC04_TABLE4_HEADERS.length);
  });

  it('puts a registered job worker\'s GSTIN in place of the state, and IGST across states', () => {
    const [row] = itc04Table4Rows([
      { jobWorkerGstin: '33AAAAA0000A1Z5', jobWorkerStateCode: '33', challanNumber: 'JW 7', challanDate: '2026-04-01', metal: 'silver', purityPpt: 925, description: 'Anklets', weightMg: 1_000_005, taxableValuePaise: 100, gstBp: 300, interState: true },
    ]);
    expect(row!.slice(0, 4)).toEqual(['33AAAAA0000A1Z5', '', 'Non SEZ', 'JW7']);
    expect(row!.slice(6, 13)).toEqual(['Silver 925 Anklets', 'GMS', '1000.01', '1.00', '3.00', '0.00', '0.00']);
  });

  it('writes Table 5A with the original challan and losses on a closed lot', () => {
    const [row] = itc04Table5aRows([
      { jobWorkerGstin: null, jobWorkerStateCode: '32', originalChallanNumber: 'JW/L3/1', originalChallanDate: '2026-11-01', jobWorkerChallanNumber: null, jobWorkerChallanDate: null, natureOfJobWork: 'Making plain bangles', metal: 'gold', purityPpt: 916, description: 'Plain bangles', weightMg: 57_300, lossMg: 362 },
    ]);
    expect(row).toEqual(['', '32-Kerala', 'JW/L3/1', '01-11-2026', '', '', 'Making plain bangles', '22K 916 Plain bangles', 'GMS', '57.30', 'GMS', '0.36', 'Add']);
    expect(row).toHaveLength(ITC04_TABLE5A_HEADERS.length);
  });

  it('leaves a gain out, since the tool takes no negative numbers', () => {
    const [row] = itc04Table5aRows([
      { jobWorkerGstin: null, jobWorkerStateCode: '32', originalChallanNumber: 'A', originalChallanDate: '2026-11-01', jobWorkerChallanNumber: 'K/9', jobWorkerChallanDate: '2026-11-09', natureOfJobWork: 'x', metal: 'gold', purityPpt: 916, description: 'y', weightMg: 1, lossMg: -20 },
    ]);
    expect(row!.slice(4, 6)).toEqual(['K/9', '09-11-2026']);
    expect(row!.slice(10, 12)).toEqual(['', '']);
  });

  it('rounds to 0.01 g half away from zero, and keeps challan numbers to the tool\'s rule', () => {
    expect(gramsTwoDecimals(59_082)).toBe('59.08');
    expect(gramsTwoDecimals(59_085)).toBe('59.09');
    expect(gramsTwoDecimals(5)).toBe('0.01');
    expect(gramsTwoDecimals(4)).toBe('0.00');
    expect(itc04ChallanNumber('SGW/DC/2026-27/0001')).toBe('SGW/DC/2026-27/0');
    expect(itc04ChallanNumber('L 1 #2')).toBe('L12');
    expect(ddmmyyyy('2026-04-01')).toBe('01-04-2026');
    expect(stateLabel('99')).toBe('99');
    expect(itc04Half('2026-09-30')).toBe('H1');
    expect(itc04Half('2027-03-01')).toBe('H2');
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv([['a', 'b,c'], ['say "hi"', 'x\ny']])).toBe('a,"b,c"\r\n"say ""hi""","x\ny"\r\n');
  });
});

describe('tallyVouchersXml', () => {
  const voucher = {
    voucherType: 'Sales',
    number: 'SGW/LB/2026-27/0001',
    date: '2026-11-30',
    partyLedger: 'Ruby & Sons',
    narration: 'Labour bill for lot L2',
    totalPaise: 1_841_910,
    credits: [
      { ledger: 'Job Work Charges', paise: 1_754_200 },
      { ledger: 'Output CGST', paise: 43_855 },
      { ledger: 'Output SGST', paise: 43_855 },
      { ledger: 'Output IGST', paise: 0 },
    ],
  };

  it('debits the party with a negative amount and credits income and tax', () => {
    const out = tallyVouchersXml('Sample Gold Works', [voucher]);
    expect(out).toContain('<TALLYREQUEST>Import Data</TALLYREQUEST>');
    expect(out).toContain('<REPORTNAME>Vouchers</REPORTNAME>');
    expect(out).toContain('<SVCURRENTCOMPANY>Sample Gold Works</SVCURRENTCOMPANY>');
    expect(out).toContain('<DATE>20261130</DATE>');
    expect(out).toContain('<PARTYLEDGERNAME>Ruby &amp; Sons</PARTYLEDGERNAME>');
    expect(out).toMatch(/<ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE>\s*<ISPARTYLEDGER>Yes<\/ISPARTYLEDGER>\s*<AMOUNT>-18419\.10<\/AMOUNT>/);
    expect(out).toMatch(/<LEDGERNAME>Job Work Charges<\/LEDGERNAME>\s*<ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE>\s*<AMOUNT>17542\.00<\/AMOUNT>/);
    expect(out).toContain('<AMOUNT>438.55</AMOUNT>');
    // A zero line is left out, so Tally does not get an empty IGST entry.
    expect(out).not.toContain('Output IGST');
  });

  it('refuses a voucher that does not balance', () => {
    expect(() => tallyVouchersXml('X', [{ ...voucher, totalPaise: 1_841_911 }])).toThrow(/does not balance/);
  });
});
