import { Controller, Get, Inject, Injectable, Query, Res } from '@nestjs/common';
import {
  BULLION_GST_BP,
  ITC04_TABLE4_HEADERS,
  ITC04_TABLE5A_HEADERS,
  type Itc04Received,
  type Itc04Sent,
  type LockedWeighing,
  type MetalRates,
  type StockMovement,
  TALLY_LEDGERS,
  creditTouch,
  fineFromTouch,
  fineOf,
  lotLoss,
  metalMg,
  type TallyVoucher,
  financialYear,
  formatWeight,
  holdingsOn,
  itc04Half,
  itc04Table4Rows,
  itc04Table5aRows,
  metalValueAtTouchPaise,
  tallyVouchersXml,
  toCsv,
} from '@otto/domain';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Response } from 'express';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { documents, hallmarkTrips, lots, parties, weighings, workshops } from '../db/schema.js';
import { lotTouchBp } from '../lots/ledger-read.js';
import { todayIst } from '../lots/lots.js';
import { PaperSettingsService } from './paper-settings.js';
import { PapersService } from './papers.js';
import { renderHoldings } from './sheets.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const weightText = z.string().regex(/^\d{1,6}\.\d{3}$/);

const holdingsSchema = z.object({
  on: isoDate.optional(),
  openingGold: weightText.optional(),
  openingSilver: weightText.optional(),
  format: z.enum(['json', 'csv', 'pdf']).optional(),
});

const periodSchema = z.object({ from: isoDate.optional(), to: isoDate.optional() });
const itc04Schema = periodSchema.extend({ table: z.enum(['4', '5A']).optional(), format: z.enum(['csv', 'json']).optional() });

/** A locked issue or return in the ledger's shape, built by the same rules as lots/ledger-read.ts. */
function asLocked(w: typeof weighings.$inferSelect, lot: typeof lots.$inferSelect): LockedWeighing | null {
  if (w.weightMg == null || (w.direction !== 'issue' && w.direction !== 'return')) return null;
  const lotTouch = lotTouchBp(lot);
  const base = { partyId: lot.karigarId, lotId: lot.id, purityPpt: lot.purityPpt, metal: lot.metal };
  if (w.direction === 'issue') return { ...base, direction: 'issue', grossMg: w.weightMg, scrapMg: 0, touchBp: w.touchBp ?? lotTouch };
  const scrap = w.kind === 'scrap';
  return {
    ...base,
    direction: 'return',
    grossMg: scrap ? 0 : w.weightMg,
    scrapMg: scrap ? w.weightMg : 0,
    stoneMg: scrap ? 0 : (w.stoneMg ?? 0),
    touchBp: scrap ? (w.touchBp ?? lotTouch) : creditTouch(w.touchBp, lotTouch, lot.creditTouchBp),
  };
}

/** Date in India for a stored time. */
export function istDate(d: Date | null | undefined): string {
  return new Date((d ?? new Date()).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** 1 April of the financial year a date falls in. */
function fyStart(iso: string): string {
  return `${financialYear(iso).slice(0, 4)}-04-01`;
}

function period(q: { from?: string; to?: string }) {
  const to = q.to ?? todayIst();
  const from = q.from ?? fyStart(to);
  if (from > to) throw new AppError('BAD_PERIOD', 'The period starts after it ends');
  return { from, to };
}

export const CA_NOTE = 'Drafted by Otto from entries signed by both sides. A CA must check it before it is filed or imported.';

export const ITC04_NOTES = [
  'ITC-04 is filed by the principal: the one who sends goods for job work. These rows are the gold this workshop gave its own karigars. When a shop sends you its gold, the shop files, and your delivery challans give it what it needs.',
  'The GST offline tool takes no CSV: paste these rows into its "Table 4" and "Table 5A" sheets from row 7, then make the JSON there.',
  'Otto does not issue a separate job-work challan for each issue yet. Challan numbers here are lot references (JW/lot/issue); replace them with your challan numbers.',
  'Quantities are in grams with two decimals, as the tool asks. Taxable value is at the owner\'s current rate, not the value on each challan.',
  'Losses are filled only for lots that are closed. Half-yearly above Rs 5 crore turnover (25 Oct and 25 Apr), otherwise once a year.',
];

/**
 * Outputs a CA can use: the record of gold held, entrusted and in hand (Kerala Trade Circular
 * 1/2025), ITC-04 rows and Tally Prime vouchers. Every sum and every row shape is from @otto/domain.
 */
@Injectable()
export class CaExportsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly settings: PaperSettingsService,
  ) {}

  /**
   * Every movement of metal Otto knows, dated by when it happened (the photo), from locked entries only.
   * Each weighing counts as the ledger counts it: net metal (stones out), fine at its own touch.
   */
  async movements(workshopId: string): Promise<StockMovement[]> {
    const rows = await this.db
      .select({ w: weighings, lot: lots })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(and(eq(weighings.workshopId, workshopId), eq(weighings.status, 'locked')));
    const out: StockMovement[] = [];
    const perLot = new Map<string, { lot: typeof lots.$inferSelect; locked: LockedWeighing[] }>();
    for (const { w, lot } of rows) {
      if (w.weightMg == null) continue;
      const on = istDate(w.capturedAt);
      const base = { on, metal: lot.metal, purityPpt: lot.purityPpt };
      const locked = asLocked(w, lot);
      if (locked) {
        out.push({ ...base, kind: w.direction === 'issue' ? 'issued' : 'returned', weightMg: metalMg(locked), fineMg: fineOf(locked), partyId: lot.karigarId });
        const entry = perLot.get(lot.id) ?? { lot, locked: [] };
        entry.locked.push(locked);
        perLot.set(lot.id, entry);
        continue;
      }
      const net = w.weightMg - (w.stoneMg ?? 0);
      const fine = fineFromTouch(net, w.touchBp ?? lotTouchBp(lot));
      out.push({ ...base, kind: w.direction === 'metal_in' ? 'received' : 'delivered', weightMg: net, fineMg: fine, partyId: null });
    }
    // A closed lot's loss is fixed on the day it closed, so it stops counting as entrusted.
    for (const { lot, locked } of perLot.values()) {
      if (lot.status !== 'closed') continue;
      const loss = lotLoss(locked);
      if (loss.lossMg !== 0 || loss.lossFineMg !== 0) out.push({ on: istDate(lot.closedAt), metal: lot.metal, kind: 'making_loss', weightMg: loss.lossMg, fineMg: loss.lossFineMg, purityPpt: lot.purityPpt, partyId: lot.karigarId });
    }
    // Hallmarking trips with grams (the Planner's record, migration 0009). Trips entered without a weight are left out.
    const trips = await this.db.select().from(hallmarkTrips).where(eq(hallmarkTrips.workshopId, workshopId));
    for (const t of trips) {
      if (t.sentMg == null || t.purityPpt == null) continue;
      const base = { metal: t.metal, purityPpt: t.purityPpt, centre: t.centre };
      out.push({ ...base, on: istDate(t.sentAt), kind: 'hallmark_out', weightMg: t.sentMg });
      if (t.receivedAt && t.backMg != null) {
        const on = istDate(t.receivedAt);
        out.push({ ...base, on, kind: 'hallmark_back', weightMg: t.backMg });
        if (t.sentMg !== t.backMg) out.push({ ...base, on, kind: 'hallmark_loss', weightMg: t.sentMg - t.backMg });
      }
    }
    return out;
  }

  async workshop(workshopId: string) {
    const [ws] = await this.db.select().from(workshops).where(eq(workshops.id, workshopId));
    if (!ws) throw notFound('Workshop');
    return ws;
  }

  async holdings(workshopId: string, q: z.infer<typeof holdingsSchema>) {
    const on = q.on ?? todayIst();
    const opening = { gold: q.openingGold ? parseWeightWide(q.openingGold) : 0, silver: q.openingSilver ? parseWeightWide(q.openingSilver) : 0 };
    const record = holdingsOn(await this.movements(workshopId), on, opening);
    const people = await this.db.select({ id: parties.id, name: parties.name }).from(parties).where(eq(parties.workshopId, workshopId));
    const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
    return { record, names, opening };
  }

  async itc04(workshopId: string, q: { from?: string; to?: string }) {
    const { from, to } = period(q);
    const ws = await this.workshop(workshopId);
    const rates: MetalRates = this.settings.rates(await this.settings.row(workshopId));
    const rows = await this.db
      .select({ w: weighings, lot: lots })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(and(eq(weighings.workshopId, workshopId), eq(weighings.status, 'locked'), inArray(weighings.direction, ['issue', 'return'])))
      .orderBy(asc(weighings.capturedAt));

    // Challan reference per issue: JW/<lot>/<n>, n counting the lot's locked issues in order.
    const issueNo = new Map<string, { number: string; date: string }>();
    const firstIssue = new Map<string, { number: string; date: string }>();
    const counter = new Map<string, number>();
    for (const { w, lot } of rows) {
      if (w.direction !== 'issue') continue;
      const n = (counter.get(lot.id) ?? 0) + 1;
      counter.set(lot.id, n);
      const ref = { number: `JW/${lot.ref}/${n}`, date: istDate(w.capturedAt) };
      issueNo.set(w.id, ref);
      if (n === 1) firstIssue.set(lot.id, ref);
    }
    const inPeriod = (d: string) => d >= from && d <= to;

    const sent: Itc04Sent[] = [];
    const received: Itc04Received[] = [];
    const lastReturn = new Map<string, number>();
    for (const { w, lot } of rows) {
      if (w.weightMg == null) continue;
      const on = istDate(w.capturedAt);
      if (!inPeriod(on)) continue;
      if (w.direction === 'issue') {
        const ch = issueNo.get(w.id)!;
        const rate = rates[lot.metal];
        sent.push({
          jobWorkerGstin: null,
          jobWorkerStateCode: ws.stateCode,
          challanNumber: ch.number,
          challanDate: ch.date,
          metal: lot.metal,
          purityPpt: lot.purityPpt,
          description: `for ${lot.item}`,
          weightMg: w.weightMg,
          taxableValuePaise: rate ? metalValueAtTouchPaise(w.weightMg, w.touchBp ?? lotTouchBp(lot), rate) : 0,
          gstBp: BULLION_GST_BP,
          interState: false,
        });
      } else {
        const original = firstIssue.get(lot.id);
        received.push({
          jobWorkerGstin: null,
          jobWorkerStateCode: ws.stateCode,
          originalChallanNumber: original?.number ?? '',
          originalChallanDate: original?.date ?? on,
          jobWorkerChallanNumber: null,
          jobWorkerChallanDate: null,
          natureOfJobWork: `Making ${lot.item}`,
          metal: lot.metal,
          purityPpt: lot.purityPpt,
          description: w.kind === 'scrap' ? `${lot.item}, scrap back` : w.stoneMg ? `${lot.item}, net of ${formatWeight(w.stoneMg)} g stones` : lot.item,
          // Net metal, as the ledger counts it: a stone-set piece without its stones.
          weightMg: w.kind === 'scrap' ? w.weightMg : w.weightMg - (w.stoneMg ?? 0),
          lossMg: null,
        });
        lastReturn.set(lot.id, received.length - 1);
      }
    }
    // A closed lot's loss goes on its last return row in the period.
    const lotIds = [...lastReturn.keys()];
    if (lotIds.length) {
      const all = await this.db.select().from(weighings).where(and(inArray(weighings.lotId, lotIds), eq(weighings.status, 'locked')));
      const closed = await this.db.select().from(lots).where(inArray(lots.id, lotIds));
      for (const lot of closed) {
        if (lot.status !== 'closed' || istDate(lot.closedAt) > to) continue;
        const locked = all.filter((w) => w.lotId === lot.id).flatMap((w) => asLocked(w, lot) ?? []);
        received[lastReturn.get(lot.id)!]!.lossMg = lotLoss(locked).lossMg;
      }
    }
    const missingRates = (['gold', 'silver'] as const).filter((m) => !rates[m] && sent.some((s) => s.metal === m));
    return {
      from,
      to,
      half: itc04Half(to),
      financialYear: financialYear(to),
      needsCaCheck: true,
      notes: missingRates.length ? [...ITC04_NOTES, `No ${missingRates.join(' or ')} rate is set, so taxable value shows 0.00 for those rows.`] : ITC04_NOTES,
      table4: { headers: [...ITC04_TABLE4_HEADERS], rows: itc04Table4Rows(sent) },
      table5a: { headers: [...ITC04_TABLE5A_HEADERS], rows: itc04Table5aRows(received) },
    };
  }

  async tally(workshopId: string, q: { from?: string; to?: string }) {
    const { from, to } = period(q);
    const ws = await this.workshop(workshopId);
    const docs = await this.db
      .select()
      .from(documents)
      .where(and(eq(documents.workshopId, workshopId), inArray(documents.kind, ['labour_bill', 'sale_bill'])))
      .orderBy(asc(documents.createdAt));
    const vouchers: TallyVoucher[] = [];
    for (const d of docs) {
      const data = d.data as { date?: string; buyer?: { name?: string }; amounts?: Record<string, unknown> | null; lines?: { sub?: string }[] };
      const date = data.date ?? istDate(d.createdAt);
      if (date < from || date > to || !data.amounts) continue;
      const a = data.amounts as { labour?: number; metalValue?: number; hallmarking?: number; tax: { cgst: number; sgst: number; igst: number }; invoiceTotal: number };
      const taxes = [
        { ledger: TALLY_LEDGERS.cgst, paise: a.tax.cgst },
        { ledger: TALLY_LEDGERS.sgst, paise: a.tax.sgst },
        { ledger: TALLY_LEDGERS.igst, paise: a.tax.igst },
      ];
      const credits =
        d.kind === 'labour_bill'
          ? [{ ledger: TALLY_LEDGERS.labour, paise: a.labour ?? 0 }, ...taxes]
          : [{ ledger: TALLY_LEDGERS.sales, paise: (a.metalValue ?? 0) + (a.labour ?? 0) }, { ledger: TALLY_LEDGERS.hallmarking, paise: a.hallmarking ?? 0 }, ...taxes];
      vouchers.push({
        voucherType: 'Sales',
        number: d.number,
        date,
        partyLedger: data.buyer?.name ?? 'Unknown party',
        narration: `${d.kind === 'labour_bill' ? 'Labour bill (SAC 9988)' : 'Sale bill (HSN 7113)'} ${d.number}. ${CA_NOTE}`,
        totalPaise: a.invoiceTotal,
        credits,
      });
    }
    return { from, to, count: vouchers.length, xml: tallyVouchersXml(ws.name, vouchers) };
  }
}

/** Opening stock can be large: up to 999999.999 g. */
function parseWeightWide(text: string): number {
  if (!/^\d{1,6}\.\d{3}$/.test(text)) throw new AppError('BAD_DATA', 'Opening stock needs three decimals, like 250.000');
  const [whole = '0', frac = '0'] = text.split('.');
  return Number(whole) * 1000 + Number(frac);
}

@Controller('papers')
export class CaExportsController {
  constructor(
    private readonly exportsService: CaExportsService,
    private readonly papers: PapersService,
  ) {}

  /** Kerala Trade Circular 1/2025: gold held, entrusted for job work and hallmarking, and in hand, on any date. */
  @Get('holdings')
  async holdings(@CurrentUser() user: AuthUser, @Query({ schema: holdingsSchema }) q: z.infer<typeof holdingsSchema>, @Res() res: Response) {
    const { record, names, opening } = await this.exportsService.holdings(user.workshopId, q);
    const name = (id: string) => names[id] ?? id;
    const format = q.format ?? 'json';
    const file = `otto-gold-held-${record.on}-check-with-CA`;
    if (format === 'csv') {
      const rows: string[][] = [['Metal', 'Line', 'Gross (g)', 'Fine (g)']];
      for (const l of record.lines) {
        const add = (label: string, mg: number, fine = '') => rows.push([l.metal, label, formatWeight(mg), fine]);
        add('Opening stock (entered by the owner)', l.openingMg);
        add('Received', l.receivedMg);
        add('Delivered', l.deliveredMg);
        add('Lost in making and hallmarking', l.lostMg);
        add('Held', l.heldMg);
        add('Entrusted for job work', l.entrustedJobWorkMg);
        add('Entrusted for hallmarking', l.entrustedHallmarkingMg);
        add('Balance in hand', l.inHandMg);
        for (const w of l.jobWorkers) add(`With job worker: ${name(w.id)}`, w.mg, formatWeight(w.fineMg));
        for (const c of l.centres) add(`At hallmarking centre: ${c.id}`, c.mg, formatWeight(c.fineMg));
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file}.csv"`);
      res.send(toCsv(rows));
      return;
    }
    if (format === 'pdf') {
      const ws = await this.exportsService.workshop(user.workshopId);
      const html = renderHoldings({
        workshop: ws.name,
        gstin: ws.gstin,
        record,
        names,
        openingNote: `Opening stock as entered by the owner: gold ${formatWeight(opening.gold)} g, silver ${formatWeight(opening.silver)} g. ${CA_NOTE}`,
      });
      const pdf = await this.papers.pdf(html, { flow: true, footer: `Gold held, entrusted and in hand, ${record.on}. Needs a CA check.` });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${file}.pdf"`);
      res.send(pdf);
      return;
    }
    const view = (mg: number) => formatWeight(mg);
    res.json({
      on: record.on,
      needsOpening: record.needsOpening,
      needsCaCheck: true,
      lines: record.lines.map((l) => ({
        metal: l.metal,
        opening: view(l.openingMg),
        received: view(l.receivedMg),
        delivered: view(l.deliveredMg),
        lost: view(l.lostMg),
        held: view(l.heldMg),
        entrustedJobWork: view(l.entrustedJobWorkMg),
        entrustedHallmarking: view(l.entrustedHallmarkingMg),
        inHand: view(l.inHandMg),
        jobWorkers: l.jobWorkers.map((w) => ({ id: w.id, name: name(w.id), weight: view(w.mg), fine: view(w.fineMg) })),
        centres: l.centres.map((c) => ({ name: c.id, weight: view(c.mg), fine: view(c.fineMg) })),
      })),
    });
  }

  /** ITC-04 rows for a period, as CSV in the offline tool's column order (one table per file) or as JSON. */
  @Get('itc04')
  async itc04(@CurrentUser() user: AuthUser, @Query({ schema: itc04Schema }) q: z.infer<typeof itc04Schema>, @Res() res: Response) {
    const out = await this.exportsService.itc04(user.workshopId, q);
    if ((q.format ?? 'csv') === 'json') {
      res.json(out);
      return;
    }
    const table = q.table ?? '4';
    const t = table === '4' ? out.table4 : out.table5a;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="otto-itc04-table${table}-${out.financialYear}-${out.half}-check-with-CA.csv"`);
    res.send(toCsv([t.headers, ...t.rows]));
  }

  /** Labour bills and sale bills in a period as Tally Prime "Import Data" XML. */
  @Get('tally')
  async tally(@CurrentUser() user: AuthUser, @Query({ schema: periodSchema }) q: z.infer<typeof periodSchema>, @Res() res: Response) {
    const out = await this.exportsService.tally(user.workshopId, q);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="otto-tally-vouchers-${out.from}-to-${out.to}-check-with-CA.xml"`);
    res.setHeader('X-Otto-Vouchers', String(out.count));
    res.send(out.xml);
  }
}
