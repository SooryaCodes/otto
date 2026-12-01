/**
 * Print-ready A4 papers, in the same design as docs/papers. Every number on them is
 * computed in @otto/domain before it reaches a template; templates only format.
 */

export interface Party {
  name: string;
  address: string;
  gstin: string | null;
  pan: string | null;
  stateCode: string | null;
}

export interface BillLine {
  item: string;
  sub: string;
  qty: string;
  weight: string;
  rate: string;
  amount: string;
}

export interface PaperData {
  kind: 'labour_bill' | 'challan' | 'sale_bill';
  title: string;
  copy: string;
  number: string;
  date: string;
  seller: Party;
  buyer: Party;
  lines: BillLine[];
  totals: { label: string; value: string; grand?: boolean }[];
  words?: string;
  notes: string[];
  footer: string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const CSS = `
@page { size: A4; margin: 0 }
* { box-sizing: border-box }
body { margin: 0; font-family: Geist, Inter, 'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Tamil', system-ui, sans-serif; color: #1E1710; font-size: 9.5pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.page { width: 210mm; height: 297mm; padding: 14mm; position: relative; overflow: hidden }
.mono { font-family: 'Geist Mono', ui-monospace, monospace; font-variant-numeric: tabular-nums }
.muted { color: #6E655A }
.head { display: grid; grid-template-columns: 1fr auto; gap: 10mm; align-items: start }
.brand h1 { margin: 0; font-size: 17pt; line-height: 1.1 }
.brand p { margin: 1.5mm 0 0; font-size: 8.5pt }
.doc { text-align: right }
.doc h2 { margin: 0; font-size: 15pt; letter-spacing: 0.06em; color: #2B1D0E }
.doc .copy { margin-top: 1mm; font-size: 8pt; color: #7A5A16; font-weight: 600 }
.meta { margin-top: 3mm; border-collapse: collapse; margin-left: auto; font-size: 8.5pt }
.meta td { padding: 0.6mm 0 0.6mm 4mm; text-align: right }
.meta td:first-child { color: #6E655A }
.bar { height: 0.7mm; background: #B8902F; margin: 5mm 0 }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm }
.lab { font-size: 8pt; color: #6E655A; margin-bottom: 1mm }
.nm { font-size: 11pt; font-weight: 600 }
.parties p { margin: 0.5mm 0 0; font-size: 8.5pt }
table.items { width: 100%; border-collapse: collapse; margin-top: 6mm; font-size: 9pt }
table.items th { background: #F3EEE4; color: #4F473C; font-weight: 500; font-size: 8pt; padding: 2.2mm 2mm; text-align: left }
table.items td { padding: 2.4mm 2mm; border-bottom: 0.3mm solid #E6DFD0; vertical-align: top }
table.items .r { text-align: right }
table.items .sub { display: block; color: #6E655A; font-size: 8pt; margin-top: 0.5mm }
.lower { display: grid; grid-template-columns: 1fr 78mm; gap: 8mm; margin-top: 5mm }
.tot { width: 100%; border-collapse: collapse; font-size: 9pt }
.tot td { padding: 1.4mm 0 }
.tot td:last-child { text-align: right }
.tot tr.grand td { border-top: 0.5mm solid #2B1D0E; padding-top: 2.4mm; font-size: 11.5pt; font-weight: 700 }
.box { background: #F7F3EC; border-radius: 2mm; padding: 3mm 3.5mm; font-size: 8.5pt; margin-top: 4mm }
.words { font-weight: 500; margin-top: 2mm }
.sign { position: absolute; left: 14mm; right: 14mm; bottom: 22mm; display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; align-items: end }
.sigline { border-top: 0.3mm solid #1E1710; padding-top: 1.5mm; font-size: 8.5pt; text-align: right }
.recv { border: 0.3mm solid #CFC6B4; border-radius: 2mm; padding: 3mm; font-size: 8.5pt; height: 30mm }
.foot { position: absolute; left: 14mm; right: 14mm; bottom: 9mm; display: flex; justify-content: space-between; font-size: 7pt; color: #8A8172 }
`;

const party = (label: string, p: Party) => `
<div><div class="lab">${esc(label)}</div><div class="nm">${esc(p.name)}</div>
<p>${esc(p.address)}</p>
<p>GSTIN <span class="mono">${esc(p.gstin ?? 'Unregistered')}</span>${p.pan ? ` · PAN <span class="mono">${esc(p.pan)}</span>` : ''}</p>
<p>State code ${esc(p.stateCode ?? '-')}</p></div>`;

export function renderPaper(d: PaperData): string {
  const rows = d.lines
    .map(
      (l) => `<tr><td>${esc(l.item)}<span class="sub">${esc(l.sub)}</span></td><td class="r mono">${esc(l.qty)}</td><td class="r mono">${esc(l.weight)}</td><td class="r mono">${esc(l.rate)}</td><td class="r mono">${esc(l.amount)}</td></tr>`,
    )
    .join('');
  const totals = d.totals.map((t) => `<tr class="${t.grand ? 'grand' : ''}"><td>${esc(t.label)}</td><td class="mono">${esc(t.value)}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)} ${esc(d.number)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body><section class="page">
<div class="head"><div class="brand"><h1>${esc(d.seller.name)}</h1><p>${esc(d.seller.address)}<br>GSTIN <span class="mono">${esc(d.seller.gstin ?? '-')}</span> · PAN <span class="mono">${esc(d.seller.pan ?? '-')}</span></p></div>
<div class="doc"><h2>${esc(d.title.toUpperCase())}</h2><div class="copy">${esc(d.copy)}</div>
<table class="meta"><tr><td>Number</td><td class="mono">${esc(d.number)}</td></tr><tr><td>Date</td><td class="mono">${esc(d.date)}</td></tr></table></div></div>
<div class="bar"></div>
<div class="parties">${party(d.kind === 'challan' ? 'Consignee' : 'Billed to', d.buyer)}${party('From', d.seller)}</div>
<table class="items"><tr><th>Item</th><th class="r">Qty</th><th class="r">Net weight</th><th class="r">Rate</th><th class="r">Amount</th></tr>${rows}</table>
<div class="lower"><div>${d.notes.map((n) => `<div class="box">${esc(n)}</div>`).join('')}${d.words ? `<div class="words">${esc(d.words)}</div>` : ''}</div>
<table class="tot">${totals}</table></div>
<div class="sign"><div class="recv">Received the above in good order<br><br><br>Signature and stamp</div><div class="sigline">For ${esc(d.seller.name)}<br><br>Authorised signatory</div></div>
<div class="foot"><span>${esc(d.footer)}</span><span>Drafted by Otto from entries signed by both sides</span></div>
</section></body></html>`;
}
