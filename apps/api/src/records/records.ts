import { Body, Controller, Get, HttpStatus, Inject, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { formatWeight, lotLoss, shareWords } from '@otto/domain';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { Public } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, consents, disputes, grievances, lots, messages, parties, privacyAcks, settlements, weighings, numberChanges } from '../db/schema.js';
import { moneyWithConfirmations } from '../money/money-read.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { todayIst } from '../lots/lots.js';
import { trustId } from '../trust/ids.js';
import { PrivacyService } from '../trust/privacy.service.js';

/** Whole days from now to the end of `until` in India, at least one. */
function daysUntil(until: string): number {
  return Math.max(1, Math.ceil((Date.parse(`${until}T23:59:59+05:30`) - Date.now()) / 86_400_000));
}

const consentSchema = z.object({
  viewer: z.string().min(2).max(120),
  until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** The share words he was shown (shareWords in @otto/domain): their language, version and SHA-256. */
  lang: z.enum(['en', 'ml', 'hi', 'bn', 'ta']).optional(),
  textVersion: z.string().max(80).optional(),
  textSha256: z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
});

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
    private readonly privacy: PrivacyService,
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
    // Checked, not assumed: every locked weighing carries his own OK as the receiving side.
    const lockedIds = (
      await this.db
        .select({ id: weighings.id })
        .from(weighings)
        .innerJoin(lots, eq(lots.id, weighings.lotId))
        .where(and(eq(lots.karigarId, partyId), eq(weighings.status, 'locked')))
    ).map((r) => r.id);
    const signed = new Set(
      lockedIds.length
        ? (
            await this.db
              .select({ id: confirmations.weighingId })
              .from(confirmations)
              .where(and(inArray(confirmations.weighingId, lockedIds), eq(confirmations.side, 'receiver'), eq(confirmations.decision, 'ok'), eq(confirmations.partyId, partyId)))
          ).map((r) => r.id)
        : [],
    );
    const disputeRows = await this.db
      .select({ stage: disputes.stage })
      .from(disputes)
      .innerJoin(weighings, eq(weighings.id, disputes.weighingId))
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(eq(lots.karigarId, partyId));
    return {
      party: { name: party.name, type: party.type },
      goldHandled: formatWeight(locked.filter((w) => w.direction === 'issue' && (w.metal ?? 'gold') === 'gold').reduce((s, w) => s + w.grossMg, 0)),
      lotsDelivered: delivered,
      onTimePercent: delivered ? Math.round((onTime * 100) / delivered) : null,
      wastage: loss.issuedMg ? { lossBp: loss.lossBp, agreedBp: party.wastageBp } : null,
      disputes: { total: disputeRows.length, open: disputeRows.filter((d) => d.stage !== 'closed').length },
      since: lotRows.map((l) => l.createdAt.toISOString().slice(0, 10)).sort()[0] ?? null,
      everyEntrySignedByBothSides: lockedIds.every((id) => signed.has(id)),
    };
  }

  async grant(workshopId: string, partyId: string, input: z.infer<typeof consentSchema>) {
    if (input.until <= todayIst()) throw new AppError('BAD_DATE', 'The end date must be after today');
    // A guardian's OK for anyone under 18, then the privacy notice, before he shares anything.
    await this.privacy.assertCanConfirm(partyId);
    const p = await this.privacy.party(workshopId, partyId);
    const words = shareWords(input.lang ?? p.language);
    // Words sent back must be the ones this API shows; without them, the words in his own language are recorded.
    if (input.textVersion || input.textSha256) this.privacy.verify(words, { version: input.textVersion ?? '', sha256: input.textSha256 ?? '' });
    const id = newId('cns');
    await this.db.transaction(async (tx) => {
      await tx.insert(consents).values({ id, partyId, viewer: input.viewer, until: input.until, lang: words.lang, textVersion: words.version, textSha256: words.sha256 });
      await tx.insert(privacyAcks).values({ id: trustId('ack'), workshopId, partyId, kind: 'share', subject: 'self', decision: 'agreed', version: words.version, lang: words.lang, text: words.text, textSha256: words.sha256, channel: 'link' });
      await this.events.append(tx, workshopId, { type: 'consent.granted', data: { consentId: id, partyId, viewer: input.viewer, until: input.until, textVersion: words.version, textSha256: words.sha256 } });
    });
    const token = this.links.sign({ kind: 'record', partyId, consentId: id, workshopId }, daysUntil(input.until));
    return { consentId: id, viewer: input.viewer, until: input.until, link: this.links.recordUrl(token) };
  }

  /** Everyone the karigar has shared his record with, newest first, and whether each share is still live. */
  async listConsents(workshopId: string, partyId: string) {
    const rows = await this.db.select().from(consents).where(eq(consents.partyId, partyId)).orderBy(desc(consents.createdAt));
    const today = todayIst();
    return rows.map((c) => {
      const status = c.revokedAt ? ('revoked' as const) : c.until < today ? ('ended' as const) : ('active' as const);
      return {
        id: c.id,
        viewer: c.viewer,
        until: c.until,
        grantedAt: c.createdAt.toISOString(),
        revokedAt: c.revokedAt?.toISOString() ?? null,
        status,
        // Links are signed, not stored, so an active share's link is signed again for him to resend.
        link: status === 'active' ? this.links.recordUrl(this.links.sign({ kind: 'record', partyId, consentId: c.id, workshopId }, daysUntil(c.until))) : null,
      };
    });
  }

  /** Taking consent back is one tap, like giving it. The record link stops working at once. */
  async revoke(workshopId: string, partyId: string, consentId: string) {
    const [c] = await this.db.select().from(consents).where(and(eq(consents.id, consentId), eq(consents.partyId, partyId)));
    if (!c) throw notFound('Consent');
    if (c.revokedAt) return { id: c.id, status: 'revoked' as const, revokedAt: c.revokedAt.toISOString() };
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx.update(consents).set({ revokedAt: now }).where(eq(consents.id, consentId));
      await this.events.append(tx, workshopId, { type: 'consent.revoked', data: { consentId, partyId, viewer: c.viewer } });
    });
    return { id: c.id, status: 'revoked' as const, revokedAt: now.toISOString() };
  }

  /**
   * A copy of everything the workshop holds about this person: profile, lots, weighings, disputes,
   * settlements and shares. Weights are strings with three decimals.
   */
  async export(workshopId: string, partyId: string) {
    const [party] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!party) throw notFound('Record');
    const lotRows = await this.db.select().from(lots).where(and(eq(lots.workshopId, workshopId), eq(lots.karigarId, partyId))).orderBy(lots.createdAt);
    const lotIds = lotRows.map((l) => l.id);
    const weighingRows = lotIds.length ? await this.db.select().from(weighings).where(inArray(weighings.lotId, lotIds)).orderBy(weighings.capturedAt) : [];
    const weighingIds = weighingRows.map((w) => w.id);
    const disputeRows = weighingIds.length ? await this.db.select().from(disputes).where(inArray(disputes.weighingId, weighingIds)) : [];
    const settlementRows = await this.db.select().from(settlements).where(and(eq(settlements.workshopId, workshopId), eq(settlements.partyId, partyId)));
    return {
      exportedAt: new Date().toISOString(),
      party: {
        name: party.name,
        type: party.type,
        language: party.language,
        whatsapp: party.whatsapp,
        terms: { wastageBp: party.wastageBp, labourPaisePerGram: party.labourPaisePerGram, paymentDays: party.paymentDays, purityPpt: party.purityPpt },
      },
      lots: lotRows.map((l) => ({ id: l.id, ref: l.ref, item: l.item, metal: l.metal, purityPpt: l.purityPpt, dueDate: l.dueDate, status: l.status, createdAt: l.createdAt.toISOString() })),
      weighings: weighingRows.map((w) => ({
        id: w.id,
        lotId: w.lotId,
        direction: w.direction,
        kind: w.kind,
        weight: w.weightMg === null ? null : formatWeight(w.weightMg),
        status: w.status,
        photoHash: w.photoHash,
        capturedAt: w.capturedAt.toISOString(),
        lockedAt: w.lockedAt?.toISOString() ?? null,
      })),
      disputes: disputeRows.map((d) => ({ id: d.id, weighingId: d.weighingId, reason: d.reason, stage: d.stage, outcome: d.outcome, closedAt: d.closedAt?.toISOString() ?? null })),
      settlements: settlementRows.map((s) => ({ id: s.id, status: s.status, karigarNote: s.karigarNote, sentAt: s.sentAt?.toISOString() ?? null, decidedAt: s.decidedAt?.toISOString() ?? null })),
      consents: (await this.listConsents(workshopId, partyId)).map(({ link: _link, ...c }) => c),
      money: (await moneyWithConfirmations(this.db, workshopId, { partyId })).map(({ party: _p, ...m }) => m),
      numberChanges: (await this.db.select().from(numberChanges).where(eq(numberChanges.partyId, partyId)).orderBy(numberChanges.createdAt)).map((c) => ({ id: c.id, from: c.fromNumber, to: c.toNumber, status: c.status, via: c.via, reason: c.reason, createdAt: c.createdAt.toISOString(), decidedAt: c.decidedAt?.toISOString() ?? null })),
      // What he was shown and agreed to (notice, WhatsApp, guardian, shares), his complaints, and every message.
      privacy: (await this.db.select().from(privacyAcks).where(eq(privacyAcks.partyId, partyId)).orderBy(privacyAcks.createdAt)).map((a) => ({ kind: a.kind, subject: a.subject, decision: a.decision, version: a.version, lang: a.lang, text: a.text, textSha256: a.textSha256, channel: a.channel, at: a.createdAt.toISOString() })),
      grievances: (await this.db.select().from(grievances).where(and(eq(grievances.workshopId, workshopId), eq(grievances.partyId, partyId))).orderBy(grievances.createdAt)).map((g) => ({ id: g.id, text: g.text, via: g.via, status: g.status, dueDate: g.dueDate, answer: g.answer, raisedAt: g.createdAt.toISOString(), answeredAt: g.answeredAt?.toISOString() ?? null })),
      messages: (await this.db.select().from(messages).where(and(eq(messages.workshopId, workshopId), eq(messages.partyId, partyId))).orderBy(messages.createdAt)).map((m) => ({ direction: m.direction, purpose: m.purpose, recipient: m.recipient, body: m.body, status: m.status, voiceSha256: m.mediaSha256, at: m.createdAt.toISOString() })),
      note: 'Entries are hash chained and the workshop must keep them for the period GST law requires, so this is a full copy rather than a deletion.',
    };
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
  @Get('account/consents')
  consents(@Query('t') token: string) {
    const claims = this.recordsLinks(token);
    return this.records.listConsents(claims.workshopId, claims.partyId);
  }

  @Public()
  @Post('account/consents/:id/revoke')
  revoke(@Query('t') token: string, @Param('id') id: string) {
    const claims = this.recordsLinks(token);
    return this.records.revoke(claims.workshopId, claims.partyId, id);
  }

  /** "Download my data": everything held about this person, as JSON. */
  @Public()
  @Get('account/export')
  export(@Query('t') token: string) {
    const claims = this.recordsLinks(token);
    return this.records.export(claims.workshopId, claims.partyId);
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
