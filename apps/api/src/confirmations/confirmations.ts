import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Logger, Module, Param, Post, Query, Req, Res } from '@nestjs/common';
import { formatWeight } from '@otto/domain';
import argon2 from 'argon2';
import { and, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Public } from '../auth/auth.js';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { ENV, type Env } from '../config/env.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { lots, messages, parties, weighings } from '../db/schema.js';
import { LinksService } from '../links/links.js';
import { parseButtonPayload, verifyMetaSignature } from '../messaging/messenger.js';
import { purityLabel } from '../messaging/texts.js';
import { lotTouchBp } from '../lots/ledger-read.js';
import { weighingExtras } from '../touch/touch-views.js';
import { newId } from '../common/ids.js';
import { FILE_STORE, type FileStore } from '../storage/storage.js';
import { WeighingsModule } from '../weighings/weighings.js';
import { ConfirmationsService } from './confirmations.service.js';
import { classifyReply } from '@otto/domain';
import { AgentModule } from '../agent/agent.js';
import { AgentActionsService } from '../agent/agent-actions.service.js';
import { MESSENGER, type Messenger } from '../messaging/messenger.js';
import { SPEECH, type SpeechToText } from '../speech/speech.js';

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
    private readonly actions: AgentActionsService,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    @Inject(SPEECH) private readonly speech: SpeechToText,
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
        // Touch (with the testing slip), stones, gross, net and fine for this weighing.
        ...weighingExtras(weighing, lotTouchBp(lot), weighing.slipKey ? await this.files.url(weighing.slipKey) : null),
      },
      lot: { id: lot.id, ref: lot.ref, item: lot.item, purity: purityLabel(lot.purityPpt), dueDate: lot.dueDate, metal: lot.metal, itemType: lot.itemType },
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
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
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
  @SkipThrottle()
  @Post('webhooks/whatsapp')
  @HttpCode(200)
  async webhook(@Req() req: Request & { rawBody?: Buffer }) {
    if (this.env.WHATSAPP_APP_SECRET) {
      if (!req.rawBody || !verifyMetaSignature(req.rawBody, req.header('x-hub-signature-256'), this.env.WHATSAPP_APP_SECRET)) {
        this.log.warn('WhatsApp webhook with a bad signature was ignored');
        return { ok: false };
      }
    }
    type Msg = { from: string; id: string; type: string; button?: { payload: string; text: string }; interactive?: { button_reply?: { id: string } }; text?: { body: string }; audio?: { id: string; mime_type?: string } };
    const body = req.body as { entry?: { changes?: { value?: { messages?: Msg[] } }[] }[] };
    const msgs = body.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.messages ?? []) ?? []) ?? [];
    for (const m of msgs) {
      const payload = m.button?.payload ?? m.interactive?.button_reply?.id;
      const parsed = payload ? parseButtonPayload(payload) : null;
      if (!parsed) {
        await this.freeReply(m);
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

  /**
   * A typed or spoken reply instead of a tap. If the sender has exactly one weighing waiting and a
   * typed reply is a clear OK or Problem, it counts. A spoken one is read back with buttons and only
   * the tap counts. Anything else goes to the owner. Nothing is guessed.
   */
  private async freeReply(m: { from: string; id: string; type: string; text?: { body: string }; audio?: { id: string; mime_type?: string } }) {
    if (m.type !== 'text' && m.type !== 'audio') return;
    const senders = (await this.db.select().from(parties)).filter((p) => p.whatsapp && p.whatsapp.replace(/[^0-9]/g, '') === m.from);
    for (const party of senders) {
      let text = m.text?.body ?? null;
      let via: 'whatsapp' | 'voice' = 'whatsapp';
      if (m.type === 'audio' && m.audio?.id) {
        via = 'voice';
        if (!this.messenger.downloadMedia) {
          text = null;
        } else {
          const media = await this.messenger.downloadMedia(m.audio.id).catch(() => null);
          const t = media ? await this.speech.transcribe(media.body, media.mime, party.language, party.workshopId) : null;
          text = t?.text ?? null;
        }
      }
      await this.db.insert(messages).values({ id: newId('msg'), workshopId: party.workshopId, partyId: party.id, weighingId: null, direction: 'in', channel: 'whatsapp', body: text ?? `[${m.type}]`, providerId: m.id, status: 'received' });
      const waiting = await this.db
        .select({ id: weighings.id, lotId: weighings.lotId })
        .from(weighings)
        .innerJoin(lots, eq(lots.id, weighings.lotId))
        .where(and(eq(lots.karigarId, party.id), eq(weighings.status, 'pending')));
      const intent = classifyReply(text);
      if (waiting.length === 1 && intent !== 'unclear') {
        if (via === 'voice') await this.confirmations.sendReadBack(waiting[0]!.id, text!, intent);
        else await this.confirmations.decide(waiting[0]!.id, { decision: intent, via, partyId: party.id, note: text });
        continue;
      }
      await this.actions.draft(party.workshopId, {
        kind: 'alert',
        lotId: waiting[0]?.lotId ?? null,
        partyId: party.id,
        title: `${party.name} replied${via === 'voice' ? ' by voice' : ''}`,
        body: text ? `"${text}"` : 'A voice note that could not be transcribed.',
        reason: waiting.length > 1 ? `${waiting.length} weighings are waiting; the reply does not say which` : waiting.length === 0 ? 'Nothing is waiting for this person' : 'The reply is not a clear OK or Problem',
        data: { key: `reply:${m.id}`, messageId: m.id },
        source: 'rule',
      });
    }
  }
}

@Module({ imports: [WeighingsModule, AgentModule], controllers: [ConfirmationsController] })
export class ConfirmationsModule {}

export { notFound };
