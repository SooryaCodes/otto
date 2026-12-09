import { Body, Controller, HttpStatus, Inject, Injectable, Post } from '@nestjs/common';
import { BIS_PURITY_LINE, financialYear, formatRupees, formatWeight, isHuidSellable, metalValuePaise, purityMark, rupeesInWords, saleBillPlan } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { documents, orders, parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { todayIst } from '../lots/lots.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { HuidsService } from './huids.js';
import { PaperSettingsService } from './paper-settings.js';
import { PapersService } from './papers.js';
import { type PaperData, renderPaper } from './templates.js';

/** One A4 page holds this many article lines. */
const MAX_LINES = 12;

export const saleBillSchema = z.object({
  huidIds: z.array(z.string()).min(1).max(MAX_LINES),
  shopId: z.string().optional(),
  /** Hallmarking charges for the bill, from the hallmarking centre's invoice. */
  hallmarkingPaise: z.int().min(0).max(100_000_000).optional(),
  soldTo: z.enum(['jeweller', 'consumer']).optional(),
  /** Making charge for silver pieces, paise per gram. Without it, the shop's silver rate; with none agreed, no silver labour (never the gold rate). */
  silverLabourPaisePerGram: z.int().min(0).max(10_000_000).optional(),
});

/**
 * Sale bill (HSN 7113, 3%) for hallmarked pieces when this workshop hallmarks: one line per article
 * with its HUID, net weight, purity in carat and fineness, the hallmarking charges and the line BIS
 * asks for. The pieces' HUIDs move to sold, each with an event.
 */
@Injectable()
export class SaleBillService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly events: EventsService,
    private readonly papers: PapersService,
    private readonly huidsService: HuidsService,
    private readonly settings: PaperSettingsService,
  ) {}

  async create(user: AuthUser, body: z.infer<typeof saleBillSchema>) {
    if (user.role !== 'owner') throw new AppError('OWNER_ONLY', 'Only the owner can make a sale bill', HttpStatus.FORBIDDEN);
    const ids = [...new Set(body.huidIds)];
    const rows = await this.huidsService.rows(user.workshopId, ids);
    if (rows.length !== ids.length) throw notFound('HUID');
    const notInStock = rows.filter((r) => !isHuidSellable(r.h.status));
    if (notInStock.length) throw new AppError('HUID_NOT_IN_STOCK', 'Only pieces in stock can go on a sale bill', HttpStatus.CONFLICT, { huids: notInStock.map((r) => ({ huid: r.h.huid, status: r.h.status })) });
    const noWeight = rows.filter((r) => r.h.weightMg == null);
    if (noWeight.length) throw new AppError('NO_WEIGHT', 'Add each piece\'s net weight from the hallmarking receipt first', HttpStatus.BAD_REQUEST, { huids: noWeight.map((r) => r.h.huid) });

    let shopId = body.shopId ?? null;
    if (!shopId) {
      const orderId = rows.find((r) => r.lot.orderId)?.lot.orderId;
      if (orderId) shopId = (await this.db.select({ shopId: orders.shopId }).from(orders).where(eq(orders.id, orderId)))[0]?.shopId ?? null;
    }
    if (!shopId) throw new AppError('NO_BUYER', 'Choose the shop this bill is for');
    const [shop] = await this.db.select().from(parties).where(and(eq(parties.workshopId, user.workshopId), eq(parties.id, shopId)));
    if (!shop || shop.type !== 'shop') throw new AppError('NO_BUYER', 'Choose the shop this bill is for');

    const settings = await this.settings.row(user.workshopId);
    const rates = this.settings.rates(settings);
    const plan = saleBillPlan({
      articles: rows.map((r) => ({ description: r.h.article, huid: r.h.huid, metal: r.h.metal, purityPpt: r.h.purityPpt, netMg: r.h.weightMg!, labourPaisePerGram: r.h.metal === 'silver' ? (body.silverLabourPaisePerGram ?? shop.silverLabourPaisePerGram ?? 0) : undefined })),
      rates,
      labourPaisePerGram: shop.labourPaisePerGram,
      hallmarkingPaise: body.hallmarkingPaise ?? 0,
    });
    if (plan.missingRates.length) throw new AppError('NO_RATE', `Set today's ${plan.missingRates.join(' and ')} rate first`, HttpStatus.BAD_REQUEST, { missingRates: plan.missingRates });

    const [ws] = await this.db.select().from(workshops).where(eq(workshops.id, user.workshopId));
    const date = todayIst();
    const fy = financialYear(date);
    const id = newId('doc');
    const fileKey = `${user.workshopId}/papers/${id}.pdf`;

    return this.db.transaction(async (tx) => {
      const count = await tx.$count(documents, and(eq(documents.workshopId, user.workshopId), eq(documents.kind, 'sale_bill')));
      const number = `${ws!.invoicePrefix}/SB/${fy}/${String(count + 1).padStart(4, '0')}`;
      const lotRef = new Map(rows.map((r) => [r.h.id, r.lot.ref]));
      const taxLines = plan.tax.igst
        ? [{ label: 'IGST 3%', value: formatRupees(plan.tax.igst) }]
        : [
            { label: 'CGST 1.5%', value: formatRupees(plan.tax.cgst) },
            { label: 'SGST 1.5%', value: formatRupees(plan.tax.sgst) },
          ];
      const data: PaperData = {
        kind: 'sale_bill',
        title: 'Tax invoice',
        copy: 'Hallmarked jewellery · original for recipient',
        number,
        date,
        seller: { name: ws!.name, address: ws!.address ?? '', gstin: ws!.gstin, pan: ws!.pan, stateCode: ws!.stateCode },
        buyer: { name: shop.name, address: 'Address on file', gstin: null, pan: null, stateCode: ws!.stateCode },
        lines: plan.lines.map((l, i) => {
          const rate = rates[l.metal]!;
          return {
            item: l.description,
            sub: `HUID ${l.huid} · ${purityMark(l.metal, l.purityPpt)} · HSN 7113 · Lot ${lotRef.get(rows[i]!.h.id)} · making ${formatRupees(l.labour)}`,
            qty: '1',
            weight: `${formatWeight(l.netMg)} g`,
            rate: `${formatRupees(metalValuePaise(1000, l.purityPpt, rate))}/g`,
            amount: formatRupees(l.metalValue),
          };
        }),
        totals: [
          { label: 'Metal value', value: formatRupees(plan.metalValue) },
          { label: 'Making charges', value: formatRupees(plan.labour) },
          { label: 'Hallmarking charges', value: formatRupees(plan.hallmarking) },
          ...taxLines,
          { label: 'Invoice total', value: formatRupees(plan.invoiceTotal), grand: true },
        ],
        words: rupeesInWords(plan.invoiceTotal),
        notes: [BIS_PURITY_LINE, `Metal at the owner's rate${settings.rateDate ? ` of ${settings.rateDate}` : ''}. GST rates are settings; confirm them with your CA.`],
        footer: number,
      };
      await this.files.put(fileKey, await this.papers.pdf(renderPaper(data)), 'application/pdf');
      const firstLot = rows[0]!.lot.id;
      await tx.insert(documents).values({ id, workshopId: user.workshopId, lotId: firstLot, kind: 'sale_bill', number, data: { ...data, amounts: plan, huidIds: ids }, fileKey, status: 'approved' });
      await this.events.append(tx, user.workshopId, { type: 'document.created', lotId: firstLot, data: { documentId: id, kind: 'sale_bill', number, total: plan.invoiceTotal, huids: rows.map((r) => r.h.huid), by: user.id } });
      for (const r of rows) await this.huidsService.move(tx, user.workshopId, r.h, 'sold', { soldTo: body.soldTo ?? 'jeweller', documentId: id, by: user.id });
      return { id, kind: 'sale_bill' as const, number, total: plan.invoiceTotal, totalText: formatRupees(plan.invoiceTotal), url: await this.files.url(fileKey), huids: rows.map((r) => r.h.huid) };
    });
  }
}

@Controller('papers/sale-bills')
export class SaleBillController {
  constructor(private readonly saleBills: SaleBillService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: saleBillSchema }) body: z.infer<typeof saleBillSchema>) {
    return this.saleBills.create(user, body);
  }
}
