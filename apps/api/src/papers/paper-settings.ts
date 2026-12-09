import { Body, Controller, Get, HttpStatus, Inject, Injectable, Patch } from '@nestjs/common';
import { KERALA_EWAY_THRESHOLD_PAISE, KERALA_STATE_CODE, type MetalRates, formatRupees, purityMark } from '@otto/domain';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db, type DbOrTx } from '../db/db.module.js';
import { workshopPaperSettings, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { todayIst } from '../lots/lots.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// Up to ₹10,00,000 a gram, in paise: far above any real rate, well inside an integer.
const rate = z.object({ paisePerGram: z.int().min(0).max(100_000_000).nullable(), purityPpt: z.int().min(1).max(1000).optional() });

/** PATCH: written out with .optional() and no defaults, so a partial update never resets a field. */
export const paperSettingsPatch = z.object({
  pinCode: z.string().regex(/^[1-9][0-9]{5}$/).nullable().optional(),
  gold: rate.optional(),
  silver: rate.optional(),
  date: isoDate.optional(),
});

type Row = typeof workshopPaperSettings.$inferSelect;

/** `label` is the purity the rate was saved for ("24K 999", "Silver 925"): the apps label the rate from it, never a fixed 22K. */
function rateView(metal: 'gold' | 'silver', paise: number | null, purityPpt: number) {
  return paise == null ? null : { paisePerGram: paise, purityPpt, label: purityMark(metal, purityPpt), text: `${formatRupees(paise)}/g` };
}

/** The owner's own rate for the day (Otto uses no outside price feed) and the workshop's PIN code. */
@Injectable()
export class PaperSettingsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
  ) {}

  async row(workshopId: string, db: DbOrTx = this.db): Promise<Row> {
    const [row] = await db.select().from(workshopPaperSettings).where(eq(workshopPaperSettings.workshopId, workshopId));
    return (
      row ?? { workshopId, pinCode: null, goldRatePaisePerGram: null, goldRatePurityPpt: 916, silverRatePaisePerGram: null, silverRatePurityPpt: 999, rateDate: null, updatedAt: new Date(0) }
    );
  }

  rates(row: Row): MetalRates {
    return {
      gold: row.goldRatePaisePerGram == null ? null : { paisePerGram: row.goldRatePaisePerGram, purityPpt: row.goldRatePurityPpt, date: row.rateDate },
      silver: row.silverRatePaisePerGram == null ? null : { paisePerGram: row.silverRatePaisePerGram, purityPpt: row.silverRatePurityPpt, date: row.rateDate },
    };
  }

  async view(workshopId: string) {
    const [ws] = await this.db.select({ stateCode: workshops.stateCode }).from(workshops).where(eq(workshops.id, workshopId));
    if (!ws) throw notFound('Workshop');
    const row = await this.row(workshopId);
    return {
      pinCode: row.pinCode,
      stateCode: ws.stateCode,
      rates: {
        gold: rateView('gold', row.goldRatePaisePerGram, row.goldRatePurityPpt),
        silver: rateView('silver', row.silverRatePaisePerGram, row.silverRatePurityPpt),
        date: row.rateDate,
        isToday: row.rateDate === todayIst(),
      },
      eway: { applies: ws.stateCode == null || ws.stateCode === KERALA_STATE_CODE, thresholdPaise: KERALA_EWAY_THRESHOLD_PAISE, thresholdText: formatRupees(KERALA_EWAY_THRESHOLD_PAISE) },
    };
  }

  async update(user: AuthUser, body: z.infer<typeof paperSettingsPatch>) {
    if (user.role !== 'owner') throw new AppError('OWNER_ONLY', 'Only the owner can change the rate and the PIN code', HttpStatus.FORBIDDEN);
    await this.db.transaction(async (tx) => {
      const before = await this.row(user.workshopId, tx);
      const next: Row = { ...before, updatedAt: new Date() };
      if (body.pinCode !== undefined) next.pinCode = body.pinCode;
      if (body.gold) {
        next.goldRatePaisePerGram = body.gold.paisePerGram;
        if (body.gold.purityPpt !== undefined) next.goldRatePurityPpt = body.gold.purityPpt;
      }
      if (body.silver) {
        next.silverRatePaisePerGram = body.silver.paisePerGram;
        if (body.silver.purityPpt !== undefined) next.silverRatePurityPpt = body.silver.purityPpt;
      }
      const ratesChanged = !!(body.gold || body.silver);
      if (body.date !== undefined) next.rateDate = body.date;
      else if (ratesChanged) next.rateDate = todayIst();
      await tx.insert(workshopPaperSettings).values(next).onConflictDoUpdate({ target: workshopPaperSettings.workshopId, set: { ...next } });
      const pick = (r: Row) => ({ pinCode: r.pinCode, gold: r.goldRatePaisePerGram, goldPurityPpt: r.goldRatePurityPpt, silver: r.silverRatePaisePerGram, silverPurityPpt: r.silverRatePurityPpt, date: r.rateDate });
      await this.events.append(tx, user.workshopId, { type: 'workshop.paper_settings_updated', data: { before: pick(before), after: pick(next), by: user.id } });
    });
    return this.view(user.workshopId);
  }
}

@Controller('workshop/papers')
export class PaperSettingsController {
  constructor(private readonly settings: PaperSettingsService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.settings.view(user.workshopId);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body({ schema: paperSettingsPatch }) body: z.infer<typeof paperSettingsPatch>) {
    return this.settings.update(user, body);
  }
}
