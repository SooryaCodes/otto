import { Inject, Injectable, Logger } from '@nestjs/common';
import { balancesByParty, formatCarats, formatTouch, formatWeight, inServiceWindow } from '@otto/domain';
import { eq } from 'drizzle-orm';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { confirmations, disputes, lots, parties, weighings, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { MESSENGER, type Messenger } from '../messaging/messenger.js';
import { OutboxService } from '../messaging/outbox.js';
import { confirmText, purityLabel, readBackText, receiptText, spokenReceiptText, templateSlots } from '../messaging/texts.js';
import { PrivacyService } from '../trust/privacy.service.js';
import { lockedWeighings } from '../lots/ledger-read.js';
import { LotsService } from '../lots/lots.js';
import { TTS, type TextToSpeech } from '../voice/tts.js';

export type Via = 'app' | 'whatsapp' | 'link' | 'bench' | 'voice' | 'demo';

export interface Decision {
  decision: 'ok' | 'problem';
  via: Via;
  partyId?: string | null;
  userId?: string | null;
  note?: string | null;
}

/**
 * The second signature. OK locks the weighing; Problem opens a dispute.
 * Idempotent: a weighing already locked or disputed is returned as it is.
 */
@Injectable()
export class ConfirmationsService {
  private readonly log = new Logger('Confirmations');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly links: LinksService,
    private readonly outbox: OutboxService,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    private readonly lots: LotsService,
    private readonly privacy: PrivacyService,
    @Inject(TTS) private readonly tts: TextToSpeech,
  ) {}

  /** The counterparty for a weighing: the karigar on the lot. */
  async counterparty(weighingId: string) {
    const [row] = await this.db
      .select({ weighing: weighings, lot: lots, party: parties })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(eq(weighings.id, weighingId));
    if (!row) throw notFound('Weighing');
    return row;
  }

  /**
   * Sends the other side a request to confirm, through the send policy: reply buttons inside the
   * 24-hour window, the approved template outside it (opted-in numbers only), else the owner gets the link.
   */
  async requestConfirmation(weighingId: string) {
    const { weighing, lot, party } = await this.counterparty(weighingId);
    if (weighing.status !== 'pending' || weighing.weightMg == null) return null;
    const token = this.links.sign({ kind: 'confirm', partyId: party.id, weighingId, workshopId: weighing.workshopId }, 7);
    const direction = weighing.direction === 'return' ? 'return' : 'issue';
    const req = {
      weight: formatWeight(weighing.weightMg),
      item: weighing.kind === 'scrap' ? `${lot.item} (scrap)` : lot.item,
      purity: purityLabel(lot.purityPpt),
      due: lot.dueDate,
      link: this.links.confirmUrl(token),
      metal: lot.metal,
      touch: weighing.touchBp == null ? null : formatTouch(weighing.touchBp),
      stones: weighing.stoneMg == null && weighing.stoneCount == null ? null : { count: weighing.stoneCount, carats: formatCarats(weighing.stoneMg ?? 0) },
      net: weighing.direction === 'return' && weighing.kind === 'piece' && (weighing.stoneMg ?? 0) > 0 ? formatWeight(weighing.weightMg - weighing.stoneMg!) : null,
    };
    const slots = templateSlots(party.language, req);
    // The weighing stays pending whatever happens here; the reminder ladder and the link still work.
    return this.outbox.toParty(party, {
      purpose: 'confirm_weighing',
      body: confirmText(party.language, direction, req),
      buttons: [
        { id: `ok:${weighingId}`, title: 'OK' },
        { id: `problem:${weighingId}`, title: 'Problem' },
      ],
      template: { params: [req.weight, slots.purity, slots.item, req.due ?? '-'], quickReplies: [`ok:${weighingId}`, `problem:${weighingId}`] },
      weighingId,
      lotId: lot.id,
      link: req.link,
    });
  }

  /**
   * A voice reply is never a signature on its own: speech in Malayalam, Tamil or Bengali is often
   * misheard. Otto reads back what it heard with OK and Problem buttons, and only the tap locks.
   * It is a reply, so it only goes inside the 24-hour window.
   */
  async sendReadBack(weighingId: string, heard: string, intent: 'ok' | 'problem', inReplyTo: string | null = null) {
    const { weighing, lot, party } = await this.counterparty(weighingId);
    if (weighing.status !== 'pending' || weighing.weightMg == null) return null;
    const item = weighing.kind === 'scrap' ? `${lot.item} (scrap)` : lot.item;
    const body = readBackText(party.language, heard, intent, formatWeight(weighing.weightMg), item);
    return this.outbox.toParty(party, {
      purpose: 'read_back',
      body,
      buttons: [
        { id: `ok:${weighingId}`, title: 'OK' },
        { id: `problem:${weighingId}`, title: 'Problem' },
      ],
      weighingId,
      lotId: lot.id,
      inReplyTo,
    });
  }

  /** After every lock the karigar gets a receipt in his language: what was locked, and what he now holds. */
  private async sendReceipt(weighingId: string) {
    const { weighing, lot, party } = await this.counterparty(weighingId);
    if (party.type !== 'karigar' || weighing.weightMg == null || (weighing.direction !== 'issue' && weighing.direction !== 'return')) return;
    const [ws] = await this.db.select({ name: workshops.name }).from(workshops).where(eq(workshops.id, weighing.workshopId));
    // What he holds in this lot's metal: silver never adds into gold.
    const held = balancesByParty(await lockedWeighings(this.db, weighing.workshopId, { partyId: party.id }), lot.metal).get(party.id)?.heldFineMg ?? 0;
    const item = weighing.kind === 'scrap' ? `${lot.item} (scrap)` : lot.item;
    const workshop = ws?.name ?? 'the workshop';
    const weight = formatWeight(weighing.weightMg);
    const heldText = formatWeight(Math.max(0, held));
    const body = receiptText(party.language, weight, item, heldText, workshop, lot.metal);
    await this.outbox.toParty(party, { purpose: 'receipt', body, template: { params: [weight, item, heldText, workshop] }, weighingId, lotId: lot.id });
    const to = { id: party.id, name: party.name, language: party.language, whatsapp: party.whatsapp };
    // Only for someone who asked for it: the same receipt read aloud in his language.
    // A voice note is free-form, so it only goes inside his 24-hour window.
    if (party.voiceReceipts && this.messenger.sendVoice && inServiceWindow(party.lastInboundAt)) {
      const spoken = spokenReceiptText(party.language, formatWeight(weighing.weightMg), item, formatWeight(Math.max(0, held)), ws?.name ?? 'the workshop', lot.metal);
      const audio = await this.tts.speak(spoken, party.language, weighing.workshopId);
      if (!audio.body) {
        this.log.warn(`voice receipt for ${weighingId} not made (${audio.provider}); the text receipt went`);
        return;
      }
      await this.messenger.sendVoice(weighing.workshopId, to, { body: audio.body, mime: audio.mime, voiceNote: audio.voiceNote, simulated: audio.simulated }, spoken);
    }
  }

  async decide(weighingId: string, d: Decision) {
    // A guardian's OK for anyone under 18, then the privacy notice, before any confirmation.
    const { weighing, party } = await this.counterparty(weighingId);
    if (weighing.status === 'pending') await this.privacy.assertCanConfirm(party.id);
    let lockedNow = false;
    const row = await this.db.transaction(async (tx) => {
      const [w] = await tx.select().from(weighings).where(eq(weighings.id, weighingId)).for('update');
      if (!w) throw notFound('Weighing');
      if (w.status === 'locked' || w.status === 'disputed') return w;
      if (w.status !== 'pending') throw new AppError('NOT_PENDING', 'This weighing is not waiting for a confirmation');

      await tx.insert(confirmations).values({
        id: newId('cnf'),
        weighingId,
        partyId: d.partyId ?? null,
        userId: d.userId ?? null,
        side: 'receiver',
        via: d.via,
        decision: d.decision,
        note: d.note ?? null,
      });

      if (d.decision === 'ok') {
        const [locked] = await tx.update(weighings).set({ status: 'locked', lockedAt: new Date() }).where(eq(weighings.id, weighingId)).returning();
        await this.events.append(tx, w.workshopId, {
          type: 'weighing.locked',
          lotId: w.lotId,
          data: { weighingId, weight: formatWeight(w.weightMg!), via: d.via, partyId: d.partyId ?? null, userId: d.userId ?? null },
        });
        // "Give him this link" and the like are moot once he has answered.
        await resolveNeedsYou(tx, this.events, w.workshopId, { subject: 'weighing', id: weighingId, outcome: 'locked' });
        // Scrap is weighed back last: once it is locked and nothing else on the lot waits, the lot is complete.
        if (w.direction === 'return') await this.lots.closeIfComplete(w.workshopId, w.lotId, tx);
        lockedNow = true;
        return locked!;
      }

      const [disputed] = await tx.update(weighings).set({ status: 'disputed' }).where(eq(weighings.id, weighingId)).returning();
      const disputeId = newId('dsp');
      // A problem on a return flagged for touch is a touch dispute: it can go to melt and fire assay.
      const kind = (w.findings as { code: string }[]).some((f) => f.code === 'TOUCH_BELOW_ISSUE') ? 'touch' : 'weight';
      await tx.insert(disputes).values({ id: disputeId, workshopId: w.workshopId, weighingId, kind, openedBy: d.partyId ?? d.userId ?? 'unknown', reason: d.note ?? 'Marked as a problem' });
      await this.events.append(tx, w.workshopId, {
        type: 'weighing.disputed',
        lotId: w.lotId,
        data: { weighingId, disputeId, kind, via: d.via, partyId: d.partyId ?? null, note: d.note ?? null },
      });
      await resolveNeedsYou(tx, this.events, w.workshopId, { subject: 'weighing', id: weighingId, outcome: 'disputed' });
      return disputed!;
    });
    if (lockedNow) {
      await this.sendReceipt(weighingId).catch((error: unknown) => this.log.warn(`receipt for ${weighingId} failed: ${error instanceof Error ? error.message : String(error)}`));
    }
    return row;
  }
}
