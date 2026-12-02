import { Inject, Injectable, Logger } from '@nestjs/common';
import { type GateCode, type ShownText, digitsOf, sha256Hex } from '@otto/domain';
import { and, eq, gt, sql } from 'drizzle-orm';
import { DB, type Db } from '../db/db.module.js';
import { lots, messages, parties, weighings } from '../db/schema.js';
import { MessageLog } from '../messaging/messenger.js';
import { OutboxService } from '../messaging/outbox.js';
import { BUTTONS, gateBlockedText, guardianDoneText, noticeThanksText, optInDoneText, optInQuestionText } from '../messaging/texts.js';
import { type PartyRow, PrivacyService } from './privacy.service.js';

/** Trust buttons: "notice:read:pty_x", "optin:yes:pty_x", "optin:no:pty_x", "guardian:ok:pty_x", "guardian:no:pty_x". */
export function parseTrustPayload(payload: string): { kind: 'notice' | 'optin' | 'guardian'; yes: boolean; partyId: string } | null {
  const m = /^(notice|optin|guardian):(read|yes|no|ok):(pty_[a-z0-9_]+)$/.exec(payload);
  if (!m) return null;
  return { kind: m[1] as 'notice' | 'optin' | 'guardian', yes: m[2] !== 'no', partyId: m[3]! };
}

/**
 * The WhatsApp side of the trust rules: the 24-hour window, the notice, opt-in and the guardian's
 * buttons, and what a person is told when a tap could not lock anything.
 */
@Injectable()
export class WhatsAppTrustService {
  private readonly log = new Logger('WhatsAppTrust');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly privacy: PrivacyService,
    private readonly outbox: OutboxService,
    private readonly messageLog: MessageLog,
  ) {}

  /** Any message from a number opens its 24-hour service window, for the person and for a guardian. */
  async touchWindow(from: string, at: Date = new Date()) {
    const digits = digitsOf(from);
    if (!digits) return;
    await this.db.update(parties).set({ lastInboundAt: at }).where(sql`regexp_replace(coalesce(${parties.whatsapp}, ''), '[^0-9]', '', 'g') = ${digits}`);
    await this.db.update(parties).set({ guardianLastInboundAt: at }).where(sql`regexp_replace(coalesce(${parties.guardianWhatsapp}, ''), '[^0-9]', '', 'g') = ${digits}`);
  }

  /** Handles a trust button. Returns false when the payload is not one. Only the right number counts. */
  async handleTap(from: string, payload: string, providerId: string): Promise<boolean> {
    const t = parseTrustPayload(payload);
    if (!t) return false;
    const [p] = await this.db.select().from(parties).where(eq(parties.id, t.partyId));
    if (!p) return true;
    const own = t.kind === 'guardian' ? p.guardianWhatsapp : p.whatsapp;
    if (digitsOf(own) !== digitsOf(from)) {
      this.log.warn(`${t.kind} tap for ${p.id} came from a different number and was ignored`);
      return true;
    }
    await this.messageLog.record({ workshopId: p.workshopId, partyId: p.id, direction: 'in', channel: 'whatsapp', body: payload, providerId, status: 'received', recipient: t.kind === 'guardian' ? 'guardian' : 'self' });
    if (t.kind === 'notice') {
      await this.privacy.readNotice(p.workshopId, p.id, null, 'whatsapp', this.privacy.whatsAppNotice(p.language));
      await this.outbox.toParty(p.id, { purpose: 'notice_thanks', body: noticeThanksText(p.language) });
    } else if (t.kind === 'optin') {
      const words = await this.privacy.optInWordsFor(p.workshopId, p.language);
      const status = await this.privacy.recordOptIn(p.workshopId, p.id, { subject: 'self', decision: t.yes ? 'agreed' : 'refused', channel: 'whatsapp', shown: words });
      await this.outbox.toParty(p.id, { purpose: 'opt_in_done', body: optInDoneText(p.language, status) });
    } else {
      const r = await this.privacy.guardianDecide(p.workshopId, p.id, t.yes ? 'agreed' : 'refused', 'whatsapp', null);
      if (r.changed) await this.outbox.toParty(p.id, { purpose: 'guardian_done', body: guardianDoneText(p.language, r.status as 'confirmed' | 'refused', p.name) }, { recipient: 'guardian' });
    }
    return true;
  }

  /** A tap or typed OK that the gate stopped: show the notice with a button, or say why nothing locked. */
  async explainGate(party: PartyRow, code: GateCode, weighingId: string | null) {
    if (code === 'NOTICE_NEEDED') {
      const shown = this.privacy.whatsAppNotice(party.language);
      await this.outbox.toParty(party.id, { purpose: 'notice', body: shown.text, buttons: [{ id: `notice:read:${party.id}`, title: BUTTONS[party.language].read }], weighingId });
      return;
    }
    await this.outbox.toParty(party.id, { purpose: 'gate_blocked', body: gateBlockedText(party.language, code), weighingId });
  }

  /** Once a month at most, inside the window, a person with no WhatsApp choice on record is asked. */
  async maybeAskOptIn(partyId: string) {
    const [p] = await this.db.select().from(parties).where(eq(parties.id, partyId));
    if (!p || !p.whatsapp || (p.optInStatus && digitsOf(p.optInPhone) === digitsOf(p.whatsapp))) return;
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [asked] = await this.db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.partyId, p.id), eq(messages.purpose, 'opt_in_question'), gt(messages.createdAt, since)))
      .limit(1);
    if (asked) return;
    const words = await this.privacy.optInWordsFor(p.workshopId, p.language);
    const b = BUTTONS[p.language];
    await this.outbox.toParty(p, {
      purpose: 'opt_in_question',
      body: optInQuestionText(p.language, words.text),
      buttons: [
        { id: `optin:yes:${p.id}`, title: b.yes },
        { id: `optin:no:${p.id}`, title: b.no },
      ],
    });
  }

  /** "STOP": the person's own words are what is stored, with their hash. */
  async stop(p: PartyRow, text: string) {
    const shown: ShownText = { version: 'reply', lang: p.language, text, sha256: sha256Hex(text) };
    await this.privacy.recordOptIn(p.workshopId, p.id, { subject: 'self', decision: 'withdrawn', channel: 'whatsapp', shown });
    await this.outbox.toParty(p.id, { purpose: 'opt_in_done', body: optInDoneText(p.language, 'out') });
  }

  /** Weighings waiting for this person. */
  async waitingFor(partyId: string) {
    return this.db
      .select({ id: weighings.id, lotId: weighings.lotId })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .where(and(eq(lots.karigarId, partyId), eq(weighings.status, 'pending')));
  }
}
