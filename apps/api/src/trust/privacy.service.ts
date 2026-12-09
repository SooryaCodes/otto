import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  NOTICE_VERSION,
  type GateResult,
  type ShownText,
  type TextLang,
  confirmGate,
  guardianWords,
  issueGate,
  matchesShown,
  noticeWhatsApp,
  optInStatus,
  optInWords,
  privacyNotice,
  shareWords,
  windowOpenUntil,
} from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { AppError, notFound } from '../common/errors.js';
import { DB, type Db, type DbOrTx } from '../db/db.module.js';
import { parties, privacyAcks, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { OutboxService, type OutboxResult } from '../messaging/outbox.js';
import { BUTTONS, guardianRequestText } from '../messaging/texts.js';
import { trustId } from './ids.js';

export type PartyRow = typeof parties.$inferSelect;
export type AckChannel = (typeof privacyAcks.$inferInsert)['channel'];
export interface ShownAck {
  version: string;
  sha256: string;
  lang: TextLang;
}

/** Last four digits only, so events and owner screens do not spread full numbers. */
export function lastFour(phone: string | null | undefined): string | null {
  const d = (phone ?? '').replace(/[^0-9]/g, '');
  return d ? `****${d.slice(-4)}` : null;
}

/** The trust state of a person, for owner screens. Pure: everything comes from the row. */
export function trustView(p: PartyRow) {
  return {
    under18: p.under18,
    guardian: p.under18
      ? {
          name: p.guardianName ?? '',
          whatsapp: p.guardianWhatsapp ?? '',
          status: p.guardianStatus ?? 'pending',
          decidedAt: p.guardianDecidedAt?.toISOString() ?? null,
          optIn: optInStatus({ status: p.guardianOptInStatus, phone: p.guardianOptInPhone }, p.guardianWhatsapp),
        }
      : null,
    whatsappOptIn: {
      status: optInStatus({ status: p.optInStatus, phone: p.optInPhone }, p.whatsapp),
      at: p.optInAt?.toISOString() ?? null,
      channel: p.optInChannel ?? null,
      version: p.optInVersion ?? null,
    },
    notice: { version: p.noticeVersion, at: p.noticeAt?.toISOString() ?? null, current: NOTICE_VERSION },
    windowOpenUntil: windowOpenUntil(p.lastInboundAt)?.toISOString() ?? null,
  };
}

/**
 * What a person was shown and what they agreed to: the privacy notice, WhatsApp opt-in, a guardian's
 * consent. Every acknowledgement stores the exact words and their SHA-256, and appends an event.
 */
@Injectable()
export class PrivacyService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly links: LinksService,
    private readonly outbox: OutboxService,
  ) {}

  async party(workshopId: string, partyId: string, db: DbOrTx = this.db): Promise<PartyRow> {
    const [p] = await db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!p) throw notFound('Person');
    return p;
  }

  async workshopName(workshopId: string): Promise<string> {
    const [w] = await this.db.select({ name: workshops.name }).from(workshops).where(eq(workshops.id, workshopId));
    return w?.name ?? 'The workshop';
  }

  gate(p: PartyRow): GateResult {
    return confirmGate({ under18: p.under18, guardianStatus: p.guardianStatus, noticeVersion: p.noticeVersion });
  }

  /** Before a person confirms anything: their guardian's OK if under 18, then the current notice. */
  async assertCanConfirm(partyId: string) {
    const [p] = await this.db.select().from(parties).where(eq(parties.id, partyId));
    if (!p) throw notFound('Person');
    const g = this.gate(p);
    if (!g.ok) throw new AppError(g.code, g.message, HttpStatus.FORBIDDEN);
  }

  /** Gold is issued to a person under 18 only after their guardian agrees. */
  assertCanIssue(p: PartyRow) {
    const g = issueGate({ under18: p.under18, guardianStatus: p.guardianStatus });
    if (!g.ok) throw new AppError(g.code, g.message, HttpStatus.FORBIDDEN);
  }

  /** The words as this API would show them; an acknowledgement of anything else is refused. */
  verify(expected: ShownText, given: { version: string; sha256: string }) {
    if (!matchesShown(expected, given)) {
      throw new AppError('TEXT_CHANGED', 'These words have changed since they were shown. Please read them again.', HttpStatus.CONFLICT, { version: expected.version, sha256: expected.sha256 });
    }
  }

  private async ack(db: DbOrTx, p: PartyRow, row: { kind: 'notice' | 'whatsapp' | 'guardian' | 'share'; subject: 'self' | 'guardian'; decision: 'read' | 'agreed' | 'refused' | 'withdrawn'; shown: ShownText; channel: AckChannel; phone?: string | null }) {
    const id = trustId('ack');
    await db.insert(privacyAcks).values({
      id,
      workshopId: p.workshopId,
      partyId: p.id,
      kind: row.kind,
      subject: row.subject,
      decision: row.decision,
      version: row.shown.version,
      lang: row.shown.lang,
      text: row.shown.text,
      textSha256: row.shown.sha256,
      channel: row.channel,
      phone: row.phone ?? null,
    });
    return id;
  }

  /**
   * The person read the notice. On the web the words are the full notice; on WhatsApp the short one
   * that was sent (passed in as `shown`).
   */
  async readNotice(workshopId: string, partyId: string, given: ShownAck | null, channel: AckChannel, shownOverride?: ShownText, db?: DbOrTx) {
    const p = await this.party(workshopId, partyId, db);
    const shown = shownOverride ?? privacyNotice(given!.lang);
    if (!shownOverride) this.verify(shown, given!);
    const at = new Date();
    const run = async (tx: DbOrTx) => {
      const ackId = await this.ack(tx, p, { kind: 'notice', subject: 'self', decision: 'read', shown, channel });
      await tx.update(parties).set({ noticeVersion: shown.version, noticeAt: at }).where(eq(parties.id, p.id));
      await this.events.append(tx, workshopId, { type: 'notice.read', data: { partyId: p.id, ackId, version: shown.version, lang: shown.lang, sha256: shown.sha256, channel } });
    };
    await (db ? run(db) : this.db.transaction(run));
    return { version: shown.version, at: at.toISOString() };
  }

  /** The owner showed him the full notice in his language, on the phone or on paper, and records it. */
  async noticeShownInPerson(workshopId: string, partyId: string, channel: 'in_person' | 'paper', db?: DbOrTx) {
    const p = await this.party(workshopId, partyId, db);
    return this.readNotice(workshopId, partyId, null, channel, privacyNotice(p.language), db);
  }

  /** The WhatsApp notice for a person, with a link to the full one. */
  whatsAppNotice(lang: TextLang): ShownText {
    return noticeWhatsApp(lang, this.links.noticeUrl(lang));
  }

  async optInWordsFor(workshopId: string, lang: TextLang): Promise<ShownText> {
    return optInWords(lang, await this.workshopName(workshopId));
  }

  /**
   * Records an opt-in or opt-out for the number the person (or the guardian) has now. Agreeing needs
   * the words shown; a STOP reply stores the person's own message as the words.
   */
  async recordOptIn(workshopId: string, partyId: string, input: { subject: 'self' | 'guardian'; decision: 'agreed' | 'withdrawn' | 'refused'; channel: AckChannel; shown: ShownText }, db?: DbOrTx) {
    const run = async (tx: DbOrTx) => {
      const p = await this.party(workshopId, partyId, tx);
      const phone = input.subject === 'guardian' ? p.guardianWhatsapp : p.whatsapp;
      if (!phone) throw new AppError('NO_NUMBER', 'There is no WhatsApp number to record this for');
      const status = input.decision === 'agreed' ? ('in' as const) : ('out' as const);
      const at = new Date();
      const ackId = await this.ack(tx, p, { kind: 'whatsapp', subject: input.subject, decision: input.decision, shown: input.shown, channel: input.channel, phone });
      if (input.subject === 'guardian') await tx.update(parties).set({ guardianOptInStatus: status, guardianOptInPhone: phone }).where(eq(parties.id, p.id));
      else await tx.update(parties).set({ optInStatus: status, optInPhone: phone, optInAt: at, optInChannel: input.channel, optInVersion: input.shown.version }).where(eq(parties.id, p.id));
      await this.events.append(tx, workshopId, {
        type: status === 'in' ? 'whatsapp.opted_in' : 'whatsapp.opted_out',
        data: { partyId: p.id, subject: input.subject, ackId, number: lastFour(phone), version: input.shown.version, lang: input.shown.lang, sha256: input.shown.sha256, channel: input.channel },
      });
      return status;
    };
    return db ? run(db) : this.db.transaction(run);
  }

  async guardianWordsFor(p: PartyRow, lang: TextLang = p.language): Promise<ShownText> {
    return guardianWords(lang, p.name, await this.workshopName(p.workshopId));
  }

  guardianLink(p: PartyRow) {
    return this.links.guardianUrl(this.links.sign({ kind: 'guardian', partyId: p.id, workshopId: p.workshopId }, 30));
  }

  /** Asks the guardian of a person under 18 for consent: buttons on WhatsApp where allowed, and always the signed link. */
  async requestGuardian(workshopId: string, partyId: string): Promise<{ route: OutboxResult['route']; link: string }> {
    const p = await this.party(workshopId, partyId);
    if (!p.under18 || !p.guardianWhatsapp) throw new AppError('NOT_UNDER_18', 'This person has no guardian to ask');
    const words = await this.guardianWordsFor(p);
    const link = this.guardianLink(p);
    const b = BUTTONS[p.language];
    const sent = await this.outbox.toParty(
      p,
      {
        purpose: 'guardian_consent',
        body: guardianRequestText(p.language, words.text, link),
        buttons: [
          { id: `guardian:ok:${p.id}`, title: b.agree },
          { id: `guardian:no:${p.id}`, title: b.refuse },
        ],
        template: { params: [p.name, await this.workshopName(workshopId)], quickReplies: [`guardian:ok:${p.id}`, `guardian:no:${p.id}`] },
        link,
      },
      { recipient: 'guardian' },
    );
    await this.db.transaction(async (tx) => {
      await this.events.append(tx, workshopId, { type: 'guardian.requested', data: { partyId: p.id, guardian: p.guardianName, number: lastFour(p.guardianWhatsapp), route: sent.route, version: words.version, sha256: words.sha256 } });
    });
    return { route: sent.route, link };
  }

  /** The guardian's answer, by button tap from their own number or by the signed link. */
  async guardianDecide(workshopId: string, partyId: string, decision: 'agreed' | 'refused', channel: AckChannel, given: ShownAck | null) {
    const p = await this.party(workshopId, partyId);
    if (!p.under18) throw new AppError('NOT_UNDER_18', 'This person does not need a guardian');
    const shown = await this.guardianWordsFor(p, given?.lang ?? p.language);
    if (given) this.verify(shown, given);
    if (p.guardianStatus === 'confirmed' || p.guardianStatus === 'refused') return { status: p.guardianStatus, changed: false };
    const status = decision === 'agreed' ? ('confirmed' as const) : ('refused' as const);
    await this.db.transaction(async (tx) => {
      const ackId = await this.ack(tx, p, { kind: 'guardian', subject: 'guardian', decision, shown, channel, phone: p.guardianWhatsapp });
      await tx.update(parties).set({ guardianStatus: status, guardianDecidedAt: new Date() }).where(eq(parties.id, p.id));
      await this.events.append(tx, workshopId, { type: status === 'confirmed' ? 'guardian.confirmed' : 'guardian.refused', data: { partyId: p.id, ackId, guardian: p.guardianName, version: shown.version, lang: shown.lang, sha256: shown.sha256, channel } });
      // "Give the guardian this link" is moot once the guardian answers.
      await resolveNeedsYou(tx, this.events, workshopId, { subject: 'guardian', id: p.id, outcome: status });
    });
    return { status, changed: true };
  }

  /** The karigar's own view: what he has read, his WhatsApp choice and the words for it, his guardian. */
  async accountView(workshopId: string, partyId: string, lang?: TextLang) {
    const p = await this.party(workshopId, partyId);
    const l = lang ?? p.language;
    const t = trustView(p);
    return {
      notice: { current: NOTICE_VERSION, read: p.noticeVersion, at: t.notice.at, needed: p.noticeVersion !== NOTICE_VERSION },
      whatsapp: { status: t.whatsappOptIn.status, at: t.whatsappOptIn.at, channel: t.whatsappOptIn.channel, words: await this.optInWordsFor(workshopId, l) },
      under18: p.under18,
      guardian: p.under18 ? { name: p.guardianName ?? '', status: p.guardianStatus ?? 'pending' } : null,
      share: shareWords(l),
      grievanceDays: 90,
    };
  }
}
