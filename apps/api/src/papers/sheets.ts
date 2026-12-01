/**
 * Long printable papers that run over several A4 pages: the evidence record with the Section 63(4)
 * certificate, the e-way bill Part A sheet and the record of gold held, entrusted and in hand.
 * Every number is worked out in @otto/domain or the services before it reaches a template.
 * Printed papers may use the rules and tables that legal forms need (DESIGN.md).
 */
import { type EwayCheck, type HoldingsRecord, type PartA, formatRupees, formatWeight } from '@otto/domain';

const esc = (s: string | number | null | undefined) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const FONTS = `Geist, Inter, 'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Tamil', system-ui, sans-serif`;

const CSS = `
* { box-sizing: border-box }
body { margin: 0; font-family: ${FONTS}; color: #1E1710; font-size: 9pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact }
h1 { font-size: 16pt; margin: 0 0 1mm; line-height: 1.15 }
h2 { font-size: 11.5pt; margin: 7mm 0 2mm; break-after: avoid }
h3 { font-size: 10pt; margin: 5mm 0 1.5mm; break-after: avoid }
p { margin: 1mm 0 }
.muted { color: #6E655A }
.mono { font-family: 'Geist Mono', ui-monospace, 'Noto Sans Mono', monospace; font-variant-numeric: tabular-nums }
.hash { font-family: 'Geist Mono', ui-monospace, 'Noto Sans Mono', monospace; font-size: 7.5pt; word-break: break-all }
.draft { background: #F3EAD6; color: #5A4210; border-radius: 2mm; padding: 2.5mm 3.5mm; font-weight: 600; margin: 3mm 0 }
.bar { height: 0.7mm; background: #B8902F; margin: 4mm 0 }
.big { font-size: 12pt; font-weight: 600 }
table { width: 100%; border-collapse: collapse; margin-top: 2mm; font-size: 8.5pt }
th { background: #F3EEE4; color: #4F473C; font-weight: 500; font-size: 7.5pt; padding: 1.6mm 1.8mm; text-align: left }
td { padding: 1.6mm 1.8mm; border-bottom: 0.25mm solid #E6DFD0; vertical-align: top }
tr { break-inside: avoid }
.r { text-align: right }
.kv td:first-child { color: #6E655A; width: 42% }
.form { border: 0.3mm solid #1E1710; padding: 5mm 6mm; margin-top: 3mm; break-inside: auto }
.form .center { text-align: center }
.fill { background: #F3EAD6; padding: 0 1.2mm; border-bottom: 0.3mm solid #7A5A16; font-weight: 600 }
.blank { display: inline-block; min-width: 38mm; border-bottom: 0.3mm solid #1E1710 }
.blank.wide { min-width: 80mm }
.tick { display: inline-block; width: 3.4mm; height: 3.4mm; border: 0.3mm solid #1E1710; vertical-align: -0.6mm; margin: 0 1.5mm 0 0.5mm; position: relative }
.tick.on::after { content: ''; position: absolute; left: 0.9mm; top: 0.1mm; width: 1mm; height: 2mm; border: solid #1E1710; border-width: 0 0.5mm 0.5mm 0; transform: rotate(45deg) }
.opts span.o { display: inline-block; margin: 0.8mm 5mm 0.8mm 0; white-space: nowrap }
.sig { margin-top: 8mm; text-align: right }
.legend { font-size: 7.5pt; color: #6E655A; margin-top: 2mm }
.page-break { break-before: page }
.level-required { color: #B4412F; font-weight: 700 }
.level-near { color: #B07A12; font-weight: 700 }
`;

function doc(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body>${body}</body></html>`;
}

const tick = (on: boolean) => `<span class="tick${on ? ' on' : ''}"></span>`;
const fill = (value: string | null | undefined, wide = false) => (value ? `<span class="fill">${esc(value)}</span>` : `<span class="blank${wide ? ' wide' : ''}"></span>`);

// Evidence record and the Section 63(4) certificate

export interface EvidencePaper {
  title: string;
  subtitle: string;
  generatedAt: string;
  recordSha256: string;
  chain: { length: number; headSeq: number; headHash: string | null; ok: boolean };
  facts: [string, string][];
  weighings: { lot?: string; direction: string; kind: string; weight: string | null; status: string; capturedAt: string | null; lockedAt: string | null; photoSha256: string; confirmedVia: string }[];
  events: { seq: number; type: string; at: string; hash: string }[];
  certificate: {
    name: string | null;
    employedAt: string | null;
    workshopId: string;
    model: string;
    otherInfo: string;
  };
  footer: string;
}

/**
 * The certificate text is THE SCHEDULE [See section 63(4)(c)] of the Bharatiya Sakshya Adhiniyam,
 * 2023 (Act 47 of 2023), as published in the Gazette of India Extraordinary, Part II Section 1,
 * No. 55, 25 Dec 2023, pages 46 to 47
 * (https://prsindia.org/files/bills_acts/acts_parliament/2023/The%20Bharatiya%20Sakshya%20Bill,%202023.pdf),
 * checked against https://www.advocatekhoj.com/library/bareacts/bharatiyaaakshya2023/b.php .
 * The Gazette's ":" plus long dash is printed here as ":-", as the bare act reproductions do.
 * Otto pre-fills Part A only; Part B is left blank for the expert. A lawyer must review it.
 */
function certificate(c: EvidencePaper['certificate'], hash: string): string {
  const devices = ['Computer / Storage Media', 'DVR', 'Mobile', 'Flash Drive', 'CD/DVD', 'Server', 'Cloud', 'Other'];
  const deviceOpts = (ticked: string[]) => `<p class="opts">${devices.map((d) => `<span class="o">${esc(d)} ${tick(ticked.includes(d))}</span>`).join('')}</p>`;
  const algos = (sha256: boolean) => `<p>${tick(false)}SHA1:</p><p>${tick(sha256)}SHA256:${sha256 ? ` <span class="fill hash">${esc(hash)}</span>` : ''}</p><p>${tick(false)}MD5:</p><p>${tick(false)}Other <span class="blank"></span> (Legally acceptable standard)</p>`;
  const dateLines = `<p>Date (DD/MM/YYYY): <span class="blank"></span></p><p>Time (IST): <span class="blank"></span> hours (In 24 hours format)</p><p>Place: <span class="blank"></span></p>`;

  const partA = `
<div class="form">
<p class="center"><b>THE SCHEDULE</b><br>[See section 63(4)(c)]<br><b>CERTIFICATE</b><br><b>PART A</b><br>(To be filled by the Party)</p>
<p>I, ${fill(c.name)} (Name), Son/daughter/spouse of ${fill(null)} residing/employed at ${fill(c.employedAt, true)} do hereby solemnly affirm and sincerely state and submit as follows:-</p>
<p>I have produced electronic record/output of the digital record taken from the following device/digital record source (tick mark):-</p>
${deviceOpts(['Server', 'Cloud'])}
<p>Other: <span class="blank wide"></span></p>
<p>Make &amp; Model: ${fill(c.model)} Color: ${fill('Not applicable')}</p>
<p>Serial Number: ${fill(null)}</p>
<p>IMEI/UIN/UID/MAC/Cloud ID ${fill(`Otto workshop ID ${c.workshopId}`)} (as applicable)</p>
<p>and any other relevant information, if any, about the device/digital record ${fill(c.otherInfo)} (specify).</p>
<p>The digital device or the digital record source was under the lawful control for regularly creating, storing or processing information for the purposes of carrying out regular activities and during this period, the computer or the communication device was working properly and the relevant information was regularly fed into the computer during the ordinary course of business. If the computer/digital device at any point of time was not working properly or out of operation, then it has not affected the electronic/digital record or its accuracy. The digital device or the source of the digital record is:-</p>
<p class="opts"><span class="o">Owned ${tick(false)}</span><span class="o">Maintained ${tick(false)}</span><span class="o">Managed ${tick(false)}</span><span class="o">Operated ${tick(false)}</span></p>
<p>by me (select as applicable).</p>
<p>I state that the HASH value/s of the electronic/digital record/s is <span class="fill hash">${esc(hash)}</span>, obtained through the following algorithm:-</p>
${algos(true)}
<p>(Hash report to be enclosed with the certificate)</p>
<p class="sig">(Name and signature)</p>
${dateLines}
</div>
<p class="legend">Shaded values were filled in by Otto from the system. Blank lines and the boxes for Owned, Maintained, Managed or Operated are for the person signing. The hash report is the first page of this file.</p>`;

  const partB = `
<div class="form page-break">
<p class="center"><b>PART B</b><br>(To be filled by the Expert)</p>
<p>I, <span class="blank"></span> (Name), Son/daughter/spouse of <span class="blank"></span> residing/employed at <span class="blank wide"></span> do hereby solemnly affirm and sincerely state and submit as follows:-</p>
<p>The produced electronic record/output of the digital record are obtained from the following device/digital record source (tick mark):-</p>
${deviceOpts([])}
<p>Other: <span class="blank wide"></span></p>
<p>Make &amp; Model: <span class="blank"></span> Color: <span class="blank"></span></p>
<p>Serial Number: <span class="blank"></span></p>
<p>IMEI/UIN/UID/MAC/Cloud ID <span class="blank"></span> (as applicable)</p>
<p>and any other relevant information, if any, about the device/digital record <span class="blank"></span> (specify).</p>
<p>I state that the HASH value/s of the electronic/digital record/s is <span class="blank wide"></span>, obtained through the following algorithm:-</p>
${algos(false)}
<p>(Hash report to be enclosed with the certificate)</p>
<p class="sig">(Name, designation and signature)</p>
${dateLines}
</div>
<p class="legend">Part B is left blank on purpose. An expert checks the record and the hash independently and signs it. The Supreme Court (22 May 2026) said a person with special skill in computer science or cyber forensics may sign it.</p>`;
  return partA + partB;
}

export function renderEvidence(p: EvidencePaper): string {
  const facts = p.facts.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('');
  const showLot = p.weighings.some((w) => w.lot);
  const weighings = p.weighings
    .map(
      (w) =>
        `<tr>${showLot ? `<td>${esc(w.lot)}</td>` : ''}<td>${esc(w.direction)}, ${esc(w.kind)}</td><td class="r mono">${esc(w.weight ?? '-')}</td><td>${esc(w.status)}</td><td class="mono">${esc(w.capturedAt ?? '')}<br>${esc(w.lockedAt ?? '')}</td><td>${esc(w.confirmedVia)}</td><td class="hash">${esc(w.photoSha256)}</td></tr>`,
    )
    .join('');
  const events = p.events.map((e) => `<tr><td class="r mono">${e.seq}</td><td>${esc(e.type)}</td><td class="mono">${esc(e.at)}</td><td class="hash">${esc(e.hash)}</td></tr>`).join('');
  const body = `
<h1>${esc(p.title)}</h1>
<p class="muted">${esc(p.subtitle)} · made ${esc(p.generatedAt)}</p>
<div class="draft">Draft for a lawyer to review. Otto fills in Part A of the certificate from the system; it is not legal advice, and nothing here is signed yet.</div>
<div class="bar"></div>
<h2>Hash report</h2>
<table class="kv">
<tr><td>Algorithm</td><td>SHA-256</td></tr>
<tr><td>SHA-256 of the record</td><td class="hash big">${esc(p.recordSha256)}</td></tr>
<tr><td>How to check it</td><td>Write the "record" part of the evidence file (JSON) as RFC 8785 canonical JSON (sorted keys, no spaces) and take its SHA-256. It must equal the value above. Change one gram anywhere and it will not.</td></tr>
<tr><td>Workshop chain</td><td>${p.chain.length} events, head at step ${p.chain.headSeq}. ${p.chain.ok ? 'Every hash checks out.' : 'The chain did not verify. Do not rely on this record.'}</td></tr>
<tr><td>Chain head hash</td><td class="hash">${esc(p.chain.headHash ?? '-')}</td></tr>
<tr><td>Each event</td><td>SHA-256 of canonical JSON {prevHash, seq, payload}. Each event carries the hash of the one before it, so changing any past entry breaks every hash after it.</td></tr>
<tr><td>Each photo</td><td>The SHA-256 of the scale photo as it was taken.</td></tr>
</table>
<h2>The record</h2>
<table class="kv">${facts}</table>
<h3>Weighings</h3>
<table><tr>${showLot ? '<th>Lot</th>' : ''}<th>What</th><th class="r">Weight (g)</th><th>Status</th><th>Taken, locked</th><th>Confirmed by</th><th>Photo SHA-256</th></tr>${weighings || `<tr><td colspan="7" class="muted">Nothing weighed yet.</td></tr>`}</table>
<h3>Events in the chain</h3>
<table><tr><th class="r">Step</th><th>Event</th><th>When</th><th>Hash</th></tr>${events}</table>
<div class="page-break"></div>
<h2>Certificate under section 63(4), Bharatiya Sakshya Adhiniyam 2023</h2>
<p class="muted">Section 63(4) asks for a certificate signed by a person in charge of the computer or communication device or the management of the relevant activities, and an expert, in the form in the Schedule. Text of the Schedule as published in the Gazette of India, 25 Dec 2023 (Act 47 of 2023).</p>
<div class="draft">Draft. A lawyer must check this before it is signed or filed.</div>
${certificate(p.certificate, p.recordSha256)}`;
  return doc(p.title, body);
}

// E-way bill Part A sheet

export interface EwayPaper {
  workshop: string;
  purposeText: string;
  date: string;
  items: { label: string; weight: string; value: string }[];
  rateText: string;
  check: EwayCheck;
  partA: PartA;
  levelText: string;
}

export function renderEwaySheet(p: EwayPaper): string {
  const items = p.items.map((i) => `<tr><td>${esc(i.label)}</td><td class="r mono">${esc(i.weight)}</td><td class="r mono">${esc(i.value)}</td></tr>`).join('');
  const fields = p.partA.fields.map((f) => `<tr><td class="mono">${esc(f.code)}</td><td>${esc(f.label)}</td><td class="mono">${f.toFill ? '<span class="blank"></span> (fill in)' : esc(f.value)}</td></tr>`).join('');
  const cls = p.check.level === 'required' ? 'level-required' : p.check.level === 'near' ? 'level-near' : '';
  const body = `
<h1>E-way bill: Part A data</h1>
<p class="muted">${esc(p.workshop)} · ${esc(p.purposeText)} · ${esc(p.date)}</p>
<div class="draft">Needs a CA's check. Otto does not file the e-way bill; enter these on the e-way bill portal before the goods move.</div>
<div class="bar"></div>
<p class="${cls} big">${esc(p.levelText)}</p>
<table><tr><th>What moves</th><th class="r">Weight (g)</th><th class="r">Value</th></tr>${items}
<tr><td>Labour on the same document</td><td></td><td class="r mono">${esc(formatRupees(p.check.labourPaise))}</td></tr>
<tr><td>GST counted in (3%)</td><td></td><td class="r mono">${esc(formatRupees(p.check.taxPaise))}</td></tr>
<tr><td><b>Total</b></td><td class="r mono"><b>${esc(formatWeight(p.check.weightMg))}</b></td><td class="r mono"><b>${esc(formatRupees(p.check.totalPaise))}</b></td></tr>
<tr><td>Kerala limit</td><td></td><td class="r mono">${esc(formatRupees(p.check.thresholdPaise))}</td></tr></table>
<p class="muted">${esc(p.rateText)}</p>
<h2>Form GST EWB-01, Part A</h2>
<table><tr><th>Field</th><th>Name on the form</th><th>Value</th></tr>${fields}</table>
<h2>Notes</h2>
${p.partA.notes.map((n) => `<p>${esc(n)}</p>`).join('')}`;
  return doc('E-way bill Part A', body);
}

// Trade Circular 1/2025 record

export interface HoldingsPaper {
  workshop: string;
  gstin: string | null;
  record: HoldingsRecord;
  names: Record<string, string>;
  openingNote: string;
}

export function renderHoldings(p: HoldingsPaper): string {
  const g = (mg: number) => `${formatWeight(mg)} g`;
  const metals = p.record.lines
    .map((l) => {
      const rows: [string, number][] = [
        ['Opening stock (as entered by the owner)', l.openingMg],
        ['Received', l.receivedMg],
        ['Delivered', -l.deliveredMg],
        ['Lost in making and hallmarking', -l.lostMg],
        ['Held', l.heldMg],
        ['Entrusted for job work', l.entrustedJobWorkMg],
        ['Entrusted for hallmarking', l.entrustedHallmarkingMg],
        ['Balance in hand', l.inHandMg],
      ];
      const workers = l.jobWorkers.map((w) => `<tr><td>${esc(p.names[w.id] ?? w.id)}</td><td class="r mono">${g(w.mg)}</td><td class="r mono">${g(w.fineMg)}</td></tr>`).join('');
      const centres = l.centres.map((c) => `<tr><td>${esc(c.id)}</td><td class="r mono">${g(c.mg)}</td><td class="r mono">${g(c.fineMg)}</td></tr>`).join('');
      return `<h2>${l.metal === 'gold' ? 'Gold' : 'Silver'}</h2>
<table class="kv">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r mono${k === 'Held' || k === 'Balance in hand' ? ' big' : ''}">${g(v)}</td></tr>`).join('')}</table>
${workers ? `<h3>With each job worker</h3><table><tr><th>Job worker</th><th class="r">Gross</th><th class="r">Fine</th></tr>${workers}</table>` : ''}
${centres ? `<h3>At each hallmarking centre</h3><table><tr><th>Centre</th><th class="r">Gross</th><th class="r">Fine</th></tr>${centres}</table>` : ''}`;
    })
    .join('');
  const body = `
<h1>Gold held, entrusted and in hand</h1>
<p class="muted">${esc(p.workshop)}${p.gstin ? ` · GSTIN ${esc(p.gstin)}` : ''} · as on ${esc(p.record.on)}</p>
<div class="draft">Needs a CA's check. Gross weights from entries signed by both sides, by the date each weighing was taken.</div>
<p>Kerala SGST Trade Circular 1/2025, para ix: the person in possession of the goods must maintain records showing the quantities held, quantities entrusted for job work/hallmarking etc., and the balance in hand.</p>
${p.record.needsOpening ? `<p class="level-required">The balance in hand is below zero: enter the opening stock so the record adds up.</p>` : ''}
<div class="bar"></div>
${metals}
<p class="muted">${esc(p.openingNote)}</p>`;
  return doc('Gold held, entrusted and in hand', body);
}
