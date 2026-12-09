import { Inject, Injectable, Logger } from '@nestjs/common';
import { chooseRoute, optInStatus, type RouteReason, type SendRoute, windowOpenFor } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { agentActions, parties } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { MESSENGER, MessageLog, type Messenger } from './messenger.js';

type PartyRow = typeof parties.$inferSelect;

/** Why a message is sent. Each purpose that may start a conversation has one approved utility template. */
export type Purpose =
  | 'confirm_weighing'
  | 'confirm_money'
  | 'money_receipt'
  | 'payment_receipt'
  | 'number_change_ask'
  | 'reminder'
  | 'away_proposed'
  | 'receipt'
  | 'read_back'
  | 'settlement_ready'
  | 'number_changed'
  | 'terms_changed'
  | 'due_date'
  | 'guardian_consent'
  | 'grievance_answer'
  | 'notice'
  | 'notice_thanks'
  | 'gate_blocked'
  | 'complaint_ack'
  | 'opt_in_question'
  | 'opt_in_done'
  | 'guardian_done';

/**
 * The utility templates, strictly transactional (no promotion, nothing vague), one per language on
 * Meta. null: a reply that is only ever sent inside the 24-hour window, as free-form text.
 * The confirm, money and number templates' names come from WHATSAPP_TEMPLATE_CONFIRM, _MONEY and _NUMBER.
 */
export const TEMPLATES: Record<Purpose, string | null> = {
  confirm_weighing: 'otto_confirm_weighing',
  confirm_money: 'otto_confirm_money',
  money_receipt: 'otto_money_receipt',
  payment_receipt: 'otto_payment_receipt',
  number_change_ask: 'otto_confirm_number',
  reminder: 'otto_confirm_reminder',
  away_proposed: 'otto_away_dates',
  receipt: 'otto_receipt',
  settlement_ready: 'otto_settlement_ready',
  number_changed: 'otto_number_changed',
  terms_changed: 'otto_terms_changed',
  due_date: 'otto_due_date',
  guardian_consent: 'otto_guardian_consent',
  grievance_answer: 'otto_complaint_answer',
  read_back: null,
  notice: null,
  notice_thanks: null,
  gate_blocked: null,
  complaint_ack: null,
  opt_in_question: null,
  opt_in_done: null,
  guardian_done: null,
};

/** When these cannot go on WhatsApp, the owner is told and given the signed link to hand over. */
const NEEDS_AN_ANSWER: ReadonlySet<Purpose> = new Set(['confirm_weighing', 'confirm_money', 'number_change_ask', 'reminder', 'away_proposed', 'settlement_ready', 'guardian_consent', 'grievance_answer']);

const PURPOSE_WORDS: Partial<Record<Purpose, string>> = {
  confirm_weighing: 'the weight to confirm',
  confirm_money: 'the money to confirm',
  number_change_ask: 'the number change to confirm (it can also be confirmed at the bench)',
  reminder: 'the reminder',
  away_proposed: 'the away dates to confirm',
  settlement_ready: 'the settlement',
  guardian_consent: "the guardian's consent request",
  grievance_answer: 'the answer to the complaint',
};

export interface Outgoing {
  purpose: Purpose;
  /** The words as the person reads them, in their language. */
  body: string;
  /** Reply buttons for a session message (at most 3). */
  buttons?: { id: string; title: string }[];
  /** Template parameters, when this purpose has a template. Without them the message only goes inside the window. */
  template?: { params: string[]; quickReplies?: string[]; url?: string };
  weighingId?: string | null;
  lotId?: string | null;
  /**
   * What the message asks him to decide, when it is not a weighing: a money entry, an away period, a
   * number change or a settlement id. An alert to the owner about it is resolved once he decides it.
   */
  subject?: string | null;
  inReplyTo?: string | null;
  /** The signed link the person can use instead; given to the owner when WhatsApp is not allowed. */
  link?: string | null;
}

export interface OutboxResult {
  route: SendRoute | 'failed';
  reason: RouteReason | 'SEND_FAILED';
  messageId: string | null;
  providerId: string | null;
  simulated: boolean;
}

/**
 * The send policy. Every message to a person goes through here:
 * inside the 24-hour window as free-form text (service); outside it as an approved utility template,
 * and only to someone who opted in on that number; otherwise not on WhatsApp at all, the row is
 * logged as withheld and, if the message needs an answer, the owner is told and given the link.
 */
@Injectable()
export class OutboxService {
  private readonly log = new Logger('Outbox');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    private readonly messageLog: MessageLog,
    private readonly events: EventsService,
  ) {}

  private templateName(purpose: Purpose): string | null {
    if (purpose === 'confirm_weighing') return this.env.WHATSAPP_TEMPLATE_CONFIRM;
    if (purpose === 'confirm_money') return this.env.WHATSAPP_TEMPLATE_MONEY;
    if (purpose === 'number_change_ask') return this.env.WHATSAPP_TEMPLATE_NUMBER;
    return TEMPLATES[purpose];
  }

  /**
   * Sends to the person (or, with recipient 'guardian', to a minor's guardian). `number` overrides
   * the person's number, for telling an old number that it was replaced.
   */
  async toParty(partyOrId: PartyRow | string, msg: Outgoing, opts: { recipient?: 'self' | 'guardian'; number?: string | null } = {}): Promise<OutboxResult> {
    const party = typeof partyOrId === 'string' ? (await this.db.select().from(parties).where(eq(parties.id, partyOrId)))[0] : partyOrId;
    if (!party) throw new Error(`No person ${typeof partyOrId === 'string' ? partyOrId : partyOrId.id}`);
    const recipient = opts.recipient ?? 'self';
    const guardian = recipient === 'guardian';
    const number = opts.number !== undefined ? opts.number : guardian ? party.guardianWhatsapp : party.whatsapp;
    const name = guardian ? (party.guardianName ?? 'Guardian') : party.name;
    const optedIn = guardian
      ? optInStatus({ status: party.guardianOptInStatus, phone: party.guardianOptInPhone }, number) === 'in'
      : optInStatus({ status: party.optInStatus, phone: party.optInPhone }, number) === 'in';
    const lastInbound = guardian ? party.guardianLastInboundAt : party.lastInboundAt;
    // The window was opened by the number on file. Another number (a new one being proposed, an old one
    // told it was replaced) has none, however recently he wrote from the number on file.
    const onFile = guardian ? party.guardianWhatsapp : party.whatsapp;
    const templateName = this.templateName(msg.purpose);
    const decision = chooseRoute({ hasNumber: !!number, inWindow: windowOpenFor(number, onFile, lastInbound), optedIn, hasTemplate: !!templateName && !!msg.template });
    const base = { workshopId: party.workshopId, to: { partyId: party.id, name, language: party.language, whatsapp: number ?? null }, recipient, body: msg.body, purpose: msg.purpose, weighingId: msg.weighingId ?? null, lotId: msg.lotId ?? null, inReplyTo: msg.inReplyTo ?? null };

    if (decision.route === 'link_only' || decision.route === 'skip') {
      const status = decision.route === 'skip' ? 'skipped' : 'withheld';
      const messageId = await this.messageLog.record({ ...base, partyId: party.id, direction: 'out', channel: 'whatsapp', status, category: null });
      this.log.debug(`${msg.purpose} to ${party.id} (${recipient}) ${status}: ${decision.reason}`);
      if (decision.route === 'link_only' && NEEDS_AN_ANSWER.has(msg.purpose)) await this.tellOwner(party, name, msg, decision.reason, guardian);
      return { route: decision.route, reason: decision.reason, messageId, providerId: null, simulated: false };
    }

    try {
      const sent =
        decision.route === 'session'
          ? await this.messenger.deliver({ ...base, kind: msg.buttons?.length ? 'buttons' : 'text', buttons: msg.buttons, category: 'service' })
          : await this.messenger.deliver({ ...base, kind: 'template', template: { name: templateName!, ...msg.template! }, category: 'utility' });
      return { route: decision.route, reason: decision.reason, ...sent };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.log.warn(`${msg.purpose} to ${party.id} failed: ${reason}`);
      const messageId = await this.messageLog.record({ ...base, partyId: party.id, direction: 'out', channel: 'whatsapp', status: 'failed', category: null });
      return { route: 'failed', reason: 'SEND_FAILED', messageId, providerId: null, simulated: false };
    }
  }

  /** The owner hears once per item that a person could not be reached on WhatsApp, with the link to give them. */
  private async tellOwner(party: PartyRow, name: string, msg: Outgoing, reason: RouteReason, guardian: boolean) {
    const subject = msg.weighingId ?? msg.subject ?? null;
    const key = `withheld:${subject ?? msg.lotId ?? party.id}:${guardian ? 'guardian' : 'self'}:${msg.purpose === 'reminder' ? 'confirm_weighing' : msg.purpose}`;
    const pending = await this.db
      .select({ data: agentActions.data })
      .from(agentActions)
      .where(and(eq(agentActions.workshopId, party.workshopId), eq(agentActions.kind, 'alert'), eq(agentActions.status, 'pending')));
    if (pending.some((a) => (a.data as { key?: string }).key === key)) return;
    const why = reason === 'NO_NUMBER' ? `${name} has no WhatsApp number in Otto` : `${name} has not agreed to WhatsApp messages from the workshop`;
    const what = PURPOSE_WORDS[msg.purpose] ?? 'the message';
    const body = msg.link ? `Otto did not send ${what}. Give ${name} this link in person or on a call: ${msg.link}` : `Otto did not send ${what}. Tell ${name} in person.`;
    await this.db.transaction(async (tx) => {
      const id = newId('act');
      await tx.insert(agentActions).values({
        id,
        workshopId: party.workshopId,
        kind: 'alert',
        lotId: msg.lotId ?? null,
        partyId: party.id,
        title: guardian ? `${party.name}'s guardian cannot be reached on WhatsApp` : `${name} cannot be reached on WhatsApp`,
        body,
        reason: why,
        // The subject lets the alert resolve itself once he decides it (see agent/needs-you.ts).
        data: { key, purpose: msg.purpose, link: msg.link ?? null, recipient: guardian ? 'guardian' : 'self', ...(subject ? { subject } : {}) },
        source: 'rule',
      });
      await this.events.append(tx, party.workshopId, { type: 'agent.drafted', lotId: msg.lotId ?? null, data: { actionId: id, kind: 'alert', title: why, source: 'rule', model: null } });
    });
  }
}
