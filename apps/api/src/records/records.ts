import { Body, Controller, Get, HttpStatus, Inject, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { formatWeight, lotLoss } from '@otto/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { Public } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { consents, disputes, lots, parties, weighings } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { todayIst } from '../lots/lots.js';

const consentSchema = z.object({ viewer: z.string().min(2).max(120), until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/**
 * The karigar's signed record. Only he can share it (from his own account link), with one viewer,
 * until a date he sets. The lender connection is simulated in this version and says so.
 */
@Injectable()
export class RecordsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly links: LinksService,
    private readonly events: EventsService,
  ) {}

  async summary(workshopId: string, partyId: string) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Record');
    const locked = await lockedWeighings(this.db, workshopId, { partyId });
    const lotRows = await this.db.select().from(lots).where(eq(lots.karigarId, partyId));
    const returnRows = await this.db
      .select({ lotId: weighings.lotId, lockedAt: weighings.lockedAt })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(and(eq(lots.karigarId, partyId), eq(weighings.direction, 'return'), eq(weighings.kind, 'piece'), eq(weighings.status, 'locked')));
    let delivered = 0;
    let onTime = 0;
    for (const l of lotRows) {
      const first = returnRows.filter((r) => r.lotId === l.id && r.lockedAt).map((r) => r.lockedAt!.toISOString().slice(0, 10)).sort()[0];
      if (!first) continue;
      delivered += 1;
      if (!l.dueDate || first <= l.dueDate) onTime += 1;
    }
    // Wastage is judged only on closed lots, where the loss is final.
    const closed = new Set(lotRows.filter((l) => l.status === 'closed').map((l) => l.id));
    const loss = lotLoss(locked.filter((w) => closed.has(w.lotId)));
    const disputeRows = await this.db
      .select({ stage: disputes.stage })
      .from(disputes)
      .innerJoin(weighings, eq(weighings.id, disputes.weighingId))
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(eq(lots.karigarId, partyId));
    return {
      party: { name: party.name, type: party.type },
      goldHandled: formatWeight(locked.filter((w) => w.direction === 'issue').reduce((s, w) => s + w.grossMg, 0)),
      lotsDelivered: delivered,
      onTimePercent: delivered ? Math.round((onTime * 100) / delivered) : null,
      wastage: loss.issuedMg ? { lossBp: loss.lossBp, agreedBp: party.wastageBp } : null,
      disputes: { total: disputeRows.length, open: disputeRows.filter((d) => d.stage !== 'closed').length },
      since: lotRows.map((l) => l.createdAt.toISOString().slice(0, 10)).sort()[0] ?? null,
      everyEntrySignedByBothSides: true,
    };
  }

  async grant(workshopId: string, partyId: string, input: z.infer<typeof consentSchema>) {
    if (input.until <= todayIst()) throw new AppError('BAD_DATE', 'The end date must be after today');
    const id = newId('cns');
    await this.db.transaction(async (tx) => {
      await tx.insert(consents).values({ id, partyId, viewer: input.viewer, until: input.until });
      await this.events.append(tx, workshopId, { type: 'consent.granted', data: { consentId: id, partyId, viewer: input.viewer, until: input.until } });
    });
    const days = Math.max(1, Math.ceil((Date.parse(`${input.until}T23:59:59+05:30`) - Date.now()) / 86_400_000));
    const token = this.links.sign({ kind: 'record', partyId, consentId: id, workshopId }, days);
    return { consentId: id, viewer: input.viewer, until: input.until, link: this.links.recordUrl(token) };
  }

  async view(token: string) {
    const claims = this.links.verify(token, 'record');
    const [c] = await this.db.select().from(consents).where(and(eq(consents.id, claims.consentId), isNull(consents.revokedAt)));
    if (!c || c.until < todayIst()) throw new AppError('CONSENT_ENDED', 'This record is no longer shared', HttpStatus.FORBIDDEN);
    return { ...(await this.summary(claims.workshopId, claims.partyId)), consent: { viewer: c.viewer, until: c.until }, lenderConnection: { simulated: true } };
  }
}

@Controller()
export class RecordsController {
  constructor(
    private readonly records: RecordsService,
    private readonly links: LinksService,
  ) {}

  /** The karigar shares his record from his own account link. */
  @Public()
  @Post('account/consents')
  grant(@Query('t') token: string, @Body({ schema: consentSchema }) body: z.infer<typeof consentSchema>) {
    const claims = this.recordsLinks(token);
    return this.records.grant(claims.workshopId, claims.partyId, body);
  }

  @Public()
  @Get('account/record')
  mine(@Query('t') token: string) {
    const claims = this.recordsLinks(token);
    return this.records.summary(claims.workshopId, claims.partyId);
  }

  @Public()
  @Get('records/:token')
  view(@Param('token') token: string) {
    return this.records.view(token);
  }

  private recordsLinks(token: string) {
    return this.links.verify(token, 'account');
  }
}

@Module({ controllers: [RecordsController], providers: [RecordsService] })
export class RecordsModule {}
