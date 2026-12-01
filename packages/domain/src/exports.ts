/**
 * Files a CA can use: ITC-04 rows for the GST offline tool and Tally Prime vouchers. Pure text
 * building, so the same input always gives the same file. Every export needs a CA's check.
 *
 * ITC-04: GSTN "FAQs and User Manual, ITC-04 Offline Utility"
 * (https://tutorial.gst.gov.in/downloads/formgstitc04.pdf). The tool is an Excel workbook that
 * imports and writes JSON only; it has no CSV import. So Otto writes CSV whose columns are the
 * sheet's columns in the sheet's order, to paste from row 7 of "Table 4" and "Table 5A".
 * Quantities take at most 2 decimals, dates are dd-mm-yyyy, challan numbers up to 16 characters.
 * Filed by the principal (the one who sends goods for job work), half-yearly above ₹5 crore
 * turnover, else yearly (Notification 35/2021-Central Tax).
 *
 * Tally: TallyPrime "Import Data" XML (https://help.tallysolutions.com/sample-xml/,
 * https://help.tallysolutions.com/xml-integration/). The party ledger is debited with
 * ISDEEMEDPOSITIVE Yes and a negative AMOUNT; income and tax ledgers are credited with No and a
 * positive AMOUNT. Every ledger named must already exist in the company.
 */
import { type Paise, roundDiv } from './papers.js';
import { type RateMetal, purityMark, rupeesPlain } from './trade-rules.js';
import { type Milligrams, type PurityPpt, assertInteger } from './weight.js';

// CSV

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** RFC 4180 CSV with CRLF line ends, which Excel reads cleanly. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** 59.082 g -> "59.08". Half away from zero to 0.01 g, because the tool takes 2 decimals. */
export function gramsTwoDecimals(mg: Milligrams): string {
  assertInteger(mg, 'mg');
  const cg = roundDiv(mg, 10);
  const sign = cg < 0 ? '-' : '';
  const abs = Math.abs(cg);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** "2026-11-30" -> "30-11-2026". */
export function ddmmyyyy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
}

/** GST state codes, written "32-Kerala" as in the tool's sample. Check the exact dropdown text in the tool. */
export const GST_STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
};

export function stateLabel(code: string | null | undefined): string {
  if (!code) return '';
  const name = GST_STATES[code];
  return name ? `${code}-${name}` : code;
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max);
}

/** Only letters, digits, "/" and "-", at most 16 characters: the tool's rule for a challan number. */
export function itc04ChallanNumber(raw: string): string {
  return raw.replace(/[^A-Za-z0-9/-]/g, '').slice(0, 16);
}

// ITC-04 Table 4: goods sent to a job worker

export const ITC04_TABLE4_HEADERS = [
  'GSTIN of Job Worker (JW)',
  'State (in case of unregistered JW)',
  "Job Worker's Type",
  'Challan Number',
  'Challan Date (dd-mm-yyyy)',
  'Types of Goods',
  'Description of Goods',
  'Unique Quantity Code (UQC)',
  'Quantity',
  'Taxable Value (in Rupees)',
  'Integrated Tax Rate in (%)',
  'Central Tax Rate in (%)',
  'State/UT Tax Rate in (%)',
  'Cess',
  'Action',
] as const;

export interface Itc04Sent {
  jobWorkerGstin: string | null;
  /** State of an unregistered job worker (for a karigar, usually the workshop's own state). */
  jobWorkerStateCode: string | null;
  challanNumber: string;
  challanDate: string;
  metal: RateMetal;
  purityPpt: PurityPpt;
  description: string;
  weightMg: Milligrams;
  taxableValuePaise: Paise;
  gstBp: number;
  interState: boolean;
}

function ratePercent(bp: number): string {
  return `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, '0')}`;
}

export function itc04Table4Rows(rows: readonly Itc04Sent[]): string[][] {
  return rows.map((r) => {
    const half = r.interState ? 0 : r.gstBp / 2;
    const registered = !!r.jobWorkerGstin;
    return [
      registered ? r.jobWorkerGstin! : '',
      registered ? '' : stateLabel(r.jobWorkerStateCode),
      'Non SEZ',
      itc04ChallanNumber(r.challanNumber),
      ddmmyyyy(r.challanDate),
      'Inputs',
      clip(`${purityMark(r.metal, r.purityPpt)} ${r.description}`, 50),
      'GMS',
      gramsTwoDecimals(r.weightMg),
      rupeesPlain(r.taxableValuePaise),
      r.interState ? ratePercent(r.gstBp) : '0.00',
      ratePercent(Math.floor(half)),
      ratePercent(Math.floor(half)),
      '',
      'Add',
    ];
  });
}

// ITC-04 Table 5A: goods received back from a job worker

export const ITC04_TABLE5A_HEADERS = [
  'GSTIN of Job Worker(JW)',
  'State (in case of unregistered JW)',
  'Original Challan Number issued by Principal',
  'Original Challan Date issued by Principal (dd-mm-yyyy)',
  'Challan Number issued by Job worker',
  'Challan Date issued by worker (dd-mm-yyyy)',
  'Nature of Job Work done',
  'Description of Goods',
  'Unique Quantity Code (UQC)',
  'Quantity',
  'Losses and wastes: Unique Quantity Code (UQC)',
  'Losses and wastes: Quantity',
  'Action',
] as const;

export interface Itc04Received {
  jobWorkerGstin: string | null;
  jobWorkerStateCode: string | null;
  originalChallanNumber: string;
  originalChallanDate: string;
  jobWorkerChallanNumber: string | null;
  jobWorkerChallanDate: string | null;
  natureOfJobWork: string;
  metal: RateMetal;
  purityPpt: PurityPpt;
  description: string;
  weightMg: Milligrams;
  /** Making loss, only once the lot is closed. A gain is left out (the tool takes no negatives). */
  lossMg: Milligrams | null;
}

export function itc04Table5aRows(rows: readonly Itc04Received[]): string[][] {
  return rows.map((r) => {
    const registered = !!r.jobWorkerGstin;
    const loss = r.lossMg != null && r.lossMg > 0 ? r.lossMg : null;
    return [
      registered ? r.jobWorkerGstin! : '',
      registered ? '' : stateLabel(r.jobWorkerStateCode),
      itc04ChallanNumber(r.originalChallanNumber),
      ddmmyyyy(r.originalChallanDate),
      r.jobWorkerChallanNumber ? itc04ChallanNumber(r.jobWorkerChallanNumber) : '',
      r.jobWorkerChallanDate ? ddmmyyyy(r.jobWorkerChallanDate) : '',
      clip(r.natureOfJobWork, 70),
      clip(`${purityMark(r.metal, r.purityPpt)} ${r.description}`, 70),
      'GMS',
      gramsTwoDecimals(r.weightMg),
      loss ? 'GMS' : '',
      loss ? gramsTwoDecimals(loss) : '',
      'Add',
    ];
  });
}

/** ITC-04 period for a date: "H1" (Apr to Sep), "H2" (Oct to Mar). Yearly filers use the financial year. */
export function itc04Half(isoDate: string): 'H1' | 'H2' {
  const m = Number(isoDate.slice(5, 7));
  return m >= 4 && m <= 9 ? 'H1' : 'H2';
}

// Tally Prime vouchers

export interface TallyCredit {
  ledger: string;
  paise: Paise;
}

export interface TallyVoucher {
  /** Voucher type in the company, "Sales" by default. */
  voucherType: string;
  number: string;
  date: string;
  partyLedger: string;
  narration: string;
  totalPaise: Paise;
  credits: readonly TallyCredit[];
}

/** Ledger names Otto uses unless the CA gives others. They must exist in the Tally company. */
export const TALLY_LEDGERS = {
  labour: 'Job Work Charges',
  sales: 'Sales of Jewellery',
  hallmarking: 'Hallmarking Charges Recovered',
  cgst: 'Output CGST',
  sgst: 'Output SGST',
  igst: 'Output IGST',
} as const;

function xml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
}

/** "-18419.10": Tally's amount text. */
function tallyAmount(paise: Paise): string {
  return rupeesPlain(paise);
}

/** Debits must equal credits, or Tally rejects the voucher ("Voucher totals do not match"). */
export function assertTallyBalanced(v: TallyVoucher): void {
  const credits = v.credits.reduce((s, c) => s + c.paise, 0);
  if (credits !== v.totalPaise) throw new RangeError(`Voucher ${v.number} does not balance: ${credits} credited against ${v.totalPaise}`);
}

export function tallyVouchersXml(company: string, vouchers: readonly TallyVoucher[]): string {
  const body = vouchers
    .map((v) => {
      assertTallyBalanced(v);
      const credits = v.credits
        .filter((c) => c.paise !== 0)
        .map(
          (c) => `     <LEDGERENTRIES.LIST>
      <LEDGERNAME>${xml(c.ledger)}</LEDGERNAME>
      <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
      <AMOUNT>${tallyAmount(c.paise)}</AMOUNT>
     </LEDGERENTRIES.LIST>`,
        )
        .join('\n');
      return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
     <VOUCHER VCHTYPE="${xml(v.voucherType)}" ACTION="Create">
     <DATE>${v.date.slice(0, 10).replace(/-/g, '')}</DATE>
     <VOUCHERTYPENAME>${xml(v.voucherType)}</VOUCHERTYPENAME>
     <VOUCHERNUMBER>${xml(v.number)}</VOUCHERNUMBER>
     <PARTYLEDGERNAME>${xml(v.partyLedger)}</PARTYLEDGERNAME>
     <NARRATION>${xml(v.narration)}</NARRATION>
     <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
     <ISINVOICE>No</ISINVOICE>
     <LEDGERENTRIES.LIST>
      <LEDGERNAME>${xml(v.partyLedger)}</LEDGERNAME>
      <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
      <ISPARTYLEDGER>Yes</ISPARTYLEDGER>
      <AMOUNT>${tallyAmount(-v.totalPaise)}</AMOUNT>
     </LEDGERENTRIES.LIST>
${credits}
     </VOUCHER>
    </TALLYMESSAGE>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Drafted by Otto. A CA must check ledger names, amounts and tax before importing. -->
<ENVELOPE>
 <HEADER>
  <TALLYREQUEST>Import Data</TALLYREQUEST>
 </HEADER>
 <BODY>
  <IMPORTDATA>
   <REQUESTDESC>
    <REPORTNAME>Vouchers</REPORTNAME>
    <STATICVARIABLES>
     <SVCURRENTCOMPANY>${xml(company)}</SVCURRENTCOMPANY>
    </STATICVARIABLES>
   </REQUESTDESC>
   <REQUESTDATA>
${body}
   </REQUESTDATA>
  </IMPORTDATA>
 </BODY>
</ENVELOPE>
`;
}
