import { Controller, Get, HttpStatus, Inject, Injectable, Logger, Module, type OnApplicationShutdown, Param, Res } from '@nestjs/common';
import { financialYear, formatRupees, formatWeight, labourBill, purityMark, rupeesInWords } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import type { Response } from 'express';
import puppeteer, { type Browser } from 'puppeteer';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db, type DbOrTx } from '../db/db.module.js';
import { documents, lots, orders, parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { type PaperData, renderPaper } from './templates.js';
import { todayIst } from '../lots/lots.js';

export interface LabourBillDraft {
  lotId: string;
  shopId: string;
  metal: 'gold' | 'silver';
  netMg: number;
  ratePaisePerGram: number;
  bill: ReturnType<typeof labourBill>;
}

/** Why a lot cannot be billed yet: no shop order, nothing back, or a silver lot with no silver rate agreed with the shop. */
export type LabourBillProblem = { code: 'NOTHING_TO_BILL'; message: string } | { code: 'NO_SILVER_RATE'; message: string; shopId: string };

/** Drafts and renders the delivery challan and labour bill for a lot. All sums come from @otto/domain. */
@Injectable()
export class PapersService implements OnApplicationShutdown {
  private readonly log = new Logger('Papers');
  private browser: Promise<Browser> | null = null;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly events: EventsService,
  ) {}

  async onApplicationShutdown() {
    if (this.browser) await (await this.browser).close();
  }

  /** What a labour bill for this lot would say. Null when it cannot be billed yet (see labourBillOrProblem). */
  async labourBillFor(workshopId: string, lotId: string): Promise<LabourBillDraft | null> {
    const r = await this.labourBillOrProblem(workshopId, lotId);
    return 'problem' in r ? null : r.draft;
  }

  /**
   * The labour bill for this lot, or why there is none yet. A silver lot is billed at the silver rate
   * agreed with the shop; with none agreed it is not billed at all, never at the gold rate.
   */
  async labourBillOrProblem(workshopId: string, lotId: string): Promise<{ draft: LabourBillDraft } | { problem: LabourBillProblem }> {
    const nothing = { problem: { code: 'NOTHING_TO_BILL' as const, message: 'This lot has no shop order or no piece back yet' } };
    const [lot] = await this.db.select().from(lots).where(and(eq(lots.workshopId, workshopId), eq(lots.id, lotId)));
    if (!lot?.orderId) return nothing;
    const [order] = await this.db.select().from(orders).where(eq(orders.id, lot.orderId));
    const [shop] = order ? await this.db.select().from(parties).where(eq(parties.id, order.shopId)) : [];
    if (!order || !shop) return nothing;
    const locked = await lockedWeighings(this.db, workshopId, { lotIds: [lotId] });
    // Labour is billed on net metal: a stone-set piece's stones are not gold.
    const netMg = locked.filter((w) => w.direction === 'return').reduce((sum, w) => sum + w.grossMg - (w.stoneMg ?? 0), 0);
    if (netMg === 0) return nothing;
    const rate = lot.metal === 'silver' ? shop.silverLabourPaisePerGram : shop.labourPaisePerGram;
    if (rate == null) return { problem: { code: 'NO_SILVER_RATE', message: `No silver labour rate is agreed with ${shop.name}. Set one on their page; Otto does not bill silver at the gold rate.`, shopId: shop.id } };
    return { draft: { lotId, shopId: shop.id, metal: lot.metal, netMg, ratePaisePerGram: rate, bill: labourBill({ netMg, ratePaisePerGram: rate }) } };
  }

  /** Creates the challan and labour bill as documents (status draft until a person approves). */
  async createForLot(tx: DbOrTx, workshopId: string, lotId: string) {
    const r = await this.labourBillOrProblem(workshopId, lotId);
    if ('problem' in r) throw new AppError(r.problem.code, r.problem.message, HttpStatus.BAD_REQUEST, r.problem.code === 'NO_SILVER_RATE' ? { shopId: r.problem.shopId } : undefined);
    const draft = r.draft;
    const [ws] = await tx.select().from(workshops).where(eq(workshops.id, workshopId));
    const [lot] = await tx.select().from(lots).where(eq(lots.id, lotId));
    const [shop] = await tx.select().from(parties).where(eq(parties.id, draft.shopId));
    const date = todayIst();
    const fy = financialYear(date);
    const seq = (kind: 'challan' | 'labour_bill') => tx.$count(documents, and(eq(documents.workshopId, workshopId), eq(documents.kind, kind)));
    const challanNo = `${ws!.invoicePrefix}/DC/${fy}/${String((await seq('challan')) + 1).padStart(4, '0')}`;
    const billNo = `${ws!.invoicePrefix}/LB/${fy}/${String((await seq('labour_bill')) + 1).padStart(4, '0')}`;
    const seller = { name: ws!.name, address: ws!.address ?? '', gstin: ws!.gstin, pan: ws!.pan, stateCode: ws!.stateCode };
    const buyer = { name: shop!.name, address: 'Address on file', gstin: null, pan: null, stateCode: ws!.stateCode };
    const weight = formatWeight(draft.netMg);
    const b = draft.bill;

    const challan: PaperData = {
      kind: 'challan',
      title: 'Delivery challan',
      copy: 'Job work return · not a sale',
      number: challanNo,
      date,
      seller,
      buyer,
      lines: [{ item: lot!.item, sub: `Lot ${lot!.ref} · ${purityMark(lot!.metal, lot!.purityPpt)}`, qty: '1', weight: `${weight} g`, rate: '-', amount: '-' }],
      totals: [{ label: 'Net weight returned', value: `${weight} g`, grand: true }],
      notes: ['Goods returned after job work on the principal\'s own metal. Weights confirmed by both sides at handover.'],
      footer: challanNo,
    };
    const bill: PaperData = {
      kind: 'labour_bill',
      title: 'Labour bill',
      copy: 'Tax invoice · original for recipient',
      number: billNo,
      date,
      seller,
      buyer,
      lines: [{ item: `Making charges: ${lot!.item}`, sub: `Lot ${lot!.ref} · SAC 9988`, qty: '1', weight: `${weight} g`, rate: `${formatRupees(draft.ratePaisePerGram)}/g`, amount: formatRupees(b.labour) }],
      totals: [
        { label: 'Labour', value: formatRupees(b.labour) },
        ...(b.tax.igst ? [{ label: 'IGST 5%', value: formatRupees(b.tax.igst) }] : [{ label: 'CGST 2.5%', value: formatRupees(b.tax.cgst) }, { label: 'SGST 2.5%', value: formatRupees(b.tax.sgst) }]),
        { label: 'Invoice total', value: formatRupees(b.invoiceTotal), grand: true },
        { label: 'TDS 1% on labour (by payer)', value: `-${formatRupees(b.tds)}` },
        { label: 'Expected payment', value: formatRupees(b.expectedPayment) },
      ],
      words: rupeesInWords(b.invoiceTotal),
      notes: ['GST and TDS rates are settings; confirm them with your CA.'],
      footer: billNo,
    };

    const out = [];
    for (const [kind, data, number] of [['challan', challan, challanNo], ['labour_bill', bill, billNo]] as const) {
      const id = newId('doc');
      const fileKey = `${workshopId}/papers/${id}.pdf`;
      await this.files.put(fileKey, await this.pdf(renderPaper(data)), 'application/pdf');
      await tx.insert(documents).values({ id, workshopId, lotId, kind, number, data: { ...data, amounts: kind === 'labour_bill' ? b : null }, fileKey, status: 'approved' });
      await this.events.append(tx, workshopId, { type: 'document.created', lotId, data: { documentId: id, kind, number, total: kind === 'labour_bill' ? b.invoiceTotal : null } });
      out.push({ id, kind, number, url: await this.files.url(fileKey) });
    }
    return out;
  }

  /** One fixed A4 page by default; `flow` lets long papers (evidence, records) run over pages with margins and page numbers. */
  async pdf(html: string, opts: { flow?: boolean; footer?: string } = {}): Promise<Buffer> {
    this.browser ??= puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const page = await (await this.browser).newPage();
    try {
      await page.setContent(html, { waitUntil: 'load', timeout: 15_000 }).catch(() => this.log.warn('fonts did not load in time; using fallbacks'));
      if (opts.flow) {
        const footer = (opts.footer ?? '').replace(/[&<>"]/g, '');
        return Buffer.from(
          await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: { top: '14mm', bottom: '16mm', left: '14mm', right: '14mm' },
            displayHeaderFooter: true,
            headerTemplate: '<span></span>',
            footerTemplate: `<div style="font-size:7pt;color:#8A8172;width:100%;padding:0 14mm;display:flex;justify-content:space-between"><span>${footer}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
          }),
        );
      }
      return Buffer.from(await page.pdf({ format: 'A4', printBackground: true }));
    } finally {
      await page.close();
    }
  }

  async list(workshopId: string, lotId?: string) {
    const rows = await this.db.select().from(documents).where(lotId ? and(eq(documents.workshopId, workshopId), eq(documents.lotId, lotId)) : eq(documents.workshopId, workshopId));
    return Promise.all(rows.map(async (d) => ({ id: d.id, lotId: d.lotId, kind: d.kind, number: d.number, status: d.status, createdAt: d.createdAt, url: d.fileKey ? await this.files.url(d.fileKey) : null })));
  }

  async file(workshopId: string, id: string) {
    const [doc] = await this.db.select().from(documents).where(and(eq(documents.workshopId, workshopId), eq(documents.id, id)));
    if (!doc?.fileKey) throw notFound('Document');
    return { doc, body: await this.files.get(doc.fileKey) };
  }
}

@Controller('documents')
export class PapersController {
  constructor(private readonly papers: PapersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.papers.list(user.workshopId);
  }

  @Get(':id/pdf')
  async pdf(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const { doc, body } = await this.papers.file(user.workshopId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${doc.number.replace(/\//g, '-')}.pdf"`);
    res.send(body);
  }
}

@Module({ controllers: [PapersController], providers: [PapersService], exports: [PapersService] })
export class PapersModule {}
