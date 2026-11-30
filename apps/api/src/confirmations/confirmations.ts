import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Logger, Module, Param, Post, Query, Req, Res } from '@nestjs/common';
import { formatWeight } from '@otto/domain';
import argon2 from 'argon2';
import { and, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Public } from '../auth/auth.js';
import { ENV, type Env } from '../config/env.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, messages, parties, weighings } from '../db/schema.js';
import { LinksService } from '../links/links.js';
import { parseButtonPayload, verifyMetaSignature } from '../messaging/messenger.js';
import { purityLabel } from '../messaging/texts.js';
import { newId } from '../common/ids.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { WeighingsModule } from '../weighings/weighings.js';
import { ConfirmationsService } from './confirmations.service.js';

const decisionSchema = z.object({ decision: z.enum(['ok', 'problem']), note: z.string().max(500).optional() });
const benchSchema = z.object({ weighingId: z.string(), partyId: z.string(), pin: z.string().regex(/^[0-9]{4}$/), decision: z.enum(['ok', 'problem']).default('ok') });

@Controller()
export class ConfirmationsController {
  private readonly log = new Logger('Confirm');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(FILE_STORE) private readonly files: FileStore,
    private readonly links: LinksService,
    private readonly confirmations: ConfirmationsService,
  ) {}

  /** What the karigar sees when he opens the confirm link. */
  @Public()
  @Get('confirm/:token')
  async view(@Param('token') token: string) {
    const claims = this.links.verify(token, 'confirm');
    const { weighing, lot, party } = await this.confirmations.counterparty(claims.weighingId);
    if (party.id !== claims.partyId) throw new AppError('LINK_INVALID', 'This link is not for you', HttpStatus.FORBIDDEN);
    return {
      party: { id: party.id, name: party.name, language: party.language },
      weighing: {
        id: weighing.id,
        direction: weighing.direction,
        kind: weighing.kind,
        weight: weighing.weightMg == null ? null : formatWeight(weighing.weightMg),
        status: weighing.status,
        photoUrl: await this.files.url(weighing.photoKey),
        createdAt: weighing.createdAt,
      },
      lot: { id: lot.id, ref: lot.ref, item: lot.item, purity: purityLabel(lot.purityPpt), dueDate: lot.dueDate },
      accountUrl: this.links.accountUrl(this.links.sign({ kind: 'account', partyId: party.id, workshopId: lot.workshopId }, 90)),
    };
  }

  @Public()
  @Post('confirm/:token')
  async decide(@Param('token') token: string, @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>) {
    const claims = this.links.verify(token, 'confirm');
    const w = await this.confirmations.decide(claims.weighingId, { decision: body.decision, note: body.note ?? null, via: 'link', partyId: claims.partyId });
    return { id: w.id, status: w.status };
  }

  /** A worker at the workshop's bench tablet confirms with a PIN. */
  @Public()
  @Post('bench/confirm')
  async bench(@Body({ schema: benchSchema }) body: z.infer<typeof benchSchema>) {
    const { party } = await this.confirmations.counterparty(body.weighingId);
    if (party.id !== body.partyId) throw new AppError('WRONG_PERSON', 'This weighing is for someone else');
    const [p] = await this.db.select().from(parties).where(eq(parties.id, body.partyId));
    if (!p?.benchPinHash || !(await argon2.verify(p.benchPinHash, body.pin))) throw new AppError('BAD_PIN', 'Wrong PIN', HttpStatus.UNAUTHORIZED);
    const w = await this.confirmations.decide(body.weighingId, { decision: body.decision, via: 'bench', partyId: body.partyId });
    return { id: w.id, status: w.status };
  }

  /** Bench tablet: names and weighings waiting, for one workshop. Needs the workshop's bench code. */
  @Public()
  @Get('bench/:workshopId/waiting')
  async waiting(@Param('workshopId') workshopId: string) {
    const rows = await this.db
      .select({ weighing: weighings, lot: lots, party: parties })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(eq(weighings.workshopId, workshopId), eq(weighings.status, 'pending')));
    return rows.map((r) => ({
      weighingId: r.weighing.id,
      party: { id: r.party.id, name: r.party.name, hasPin: r.party.benchPinHash != null },
      direction: r.weighing.direction,
      kind: r.weighing.kind,
      weight: r.weighing.weightMg == null ? null : formatWeight(r.weighing.weightMg),
      lot: { ref: r.lot.ref, item: r.lot.item },
    }));
  }

  /** Meta's webhook verification handshake. */
  @Public()
  @Get('webhooks/whatsapp')
  verifyWebhook(@Query('hub.mode') mode: string, @Query('hub.verify_token') verifyToken: string, @Query('hub.challenge') challenge: string, @Res() res: Response) {
    if (mode === 'subscribe' && verifyToken && verifyToken === this.env.WHATSAPP_VERIFY_TOKEN) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).send('forbidden');
  }

  /** Incoming WhatsApp messages: quick-reply taps (OK / Problem) and text replies. */
  @Public()
  @Post('webhooks/whatsapp')
  @HttpCode(200)
  async webhook(@Req() req: Request & { rawBody?: Buffer }) {
    if (this.env.WHATSAPP_APP_SECRET) {
      if (!req.rawBody || !verifyMetaSignature(req.rawBody, req.header('x-hub-signature-256'), this.env.WHATSAPP_APP_SECRET)) {
        this.log.warn('WhatsApp webhook with a bad signature was ignored');
        return { ok: false };
      }
    }
    type Msg = { from: string; id: string; type: string; button?: { payload: string; text: string }; interactive?: { button_reply?: { id: string } }; text?: { body: string } };
    const body = req.body as { entry?: { changes?: { value?: { messages?: Msg[] } }[] }[] };
    const msgs = body.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.messages ?? []) ?? []) ?? [];
    for (const m of msgs) {
      const payload = m.button?.payload ?? m.interactive?.button_reply?.id;
      const parsed = payload ? parseButtonPayload(payload) : null;
      if (!parsed) {
        this.log.debug(`WhatsApp ${m.type} message without a known payload`);
        continue;
      }
      const { party, weighing } = await this.confirmations.counterparty(parsed.weighingId).catch(() => ({ party: null, weighing: null }));
      if (!party || !weighing) continue;
      // The tap must come from the karigar's own number.
      if (!party.whatsapp || party.whatsapp.replace(/[^0-9]/g, '') !== m.from) {
        this.log.warn(`tap for ${parsed.weighingId} came from a different number and was ignored`);
        continue;
      }
      await this.db.insert(messages).values({ id: newId('msg'), workshopId: weighing.workshopId, partyId: party.id, weighingId: weighing.id, direction: 'in', channel: 'whatsapp', body: m.button?.text ?? parsed.decision, providerId: m.id, status: 'received' });
      await this.confirmations.decide(parsed.weighingId, { decision: parsed.decision, via: 'whatsapp', partyId: party.id });
    }
    return { ok: true };
  }
}

@Module({ imports: [WeighingsModule], controllers: [ConfirmationsController] })
export class ConfirmationsModule {}

export { notFound };
