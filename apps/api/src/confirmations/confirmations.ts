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
import { lots, messages, moneyEntries, parties, weighings } from '../db/schema.js';
import { LinksService } from '../links/links.js';
import { parseConfirmPayload, webhookTrusted } from '../messaging/messenger.js';
import { purityLabel } from '../messaging/texts.js';
import { lotTouchBp } from '../lots/ledger-read.js';
import { weighingExtras } from '../touch/touch-views.js';
import { newId } from '../common/ids.js';
import { FILE_STORE, type FileStore, putSame } from '../storage/storage.js';
import { WeighingsModule } from '../weighings/weighings.js';
import { ConfirmationsService } from './confirmations.service.js';
import { NOTICE_VERSION, classifyMessage, formatRupees, sameNumber } from '@otto/domain';
import { createHash } from 'node:crypto';
import { EventsService } from '../events/events.service.js';
import { MessageLog } from '../messaging/messenger.js';
import { OutboxService } from '../messaging/outbox.js';
import { complaintAckText } from '../messaging/texts.js';
import { GrievancesService } from '../trust/grievances.service.js';
import { PrivacyService, type PartyRow } from '../trust/privacy.service.js';
import { WhatsAppTrustService } from '../trust/whatsapp-trust.service.js';
import { MoneyModule, MoneyService } from '../money/money.js';
import { NumberChangeService } from '../parties/number-change.js';
import { PartiesModule } from '../parties/parties.js';
import { AgentModule } from '../agent/agent.js';
import { AgentActionsService } from '../agent/agent-actions.service.js';
import { MESSENGER, type Messenger } from '../messaging/messenger.js';
import { SPEECH, type SpeechToText } from '../speech/speech.js';
import { disputeFacts } from '../disputes/dispute-read.js';

const decisionSchema = z.object({ decision: z.enum(['ok', 'problem']), note: z.string().max(500).optional() });
/** Exactly one of weighingId, moneyId or numberChangeId: the bench signs any of the three with his PIN. */
const benchSchema = z
  .object({
    weighingId: z.string().optional(),
    moneyId: z.string().optional(),
    numberChangeId: z.string().optional(),
    partyId: z.string(),
    pin: z.string().regex(/^[0-9]{4}$/),
    decision: z.enum(['ok', 'problem']).default('ok'),
  })
  .refine((b) => [b.weighingId, b.moneyId, b.numberChangeId].filter(Boolean).length === 1, { message: 'Send exactly one of weighingId, moneyId or numberChangeId' });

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
    private readonly money: MoneyService,
    private readonly numbers: NumberChangeService,
    private readonly privacy: PrivacyService,
    private readonly trust: WhatsAppTrustService,
    private readonly grievances: GrievancesService,
    private readonly outbox: OutboxService,
    private readonly messageLog: MessageLog,
    private readonly events: EventsService,
  ) {}

  /** Whether this person may confirm now: the guardian (under 18), then the notice. */
  private gateView(p: PartyRow) {
    const g = this.privacy.gate(p);
    return {
      gate: { notice: p.noticeVersion === NOTICE_VERSION ? ('ok' as const) : ('needed' as const), guardian: p.under18 ? (p.guardianStatus ?? 'pending') : ('not_needed' as const), ok: g.ok },
      noticeVersion: NOTICE_VERSION,
    };
  }

  /** A decision the gate stopped is explained on WhatsApp (the notice, or why nothing locked) and not retried. */
  private async gated(party: PartyRow, subjectId: string | null, run: () => Promise<unknown>) {
    try {
      await run();
    } catch (error) {
      const code = error instanceof AppError ? error.code : null;
      if (code === 'NOTICE_NEEDED' || code === 'GUARDIAN_PENDING' || code === 'GUARDIAN_REFUSED') {
        await this.trust.explainGate(party, code, subjectId?.startsWith('wgh_') ? subjectId : null);
        return;
      }
      throw error;
    }
  }

  /** What the karigar sees when he opens the confirm link: a weighing, or money he was given. */
  @Public()
  @Get('confirm/:token')
  async view(@Param('token') token: string) {
    const claims = this.links.verifyOneOf(token, ['confirm', 'money']);
    if (claims.kind === 'money') return this.moneyView(claims);
    const { weighing, lot, party } = await this.confirmations.counterparty(claims.weighingId);
    if (party.id !== claims.partyId) throw new AppError('LINK_INVALID', 'This link is not for you', HttpStatus.FORBIDDEN);
    // In dispute: the step it is at, and the agreed weight with its own link once one waits for him.
    const facts = await disputeFacts(this.db, [weighing.id], (weighingId) => this.links.confirmUrl(this.links.sign({ kind: 'confirm', partyId: party.id, weighingId, workshopId: lot.workshopId }, 7)));
    return {
      subject: 'weighing' as const,
      dispute: facts.onDisputed.get(weighing.id) ?? null,
      correctionOf: facts.onCorrection.get(weighing.id) ?? null,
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
      ...this.gateView(party),
    };
  }

  private async moneyView(claims: { partyId: string; moneyId: string; workshopId: string }) {
    const { entry, party, workshopName } = await this.money.counterparty(claims.moneyId);
    if (party.id !== claims.partyId || entry.workshopId !== claims.workshopId) throw new AppError('LINK_INVALID', 'This link is not for you', HttpStatus.FORBIDDEN);
    return {
      subject: 'money' as const,
      party: { id: party.id, name: party.name, language: party.language },
      money: {
        id: entry.id,
        kind: entry.kind,
        amountPaise: entry.amountPaise,
        amountText: formatRupees(entry.amountPaise),
        date: entry.date,
        note: entry.note,
        status: entry.status,
        createdAt: entry.createdAt,
        // A payment against his settlement: how it was paid, the reference, and TDS taken off for him.
        mode: entry.mode,
        reference: entry.reference,
        tdsPaise: entry.tdsPaise,
        tdsText: entry.tdsPaise ? formatRupees(entry.tdsPaise) : null,
        settlementId: entry.settlementId,
      },
      workshop: { name: workshopName },
      accountUrl: this.links.accountUrl(this.links.sign({ kind: 'account', partyId: party.id, workshopId: entry.workshopId }, 90)),
      ...this.gateView(party),
    };
  }

  @Public()
  @Post('confirm/:token')
  async decide(@Param('token') token: string, @Body({ schema: decisionSchema }) body: z.infer<typeof decisionSchema>) {
    const claims = this.links.verifyOneOf(token, ['confirm', 'money']);
    if (claims.kind === 'money') {
      const e = await this.money.decide(claims.moneyId, { decision: body.decision, note: body.note ?? null, via: 'link', partyId: claims.partyId });
      return { id: e.id, status: e.status };
    }
    const w = await this.confirmations.decide(claims.weighingId, { decision: body.decision, note: body.note ?? null, via: 'link', partyId: claims.partyId });
    return { id: w.id, status: w.status };
  }

  private async pinOk(partyId: string, pin: string) {
    const [p] = await this.db.select().from(parties).where(eq(parties.id, partyId));
    return !!p?.benchPinHash && (await argon2.verify(p.benchPinHash, pin));
  }

  /** A worker at the workshop's bench tablet confirms a weighing, money he was given, or his new number, with his PIN. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('bench/confirm')
  async bench(@Body({ schema: benchSchema }) body: z.infer<typeof benchSchema>) {
    if (body.moneyId) {
      const { party } = await this.money.counterparty(body.moneyId);
      if (party.id !== body.partyId) throw new AppError('WRONG_PERSON', 'This entry is for someone else');
      if (!(await this.pinOk(body.partyId, body.pin))) throw new AppError('BAD_PIN', 'Wrong PIN', HttpStatus.UNAUTHORIZED);
      const e = await this.money.decide(body.moneyId, { decision: body.decision, via: 'bench', partyId: body.partyId });
      return { id: e.id, status: e.status };
    }
    if (body.numberChangeId) {
      const { party } = await this.numbers.get(body.numberChangeId);
      if (party.id !== body.partyId) throw new AppError('WRONG_PERSON', 'This number change is for someone else');
      const c = await this.numbers.decide(body.numberChangeId, { via: 'bench', decision: body.decision, pinOk: await this.pinOk(body.partyId, body.pin) }, { partyId: body.partyId });
      return { id: c.id, status: c.status };
    }
    const weighingId = body.weighingId!;
    const { party } = await this.confirmations.counterparty(weighingId);
    if (party.id !== body.partyId) throw new AppError('WRONG_PERSON', 'This weighing is for someone else');
    if (!(await this.pinOk(body.partyId, body.pin))) throw new AppError('BAD_PIN', 'Wrong PIN', HttpStatus.UNAUTHORIZED);
    const w = await this.confirmations.decide(weighingId, { decision: body.decision, via: 'bench', partyId: body.partyId });
    return { id: w.id, status: w.status };
  }

  /** Bench tablet: money entries waiting for a signature, for one workshop. */
  @Public()
  @Get('bench/:workshopId/money')
  async waitingMoney(@Param('workshopId') workshopId: string) {
    const rows = await this.db
      .select({ entry: moneyEntries, party: parties })
      .from(moneyEntries)
      .innerJoin(parties, eq(parties.id, moneyEntries.partyId))
      .where(and(eq(moneyEntries.workshopId, workshopId), eq(moneyEntries.status, 'pending')));
    return rows.map((r) => ({
      moneyId: r.entry.id,
      party: { id: r.party.id, name: r.party.name, hasPin: r.party.benchPinHash != null },
      kind: r.entry.kind,
      amountPaise: r.entry.amountPaise,
      amountText: formatRupees(r.entry.amountPaise),
      date: r.entry.date,
      mode: r.entry.mode,
    }));
  }

  /** Bench tablet: number changes waiting for the person to confirm with his PIN. Numbers are masked. */
  @Public()
  @Get('bench/:workshopId/numbers')
  waitingNumbers(@Param('workshopId') workshopId: string) {
    return this.numbers.waitingAtBench(workshopId);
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
      // Before his OK: the notice (read at the tablet after his PIN), and a guardian's OK if he is under 18.
      noticeNeeded: r.party.noticeVersion !== NOTICE_VERSION,
      guardianPending: r.party.under18 && r.party.guardianStatus !== 'confirmed',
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
    if (!webhookTrusted({ appSecret: this.env.WHATSAPP_APP_SECRET, production: this.env.NODE_ENV === 'production' }, req.rawBody, req.header('x-hub-signature-256'))) {
      this.log.warn(this.env.WHATSAPP_APP_SECRET ? 'WhatsApp webhook with a bad signature was ignored' : 'WhatsApp webhook ignored: no app secret, so its sender cannot be checked');
      return { ok: false };
    }
    type Msg = { from: string; id: string; type: string; button?: { payload: string; text: string }; interactive?: { button_reply?: { id: string } }; text?: { body: string }; audio?: { id: string; mime_type?: string } };
    const body = req.body as { entry?: { changes?: { value?: { messages?: Msg[] } }[] }[] };
    const msgs = body.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.messages ?? []) ?? []) ?? [];
    for (const m of msgs) {
      // Any message opens that number's 24-hour service window.
      await this.trust.touchWindow(m.from);
      const payload = m.button?.payload ?? m.interactive?.button_reply?.id;
      // Notice read, WhatsApp yes or no, a guardian's answer.
      if (payload && (await this.trust.handleTap(m.from, payload, m.id))) continue;
      const parsed = payload ? parseConfirmPayload(payload) : null;
      if (!parsed) {
        await this.freeReply(m);
        continue;
      }
      const target = await this.tapTarget(parsed.subject, parsed.id).catch(() => null);
      if (!target) continue;
      // The tap must come from the karigar's own number. For a number change that is the old number,
      // which is still the one on file until he confirms.
      if (!sameNumber(target.party.whatsapp, m.from)) {
        this.log.warn(`tap for ${parsed.id} came from a different number and was ignored`);
        continue;
      }
      await this.db.insert(messages).values({ id: newId('msg'), workshopId: target.workshopId, partyId: target.party.id, weighingId: parsed.subject === 'weighing' ? parsed.id : null, direction: 'in', channel: 'whatsapp', body: m.button?.text ?? parsed.decision, providerId: m.id, status: 'received' });
      if (parsed.subject === 'weighing') await this.gated(target.party, parsed.id, () => this.confirmations.decide(parsed.id, { decision: parsed.decision, via: 'whatsapp', partyId: target.party.id }));
      else if (parsed.subject === 'money') await this.gated(target.party, parsed.id, () => this.money.decide(parsed.id, { decision: parsed.decision, via: 'whatsapp', partyId: target.party.id }));
      else await this.numbers.decide(parsed.id, { via: 'whatsapp', decision: parsed.decision, fromNumber: m.from }, { partyId: target.party.id }).catch((error: unknown) => this.log.warn(`number change tap for ${parsed.id} ignored: ${error instanceof Error ? error.message : String(error)}`));
    }
    return { ok: true };
  }

  /** Whom a tap is about, whatever it signs: the person and the workshop. */
  private async tapTarget(subject: 'weighing' | 'money' | 'number', id: string) {
    if (subject === 'weighing') {
      const { party, weighing } = await this.confirmations.counterparty(id);
      return { party, workshopId: weighing.workshopId };
    }
    if (subject === 'money') {
      const { party, entry } = await this.money.counterparty(id);
      return { party, workshopId: entry.workshopId };
    }
    const { party, change } = await this.numbers.get(id);
    return { party, workshopId: change.workshopId };
  }

  /**
   * A typed or spoken reply instead of a tap. A complaint becomes a grievance with its 90-day clock;
   * "STOP" ends WhatsApp messages. Otherwise, if the sender has exactly one thing waiting and a typed
   * reply is a clear OK or Problem, it counts; a spoken one is read back with buttons and only the tap
   * counts. Anything else goes to the owner. Nothing is guessed, and an unclear reply never counts as OK.
   * Every voice note is kept as evidence: the audio in the file store, its SHA-256 on the message and in the chain.
   */
  private async freeReply(m: { from: string; id: string; type: string; text?: { body: string }; audio?: { id: string; mime_type?: string } }) {
    if (m.type !== 'text' && m.type !== 'audio') return;
    const senders = (await this.db.select().from(parties)).filter((p) => sameNumber(p.whatsapp, m.from));
    const media = m.type === 'audio' && m.audio?.id && this.messenger.downloadMedia ? await this.messenger.downloadMedia(m.audio.id).catch(() => null) : null;
    for (const party of senders) {
      const via: 'whatsapp' | 'voice' = m.type === 'audio' ? 'voice' : 'whatsapp';
      let text = m.text?.body ?? null;
      let heard: { model: string; simulated: boolean } | null = null;
      if (media) {
        const t = await this.speech.transcribe(media.body, media.mime, party.language, party.workshopId);
        text = t.text;
        heard = { model: t.model, simulated: t.simulated };
      }
      const weighingsWaiting = await this.db
        .select({ id: weighings.id, lotId: weighings.lotId })
        .from(weighings)
        .innerJoin(lots, eq(lots.id, weighings.lotId))
        .where(and(eq(lots.karigarId, party.id), eq(weighings.status, 'pending')));
      // Money he was given waits for him too. A number change does not: only a tap or his PIN decides it.
      const moneyWaiting = await this.db.select({ id: moneyEntries.id }).from(moneyEntries).where(and(eq(moneyEntries.partyId, party.id), eq(moneyEntries.status, 'pending')));
      const waiting = [...weighingsWaiting.map((w) => ({ ...w, subject: 'weighing' as const })), ...moneyWaiting.map((e) => ({ id: e.id, lotId: null, subject: 'money' as const }))];
      const only = waiting.length === 1 ? waiting[0]! : null;
      const messageId = await this.logInbound(party, m, text, media, heard, only);
      const intent = classifyMessage(text);

      if (intent === 'complaint') {
        const g = await this.grievances.raise(party.workshopId, party.id, { text: text!, lotId: only?.lotId ?? null, via, messageId });
        await this.outbox.toParty(party.id, { purpose: 'complaint_ack', body: complaintAckText(party.language, await this.privacy.workshopName(party.workshopId), g.dueDate), inReplyTo: messageId });
        continue;
      }
      if (intent === 'stop') {
        await this.trust.stop(party, text!);
        continue;
      }
      if (only && (intent === 'ok' || intent === 'problem')) {
        if (only.subject === 'money') {
          if (via === 'voice') await this.money.sendReadBack(only.id, text!, intent, messageId);
          else await this.gated(party, only.id, () => this.money.decide(only.id, { decision: intent, via, partyId: party.id, note: text }));
        } else if (via === 'voice') await this.confirmations.sendReadBack(only.id, text!, intent, messageId);
        else await this.gated(party, only.id, () => this.confirmations.decide(only.id, { decision: intent, via, partyId: party.id, note: text }));
      } else {
        await this.actions.draft(party.workshopId, {
          kind: 'alert',
          lotId: waiting[0]?.lotId ?? null,
          partyId: party.id,
          title: `${party.name} replied${via === 'voice' ? ' by voice' : ''}`,
          body: text ? `"${text}"` : 'A voice note that could not be transcribed.',
          reason: waiting.length > 1 ? `${waiting.length} ${moneyWaiting.length ? 'entries' : 'weighings'} are waiting; the reply does not say which` : waiting.length === 0 ? 'Nothing is waiting for this person' : 'The reply is not a clear OK or Problem',
          data: { key: `reply:${m.id}`, messageId: m.id },
          source: 'rule',
        });
      }
      // Inside the window: someone with no WhatsApp choice on record is asked once, with the exact words.
      await this.trust.maybeAskOptIn(party.id);
    }
  }

  /** The inbound message row. A voice note's audio goes to the file store; its SHA-256 goes on the row and into the chain. */
  private async logInbound(
    party: PartyRow,
    m: { id: string; type: string },
    text: string | null,
    media: { body: Buffer; mime: string } | null,
    heard: { model: string; simulated: boolean } | null,
    only: { id: string; lotId: string | null; subject: 'weighing' | 'money' } | null,
  ) {
    const weighingId = only?.subject === 'weighing' ? only.id : null;
    const lotId = only?.lotId ?? null;
    if (!media) {
      return this.messageLog.record({ workshopId: party.workshopId, partyId: party.id, weighingId, lotId, direction: 'in', channel: 'whatsapp', body: text ?? `[${m.type}]`, providerId: m.id, status: 'received' });
    }
    const sha256 = createHash('sha256').update(media.body).digest('hex');
    const ext = media.mime.includes('ogg') ? 'ogg' : media.mime.includes('mp4') || media.mime.includes('m4a') ? 'm4a' : media.mime.includes('wav') ? 'wav' : media.mime.includes('mpeg') ? 'mp3' : 'bin';
    const key = `${party.workshopId}/voice/${m.id.replace(/[^A-Za-z0-9_.-]/g, '_')}-${party.id}.${ext}`;
    await putSame(this.files, key, media.body, media.mime);
    return this.db.transaction(async (tx) => {
      const id = await this.messageLog.record(
        { workshopId: party.workshopId, partyId: party.id, weighingId, lotId, direction: 'in', channel: 'whatsapp', body: text ?? '[voice note]', providerId: m.id, status: 'received', media: { key, sha256, mime: media.mime, bytes: media.body.length } },
        tx,
      );
      await this.events.append(tx, party.workshopId, {
        type: 'voice.received',
        lotId,
        data: { messageId: id, partyId: party.id, weighingId, moneyId: only?.subject === 'money' ? only.id : null, sha256, bytes: media.body.length, mime: media.mime, transcript: text, model: heard?.model ?? null, simulated: heard?.simulated ?? null },
      });
      return id;
    });
  }
}

@Module({ imports: [WeighingsModule, AgentModule, MoneyModule, PartiesModule], controllers: [ConfirmationsController] })
export class ConfirmationsModule {}

export { notFound };
