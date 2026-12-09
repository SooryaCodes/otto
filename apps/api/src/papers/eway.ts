import { Body, Controller, HttpCode, HttpStatus, Inject, Injectable, Post, Res } from '@nestjs/common';
import {
  type EwayCheck,
  type MetalRates,
  type RateMetal,
  type TripItem,
  type TripPurpose,
  ewayCheck,
  ewayPartA,
  formatRupees,
  formatWeight,
  hsnFor,
  labourBill,
  metalValueAtTouchPaise,
  parseWeight,
  purityMark,
} from '@otto/domain';
import { and, eq, inArray } from 'drizzle-orm';
import type { Response } from 'express';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, orders, parties, workshops } from '../db/schema.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { todayIst } from '../lots/lots.js';
import { PaperSettingsService } from './paper-settings.js';
import { PapersService } from './papers.js';
import { renderEwaySheet } from './sheets.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const weightText = z.string().regex(/^\d{1,5}\.\d{3}$/, 'Weight needs three decimals, like 62.000');

export const ewaySchema = z.object({
  purpose: z.enum(['issue', 'hallmarking', 'delivery']),
  /** Whole lots: for a hallmarking trip or a delivery, the pieces back from the karigar. */
  lotIds: z.array(z.string()).max(50).optional(),
  /** Exact weights, from a lot (its metal and purity) or typed with metal and purity. */
  items: z
    .array(z.object({ lotId: z.string().optional(), metal: z.enum(['gold', 'silver']).optional(), purityPpt: z.int().min(1).max(1000).optional(), weight: weightText }))
    .max(50)
    .optional(),
  documentNumber: z.string().max(40).optional(),
  documentDate: isoDate.optional(),
  deliveryPin: z.string().regex(/^[1-9][0-9]{5}$/).optional(),
  recipientGstin: z.string().regex(/^[0-9A-Z]{15}$/).optional(),
});
export type EwayRequest = z.infer<typeof ewaySchema>;

const PURPOSE_TEXT: Record<TripPurpose, string> = { issue: 'Gold given to a karigar', hallmarking: 'Hallmarking trip', delivery: 'Delivery to the shop' };

function levelText(c: EwayCheck): string {
  switch (c.level) {
    case 'required':
      return `E-way bill needed: ${formatRupees(c.totalPaise)} with tax is at or above Kerala's ${formatRupees(c.thresholdPaise)} limit.`;
    case 'near':
      return `Close to the limit: ${formatRupees(c.totalPaise)} with tax, against ${formatRupees(c.thresholdPaise)}.`;
    case 'no_rate':
      return `Set today's ${c.missingRates.join(' and ')} rate so Otto can check the ${formatRupees(c.thresholdPaise)} e-way limit.`;
    case 'not_kerala':
      return 'The ₹10 lakh e-way rule for gold is Kerala\'s; this workshop is in another state.';
    default:
      return `No e-way bill needed: ${formatRupees(c.totalPaise)} with tax, under ${formatRupees(c.thresholdPaise)}.`;
  }
}

/**
 * Kerala's e-way check for a trip at the owner's own rate, and the Part A data to file. Nothing is
 * filed: Otto warns before saving and hands over the data. All sums come from @otto/domain.
 */
@Injectable()
export class EwayService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly settings: PaperSettingsService,
  ) {}

  async check(workshopId: string, body: EwayRequest) {
    if (!body.lotIds?.length && !body.items?.length) throw new AppError('NOTHING_TO_CHECK', 'Add a lot or a weight to check');
    const [ws] = await this.db.select().from(workshops).where(eq(workshops.id, workshopId));
    const settings = await this.settings.row(workshopId);
    const rates: MetalRates = this.settings.rates(settings);

    const lotIds = [...new Set([...(body.lotIds ?? []), ...(body.items ?? []).flatMap((i) => (i.lotId ? [i.lotId] : []))])];
    const lotRows = lotIds.length ? await this.db.select().from(lots).where(and(eq(lots.workshopId, workshopId), inArray(lots.id, lotIds))) : [];
    if (lotRows.length !== lotIds.length) throw new AppError('NOT_FOUND', 'Lot not found', 404);
    const byId = new Map(lotRows.map((l) => [l.id, l]));

    const items: (TripItem & { label: string })[] = [];
    if (body.lotIds?.length) {
      const locked = await lockedWeighings(this.db, workshopId, { lotIds: body.lotIds });
      for (const id of body.lotIds) {
        const l = byId.get(id)!;
        // Pieces back from the karigar, as the ledger counts them: net of stones, at their own touch.
        const pieces = locked.filter((w) => w.lotId === id && w.direction === 'return' && w.grossMg > 0);
        const label = `Lot ${l.ref}: ${l.item}`;
        if (!pieces.length) items.push({ metal: l.metal, purityPpt: l.purityPpt, weightMg: 0, label });
        for (const w of pieces) items.push({ metal: l.metal, purityPpt: l.purityPpt, weightMg: w.grossMg - (w.stoneMg ?? 0), touchBp: w.touchBp ?? null, label });
      }
    }
    for (const i of body.items ?? []) {
      const l = i.lotId ? byId.get(i.lotId) : undefined;
      const metal: RateMetal = l?.metal ?? i.metal ?? 'gold';
      const purityPpt = l?.purityPpt ?? i.purityPpt;
      if (!purityPpt) throw new AppError('BAD_DATA', 'Give the purity for a weight that is not from a lot');
      items.push({ metal, purityPpt, weightMg: parseWeight(i.weight), label: l ? `Lot ${l.ref}: ${l.item}` : purityMark(metal, purityPpt) });
    }

    // A delivery to a shop that has the maker hallmark is a sale: labour travels on the same bill.
    let isSale = false;
    let labourPaise = 0;
    let recipient: string | null = null;
    if (body.purpose === 'delivery') {
      const orderIds = [...new Set(lotRows.flatMap((l) => (l.orderId ? [l.orderId] : [])))];
      const shops = orderIds.length ? await this.db.select({ shop: parties }).from(orders).innerJoin(parties, eq(parties.id, orders.shopId)).where(inArray(orders.id, orderIds)) : [];
      const shop = shops[0]?.shop;
      if (shop) {
        recipient = shop.name;
        isSale = shop.whoHallmarks === 'maker';
        // Gold at the gold rate, silver at the shop's silver rate (none agreed: no silver labour on the bill).
        const netOf = (m: 'gold' | 'silver') => items.filter((i) => i.metal === m).reduce((s, i) => s + i.weightMg, 0);
        if (isSale) labourPaise = labourBill({ netMg: netOf('gold'), ratePaisePerGram: shop.labourPaisePerGram }).labour + labourBill({ netMg: netOf('silver'), ratePaisePerGram: shop.silverLabourPaisePerGram ?? 0 }).labour;
      }
    }

    const check = ewayCheck({ items, rates, stateCode: ws?.stateCode ?? null, labourPaise });
    const kind = body.purpose === 'issue' ? 'metal' : 'piece';
    const metals = [...new Set(items.map((i) => i.metal))];
    const partA = ewayPartA({
      supplierGstin: ws?.gstin ?? null,
      dispatchPin: settings.pinCode,
      recipientGstin: body.recipientGstin ?? null,
      deliveryPin: body.deliveryPin ?? null,
      documentNumber: body.documentNumber ?? '',
      documentDate: body.documentDate ?? todayIst(),
      valuePaise: check.totalPaise,
      hsn: metals.length === 1 ? hsnFor(metals[0]!, kind) : '7113',
      purpose: body.purpose,
      isSale,
    });
    const rateOf = (m: RateMetal) => rates[m];
    const view = {
      purpose: body.purpose,
      level: check.level,
      warn: check.warn,
      message: levelText(check),
      weight: formatWeight(check.weightMg),
      goodsPaise: check.goodsPaise,
      labourPaise: check.labourPaise,
      taxPaise: check.taxPaise,
      totalPaise: check.totalPaise,
      totalText: formatRupees(check.totalPaise),
      thresholdPaise: check.thresholdPaise,
      missingRates: check.missingRates,
      isSale,
      recipient,
      rates: { gold: rateOf('gold') ?? null, silver: rateOf('silver') ?? null, date: settings.rateDate },
      items: items.map((i) => {
        const r = rateOf(i.metal);
        return { label: i.label, metal: i.metal, purityPpt: i.purityPpt, weight: formatWeight(i.weightMg), valuePaise: r ? metalValueAtTouchPaise(i.weightMg, i.touchBp ?? i.purityPpt * 10, r) : null };
      }),
      partA,
      needsCaCheck: true,
    };
    return { view, check, workshopName: ws?.name ?? 'Workshop' };
  }
}

@Controller('papers/eway')
export class EwayController {
  constructor(
    private readonly eway: EwayService,
    private readonly papers: PapersService,
  ) {}

  /** Before saving an issue, a hallmarking trip or a delivery: is an e-way bill needed, and the Part A data if so. */
  @Post('check')
  @HttpCode(HttpStatus.OK)
  async check(@CurrentUser() user: AuthUser, @Body({ schema: ewaySchema }) body: EwayRequest) {
    return (await this.eway.check(user.workshopId, body)).view;
  }

  /** The same, as a printable A4 sheet. */
  @Post('sheet')
  @HttpCode(HttpStatus.OK)
  async sheet(@CurrentUser() user: AuthUser, @Body({ schema: ewaySchema }) body: EwayRequest, @Res() res: Response) {
    const { view: r, check, workshopName } = await this.eway.check(user.workshopId, body);
    const rate = (m: 'gold' | 'silver') => {
      const x = r.rates[m];
      return x ? `${m} ${formatRupees(x.paisePerGram)}/g for ${x.purityPpt}` : null;
    };
    const html = renderEwaySheet({
      workshop: workshopName,
      purposeText: PURPOSE_TEXT[r.purpose],
      date: todayIst(),
      items: r.items.map((i) => ({ label: `${i.label} (${purityMark(i.metal, i.purityPpt)})`, weight: i.weight, value: i.valuePaise == null ? 'no rate' : formatRupees(i.valuePaise) })),
      rateText: `Owner's rate${r.rates.date ? ` of ${r.rates.date}` : ''}: ${[rate('gold'), rate('silver')].filter(Boolean).join(', ') || 'not set'}.`,
      check,
      partA: r.partA,
      levelText: r.message,
    });
    const pdf = await this.papers.pdf(html, { flow: true, footer: 'E-way bill Part A data, drafted by Otto. Needs a CA check.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="otto-eway-part-a-${todayIst()}.pdf"`);
    res.send(pdf);
  }
}
