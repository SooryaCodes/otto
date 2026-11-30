import { Body, Controller, Get, HttpStatus, Inject, Module, Patch } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';

const patchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  gstin: z.string().regex(/^[0-9A-Z]{15}$/).nullable().optional(),
  pan: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/).nullable().optional(),
  address: z.string().max(300).nullable().optional(),
  stateCode: z.string().regex(/^[0-9]{2}$/).nullable().optional(),
  invoicePrefix: z.string().regex(/^[A-Z0-9]{1,6}$/).optional(),
  scale: z.object({ decimals: z.union([z.literal(2), z.literal(3)]), capacityMg: z.int().min(1_000).max(100_000_000) }).optional(),
});

function view(w: typeof workshops.$inferSelect) {
  return {
    id: w.id,
    name: w.name,
    gstin: w.gstin,
    pan: w.pan,
    address: w.address,
    stateCode: w.stateCode,
    invoicePrefix: w.invoicePrefix,
    isDemo: w.isDemo,
    scale: { decimals: w.scaleDecimals, capacityMg: w.scaleCapacityMg },
  };
}

/** The workshop's own settings: its details for papers, and its scale (which the Checker uses). */
@Controller('workshop')
export class WorkshopController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
  ) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const [w] = await this.db.select().from(workshops).where(eq(workshops.id, user.workshopId));
    if (!w) throw notFound('Workshop');
    return view(w);
  }

  @Patch()
  async update(@CurrentUser() user: AuthUser, @Body({ schema: patchSchema }) body: z.infer<typeof patchSchema>) {
    if (user.role !== 'owner') throw new AppError('OWNER_ONLY', 'Only the owner can change the workshop settings', HttpStatus.FORBIDDEN);
    const { scale, ...rest } = body;
    const values: Partial<typeof workshops.$inferInsert> = { ...rest };
    if (scale) {
      values.scaleDecimals = scale.decimals;
      values.scaleCapacityMg = scale.capacityMg;
    }
    return this.db.transaction(async (tx) => {
      const [w] = await tx.update(workshops).set(values).where(eq(workshops.id, user.workshopId)).returning();
      if (!w) throw notFound('Workshop');
      await this.events.append(tx, user.workshopId, { type: 'workshop.updated', data: { fields: Object.keys(body), by: user.id } });
      return view(w);
    });
  }
}

@Module({ controllers: [WorkshopController] })
export class WorkshopModule {}
