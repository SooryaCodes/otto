import { createHmac, timingSafeEqual } from 'node:crypto';
import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { newId } from '../common/ids.js';
import { DB, type Db, type DbOrTx } from '../db/db.module.js';
import { messages } from '../db/schema.js';
import { type Lang, confirmText, templateSlots } from './texts.js';

export interface ConfirmRequest {
  workshopId: string;
  party: { id: string; name: string; language: Lang; whatsapp: string | null };
  weighingId: string;
  direction: 'issue' | 'return';
  weight: string;
  item: string;
  purity: string;
  due: string | null;
  link: string;
  metal?: 'gold' | 'silver';
  touch?: string | null;
  stones?: { count: number | null; carats: string } | null;
  net?: string | null;
}

export interface SendResult {
  messageId: string;
  providerId: string | null;
  simulated: boolean;
}

export interface VoiceAudio {
  body: Buffer;
  mime: string;
  /** Ogg Opus: WhatsApp shows it as a voice note. Anything else plays as an audio file. */
  voiceNote: boolean;
  simulated: boolean;
}

export interface ReadBackRequest {
  workshopId: string;
  party: ConfirmRequest['party'];
  weighingId: string;
  body: string;
}

/**
 * One message as the send policy decided it (see OutboxService): free-form text or reply buttons
 * inside the 24-hour window, or an approved utility template outside it.
 */
export interface Delivery {
  workshopId: string;
  to: { partyId: string; name: string; language: Lang; whatsapp: string | null };
  recipient: 'self' | 'guardian';
  kind: 'text' | 'buttons' | 'template';
  /** The words as the person reads them; logged for both sides. */
  body: string;
  /** Reply buttons (at most 3) for kind 'buttons'. */
  buttons?: { id: string; title: string }[];
  /** url: the dynamic end of the template's URL button (a signed token), when it has one. */
  template?: { name: string; params: string[]; quickReplies?: string[]; url?: string };
  category: 'utility' | 'service';
  purpose: string;
  weighingId?: string | null;
  lotId?: string | null;
  inReplyTo?: string | null;
}

/** A row in the message log. */
export interface LogRow {
  workshopId: string;
  partyId: string | null;
  weighingId?: string | null;
  lotId?: string | null;
  direction: 'out' | 'in';
  channel: 'whatsapp' | 'simulated';
  body: string;
  providerId?: string | null;
  status: string;
  category?: 'utility' | 'service' | null;
  purpose?: string | null;
  template?: string | null;
  inReplyTo?: string | null;
  recipient?: 'self' | 'guardian';
  media?: { key: string; sha256: string; mime: string; bytes: number } | null;
}

/**
 * A message with OK and Problem buttons for anything that waits for a person's signature: a
 * weighing, a money entry or a number change. The buttons carry `ok:<subjectId>` and
 * `problem:<subjectId>`. With `template`, it is sent as that approved utility template (it can start
 * a conversation); without, as interactive reply buttons, which work inside the 24-hour window.
 */
export interface ButtonsRequest {
  workshopId: string;
  party: ConfirmRequest['party'];
  subjectId: string;
  body: string;
  template?: { name: string; params: string[] };
}

export interface Messenger {
  /** Sends what the send policy chose. Every other send goes through OutboxService, which calls this. */
  deliver(d: Delivery): Promise<SendResult>;
  sendConfirmRequest(req: ConfirmRequest): Promise<SendResult>;
  sendButtons(req: ButtonsRequest): Promise<SendResult>;
  /** A reply inside the 24-hour window with OK and Problem buttons for one weighing. */
  sendReadBack(req: ReadBackRequest): Promise<SendResult>;
  sendText(workshopId: string, party: ConfirmRequest['party'], body: string): Promise<SendResult>;
  /** A spoken note (a voice note when the audio is Ogg Opus). `transcript` is what it says, kept in the message log. */
  sendVoice?(workshopId: string, party: ConfirmRequest['party'], audio: VoiceAudio, transcript: string): Promise<SendResult>;
  /** Only the WhatsApp driver can fetch media. */
  downloadMedia?(mediaId: string): Promise<{ body: Buffer; mime: string }>;
}

export const MESSENGER = Symbol('MESSENGER');

/** Quick-reply payloads carry the decision and the weighing: "ok:wgh_x" or "problem:wgh_x". */
export function parseButtonPayload(payload: string): { decision: 'ok' | 'problem'; weighingId: string } | null {
  const parsed = parseConfirmPayload(payload);
  return parsed?.subject === 'weighing' ? { decision: parsed.decision, weighingId: parsed.id } : null;
}

export type ConfirmSubject = 'weighing' | 'money' | 'number';

const SUBJECT_PREFIX: Record<string, ConfirmSubject> = { wgh: 'weighing', mny: 'money', num: 'number' };

/** Any quick-reply payload Otto sends: "ok:wgh_x", "problem:mny_x", "ok:num_x". */
export function parseConfirmPayload(payload: string): { decision: 'ok' | 'problem'; subject: ConfirmSubject; id: string } | null {
  const match = /^(ok|problem):((wgh|mny|num)_[a-z0-9]+)$/.exec(payload);
  return match ? { decision: match[1] as 'ok' | 'problem', subject: SUBJECT_PREFIX[match[3]!]!, id: match[2]! } : null;
}

/** Only a weighing's messages are filed against the weighing. */
const weighingOf = (subjectId: string) => (subjectId.startsWith('wgh_') ? subjectId : null);

/**
 * Whether an incoming WhatsApp webhook may be acted on. With an app secret, only a body Meta signed.
 * Without one (simulated messaging) never in production, where anyone could post a forged OK;
 * tests and local runs post freely.
 */
export function webhookTrusted(opts: { appSecret?: string; production: boolean }, rawBody: Buffer | undefined, header: string | undefined): boolean {
  if (opts.appSecret) return !!rawBody && verifyMetaSignature(rawBody, header, opts.appSecret);
  return !opts.production;
}

/** Meta signs webhook bodies with the app secret (X-Hub-Signature-256: sha256=<hex>). */
export function verifyMetaSignature(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  const given = Buffer.from(header.slice(7), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

@Injectable()
export class MessageLog {
  constructor(@Inject(DB) private readonly db: Db) {}

  async out(workshopId: string, partyId: string, weighingId: string | null, channel: 'whatsapp' | 'simulated', body: string, providerId: string | null, status: string, kind: 'text' | 'voice' = 'text') {
    const id = newId('msg');
    await this.db.insert(messages).values({ id, workshopId, partyId, weighingId, direction: 'out', channel, body, providerId, status, kind });
    return id;
  }

  /** Any row, with its pricing category, purpose and (for a voice note) the stored audio and its hash. */
  async record(r: LogRow, db: DbOrTx = this.db) {
    const id = newId('msg');
    await db.insert(messages).values({
      id,
      workshopId: r.workshopId,
      partyId: r.partyId,
      weighingId: r.weighingId ?? null,
      lotId: r.lotId ?? null,
      direction: r.direction,
      channel: r.channel,
      body: r.body,
      providerId: r.providerId ?? null,
      status: r.status,
      category: r.category ?? null,
      purpose: r.purpose ?? null,
      template: r.template ?? null,
      inReplyTo: r.inReplyTo ?? null,
      recipient: r.recipient ?? 'self',
      mediaKey: r.media?.key ?? null,
      mediaSha256: r.media?.sha256 ?? null,
      mediaMime: r.media?.mime ?? null,
      mediaBytes: r.media?.bytes ?? null,
    });
    return id;
  }
}

function logDelivery(d: Delivery, channel: 'whatsapp' | 'simulated', providerId: string | null, status: string): LogRow {
  return {
    workshopId: d.workshopId,
    partyId: d.to.partyId,
    weighingId: d.weighingId,
    lotId: d.lotId,
    direction: 'out',
    channel,
    body: d.body,
    providerId,
    status,
    category: d.category,
    purpose: d.purpose,
    template: d.kind === 'template' ? (d.template?.name ?? null) : null,
    inReplyTo: d.inReplyTo,
    recipient: d.recipient,
  };
}

@Injectable()
export class SimulatedMessenger implements Messenger {
  private readonly log = new Logger('SimulatedMessenger');

  constructor(private readonly messageLog: MessageLog) {}

  async deliver(d: Delivery): Promise<SendResult> {
    const extra = d.kind === 'buttons' ? ` [${(d.buttons ?? []).map((b) => b.title).join('] [')}]` : d.kind === 'template' ? ` (template ${d.template?.name})` : '';
    this.log.debug(`${d.purpose} to ${d.to.name}: ${d.body.replace(/\n/g, ' | ')}${extra}`);
    const messageId = await this.messageLog.record(logDelivery(d, 'simulated', null, 'simulated'));
    return { messageId, providerId: null, simulated: true };
  }

  async sendConfirmRequest(req: ConfirmRequest): Promise<SendResult> {
    const body = confirmText(req.party.language, req.direction, req);
    this.log.debug(`to ${req.party.name}: ${body.replace(/\n/g, ' | ')}`);
    const messageId = await this.messageLog.out(req.workshopId, req.party.id, req.weighingId, 'simulated', body, null, 'simulated');
    return { messageId, providerId: null, simulated: true };
  }

  async sendButtons(req: ButtonsRequest): Promise<SendResult> {
    this.log.debug(`buttons to ${req.party.name}: ${req.body.replace(/\n/g, ' | ')} [OK] [Problem]`);
    const messageId = await this.messageLog.out(req.workshopId, req.party.id, weighingOf(req.subjectId), 'simulated', req.body, null, 'simulated');
    return { messageId, providerId: null, simulated: true };
  }

  async sendReadBack(req: ReadBackRequest): Promise<SendResult> {
    this.log.debug(`read-back to ${req.party.name}: ${req.body.replace(/\n/g, ' | ')} [OK] [Problem]`);
    const messageId = await this.messageLog.out(req.workshopId, req.party.id, req.weighingId, 'simulated', req.body, null, 'simulated');
    return { messageId, providerId: null, simulated: true };
  }

  async sendText(workshopId: string, party: ConfirmRequest['party'], body: string): Promise<SendResult> {
    const messageId = await this.messageLog.out(workshopId, party.id, null, 'simulated', body, null, 'simulated');
    return { messageId, providerId: null, simulated: true };
  }

  async sendVoice(workshopId: string, party: ConfirmRequest['party'], audio: VoiceAudio, transcript: string): Promise<SendResult> {
    this.log.debug(`voice note to ${party.name} (${audio.body.length} bytes, ${audio.mime}): ${transcript.replace(/\n/g, ' | ')}`);
    const messageId = await this.messageLog.out(workshopId, party.id, null, 'simulated', transcript, null, 'simulated', 'voice');
    return { messageId, providerId: null, simulated: true };
  }
}

/**
 * WhatsApp Cloud API. Confirmation requests use an approved utility template with two
 * quick-reply buttons (OK, Problem); see docs/engineering/WHATSAPP.md for the template text.
 */
@Injectable()
export class WhatsAppMessenger implements Messenger {
  private readonly log = new Logger('WhatsApp');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly messageLog: MessageLog,
  ) {}

  private endpoint() {
    return `https://graph.facebook.com/${this.env.WHATSAPP_GRAPH_VERSION}/${this.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  }

  private async post(payload: unknown): Promise<string | null> {
    const res = await fetch(this.endpoint(), {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { messages?: { id: string }[]; error?: { message: string } };
    if (!res.ok) throw new Error(`WhatsApp send failed (${res.status}): ${json.error?.message ?? 'unknown'}`);
    return json.messages?.[0]?.id ?? null;
  }

  async deliver(d: Delivery): Promise<SendResult> {
    if (!d.to.whatsapp) throw new Error(`${d.to.name} has no WhatsApp number`);
    const to = d.to.whatsapp.replace(/[^0-9]/g, '');
    let payload: unknown;
    if (d.kind === 'text') {
      payload = { messaging_product: 'whatsapp', to, type: 'text', text: { body: d.body.slice(0, 4096) } };
    } else if (d.kind === 'buttons') {
      payload = {
        messaging_product: 'whatsapp',
        to,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: d.body.slice(0, 1024) },
          action: { buttons: (d.buttons ?? []).slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title.slice(0, 20) } })) },
        },
      };
    } else {
      const t = d.template!;
      payload = {
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: t.name,
          language: { code: d.to.language },
          components: [
            { type: 'body', parameters: t.params.map((text) => ({ type: 'text', text })) },
            ...(t.quickReplies ?? []).map((p, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: p }] })),
            ...(t.url ? [{ type: 'button', sub_type: 'url', index: String(t.quickReplies?.length ?? 0), parameters: [{ type: 'text', text: t.url }] }] : []),
          ],
        },
      };
    }
    const providerId = await this.post(payload);
    this.log.log(`${d.purpose} (${d.kind}) sent to ${d.to.partyId} (${providerId})`);
    const messageId = await this.messageLog.record(logDelivery(d, 'whatsapp', providerId, 'sent'));
    return { messageId, providerId, simulated: false };
  }

  async sendConfirmRequest(req: ConfirmRequest): Promise<SendResult> {
    if (!req.party.whatsapp) throw new Error(`${req.party.name} has no WhatsApp number`);
    const to = req.party.whatsapp.replace(/[^0-9]/g, '');
    const body = confirmText(req.party.language, req.direction, req);
    const slots = templateSlots(req.party.language, req);
    const providerId = await this.post({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: this.env.WHATSAPP_TEMPLATE_CONFIRM,
        language: { code: req.party.language },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: req.weight },
              { type: 'text', text: slots.purity },
              { type: 'text', text: slots.item },
              { type: 'text', text: req.due ?? '-' },
            ],
          },
          { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `ok:${req.weighingId}` }] },
          { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `problem:${req.weighingId}` }] },
        ],
      },
    });
    this.log.log(`confirm request ${req.weighingId} sent to ${req.party.id} (${providerId})`);
    const messageId = await this.messageLog.out(req.workshopId, req.party.id, req.weighingId, 'whatsapp', body, providerId, 'sent');
    return { messageId, providerId, simulated: false };
  }

  /** Interactive reply buttons carry the same payloads as the template's quick replies. */
  async sendReadBack(req: ReadBackRequest): Promise<SendResult> {
    if (!req.party.whatsapp) throw new Error(`${req.party.name} has no WhatsApp number`);
    const providerId = await this.post({
      messaging_product: 'whatsapp',
      to: req.party.whatsapp.replace(/[^0-9]/g, ''),
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: req.body.slice(0, 1024) },
        action: {
          buttons: [
            { type: 'reply', reply: { id: `ok:${req.weighingId}`, title: 'OK' } },
            { type: 'reply', reply: { id: `problem:${req.weighingId}`, title: 'Problem' } },
          ],
        },
      },
    });
    const messageId = await this.messageLog.out(req.workshopId, req.party.id, req.weighingId, 'whatsapp', req.body, providerId, 'sent');
    return { messageId, providerId, simulated: false };
  }

  async sendButtons(req: ButtonsRequest): Promise<SendResult> {
    if (!req.party.whatsapp) throw new Error(`${req.party.name} has no WhatsApp number`);
    const to = req.party.whatsapp.replace(/[^0-9]/g, '');
    const providerId = await this.post(
      req.template
        ? {
            messaging_product: 'whatsapp',
            to,
            type: 'template',
            template: {
              name: req.template.name,
              language: { code: req.party.language },
              components: [
                { type: 'body', parameters: req.template.params.map((text) => ({ type: 'text', text })) },
                { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `ok:${req.subjectId}` }] },
                { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `problem:${req.subjectId}` }] },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to,
            type: 'interactive',
            interactive: {
              type: 'button',
              body: { text: req.body.slice(0, 1024) },
              action: {
                buttons: [
                  { type: 'reply', reply: { id: `ok:${req.subjectId}`, title: 'OK' } },
                  { type: 'reply', reply: { id: `problem:${req.subjectId}`, title: 'Problem' } },
                ],
              },
            },
          },
    );
    this.log.log(`buttons for ${req.subjectId} sent to ${req.party.id} (${providerId})`);
    const messageId = await this.messageLog.out(req.workshopId, req.party.id, weighingOf(req.subjectId), 'whatsapp', req.body, providerId, 'sent');
    return { messageId, providerId, simulated: false };
  }

  /** Downloads a voice note or photo a karigar sent (two steps: media id to URL, URL to bytes). */
  async downloadMedia(mediaId: string): Promise<{ body: Buffer; mime: string }> {
    const auth = { Authorization: `Bearer ${this.env.WHATSAPP_TOKEN}` };
    const meta = (await (await fetch(`https://graph.facebook.com/${this.env.WHATSAPP_GRAPH_VERSION}/${mediaId}`, { headers: auth })).json()) as { url?: string; mime_type?: string };
    if (!meta.url) throw new Error('WhatsApp media has no URL');
    const res = await fetch(meta.url, { headers: auth });
    if (!res.ok) throw new Error(`WhatsApp media download failed (${res.status})`);
    return { body: Buffer.from(await res.arrayBuffer()), mime: meta.mime_type ?? 'audio/ogg' };
  }

  async sendText(workshopId: string, party: ConfirmRequest['party'], body: string): Promise<SendResult> {
    if (!party.whatsapp) throw new Error(`${party.name} has no WhatsApp number`);
    const providerId = await this.post({ messaging_product: 'whatsapp', to: party.whatsapp.replace(/[^0-9]/g, ''), type: 'text', text: { body } });
    const messageId = await this.messageLog.out(workshopId, party.id, null, 'whatsapp', body, providerId, 'sent');
    return { messageId, providerId, simulated: false };
  }

  /** Uploads the audio to WhatsApp, then sends it. Only Ogg Opus is sent as a voice note (`voice: true`). */
  async sendVoice(workshopId: string, party: ConfirmRequest['party'], audio: VoiceAudio, transcript: string): Promise<SendResult> {
    if (!party.whatsapp) throw new Error(`${party.name} has no WhatsApp number`);
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', audio.mime);
    form.append('file', new Blob([new Uint8Array(audio.body)], { type: audio.mime }), audio.voiceNote ? 'receipt.ogg' : 'receipt.mp3');
    const upload = await fetch(`https://graph.facebook.com/${this.env.WHATSAPP_GRAPH_VERSION}/${this.env.WHATSAPP_PHONE_NUMBER_ID}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.env.WHATSAPP_TOKEN}` },
      body: form,
    });
    const media = (await upload.json()) as { id?: string; error?: { message: string } };
    if (!upload.ok || !media.id) throw new Error(`WhatsApp media upload failed (${upload.status}): ${media.error?.message ?? 'no id'}`);
    const providerId = await this.post({
      messaging_product: 'whatsapp',
      to: party.whatsapp.replace(/[^0-9]/g, ''),
      type: 'audio',
      audio: audio.voiceNote ? { id: media.id, voice: true } : { id: media.id },
    });
    const messageId = await this.messageLog.out(workshopId, party.id, null, 'whatsapp', transcript, providerId, 'sent', 'voice');
    return { messageId, providerId, simulated: false };
  }
}

@Global()
@Module({
  providers: [
    MessageLog,
    SimulatedMessenger,
    {
      provide: MESSENGER,
      inject: [ENV, MessageLog, SimulatedMessenger],
      useFactory: (env: Env, log: MessageLog, sim: SimulatedMessenger): Messenger =>
        env.MESSAGING_DRIVER === 'whatsapp' ? new WhatsAppMessenger(env, log) : sim,
    },
  ],
  exports: [MESSENGER, MessageLog],
})
export class MessagingModule {}
