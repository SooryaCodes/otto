import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { type AwayPeriod, type PlanSettings, REMINDER_LADDER, addDays, firstWorkingDay, formatRupees, formatWeight, latestDue, replanForAway } from '@otto/domain';
import { and, eq, inArray, lt } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/db.module.js';
import { agentActions, documents, lots, parties, weighings, workshops } from '../db/schema.js';
import { LinksService } from '../links/links.js';
import { LotsService, todayIst } from '../lots/lots.js';
import { OutboxService } from '../messaging/outbox.js';
import { awayReplanText, reminderText, replanText } from '../messaging/texts.js';
import { PlannerService } from '../planner/planner.service.js';
import { PapersService } from '../papers/papers.js';
import { SettlementsService, settlementView } from '../settlements/settlements.js';
import { AgentActionsService } from './agent-actions.service.js';
import { LyzrClient } from './lyzr.js';

export interface Attention {
  kind: 'late_or_close' | 'unbilled' | 'wastage' | 'unconfirmed';
  lotId: string;
  lotRef: string;
  item: string;
  karigar: { id: string; name: string; language: string };
  detail: Record<string, unknown>;
}

/**
 * Otto AI's loop. Plain code finds what needs attention and does the sums.
 * The model (Lyzr) writes the words and chooses what to propose, through tools that only create drafts.
 * With AGENT_DRIVER=simulated, the same drafts are made from templates, labelled simulated.
 */
@Injectable()
export class AgentRunner {
  private readonly log = new Logger('Otto AI');
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly outbox: OutboxService,
    private readonly actions: AgentActionsService,
    private readonly lotsService: LotsService,
    private readonly papers: PapersService,
    private readonly links: LinksService,
    private readonly lyzr: LyzrClient,
    private readonly settlements: SettlementsService,
    private readonly planner: PlannerService,
  ) {}

  @Cron('0 */15 * * * *')
  async scheduled() {
    if (this.env.NODE_ENV === 'test' || this.running) return;
    this.running = true;
    try {
      const all = await this.db.select({ id: workshops.id }).from(workshops);
      for (const w of all) await this.run(w.id);
    } finally {
      this.running = false;
    }
  }

  async run(workshopId: string) {
    const reminders = await this.reminderLadder(workshopId);
    const attention = await this.findAttention(workshopId);
    let drafted = await this.draftSettlements(workshopId);
    if (this.env.AGENT_DRIVER === 'lyzr' && attention.length) {
      const reply = await this.lyzr.chat(workshopId, this.briefing(workshopId, attention), `run-${workshopId}-${todayIst()}`);
      if (reply === null) drafted += await this.draftFromTemplates(workshopId, attention, 'rule');
    } else {
      drafted += await this.draftFromTemplates(workshopId, attention, 'simulated');
    }
    this.log.debug(`run ${workshopId}: ${reminders} reminders, ${attention.length} items, ${drafted} drafts`);
    return { reminders, attention, drafted, driver: this.env.AGENT_DRIVER };
  }

  /** Text after 2 hours, a voice-style note after 6, tell the owner after 24. Reminders go out on their own; everything else waits for approval. */
  async reminderLadder(workshopId: string) {
    const now = Date.now();
    const pending = await this.db
      .select({ w: weighings, lot: lots, party: parties })
      .from(weighings)
      .innerJoin(lots, eq(lots.id, weighings.lotId))
      .innerJoin(parties, eq(parties.id, lots.karigarId))
      .where(and(eq(weighings.workshopId, workshopId), eq(weighings.status, 'pending'), lt(weighings.createdAt, new Date(now - 2 * 3600_000))));
    let sent = 0;
    for (const { w, lot, party } of pending) {
      const ageHours = (now - w.createdAt.getTime()) / 3600_000;
      const rung = [...REMINDER_LADDER].reverse().find((r) => ageHours >= r.afterHours);
      if (!rung) continue;
      const key = `${w.id}:${rung.action}`;
      const weight = w.weightMg == null ? '-' : formatWeight(w.weightMg);
      if (rung.action === 'tell_owner') {
        await this.actions.draft(workshopId, {
          kind: 'alert',
          lotId: lot.id,
          partyId: party.id,
          title: `${party.name} has not confirmed ${weight} g for ${lot.ref}`,
          body: `No reply for over a day after a text and a voice reminder. Call ${party.name} or confirm at the bench.`,
          reason: 'Reminder ladder reached 24 hours',
          data: { key, weighingId: w.id },
          source: 'rule',
        });
        continue;
      }
      const token = this.links.sign({ kind: 'confirm', partyId: party.id, weighingId: w.id, workshopId }, 7);
      const body = reminderText(party.language, lot.item, weight, this.links.confirmUrl(token));
      const existing = await this.db.select({ data: agentActions.data }).from(agentActions).where(and(eq(agentActions.workshopId, workshopId), eq(agentActions.kind, 'reminder')));
      if (existing.some((a) => (a.data as { key?: string }).key === key)) continue;
      try {
        // Through the send policy: free-form in the window, the reminder template outside it (opted in only),
        // otherwise not on WhatsApp and the owner is given the link. Recorded either way, so it is not retried.
        const link = this.links.confirmUrl(token);
        const result = await this.outbox.toParty(party, {
          purpose: 'reminder',
          body,
          buttons: [
            { id: `ok:${w.id}`, title: 'OK' },
            { id: `problem:${w.id}`, title: 'Problem' },
          ],
          template: { params: [weight, lot.item], quickReplies: [`ok:${w.id}`, `problem:${w.id}`] },
          weighingId: w.id,
          lotId: lot.id,
          link,
        });
        const delivered = result.route === 'session' || result.route === 'template';
        await this.actions.draft(workshopId, {
          kind: 'reminder',
          lotId: lot.id,
          partyId: party.id,
          title: delivered ? `${rung.action === 'voice_reminder' ? 'Voice' : 'Text'} reminder sent to ${party.name}` : `Reminder for ${party.name} not sent on WhatsApp (${result.reason})`,
          body,
          reason: `Unconfirmed for ${Math.floor(ageHours)} hours`,
          data: { key, weighingId: w.id, rung: rung.action, route: result.route },
          source: 'rule',
          done: true,
        });
        if (delivered) sent += 1;
      } catch (error) {
        this.log.warn(`reminder to ${party.id} failed: ${error instanceof Error ? error.message : error}`);
      }
    }
    return sent;
  }

  /** Settlements are built by code; the owner approves, then the karigar does. */
  async draftSettlements(workshopId: string) {
    let n = 0;
    for (const { party } of await this.settlements.partiesToSettle(workshopId)) {
      const pending = await this.db.select({ data: agentActions.data }).from(agentActions).where(and(eq(agentActions.workshopId, workshopId), eq(agentActions.kind, 'settlement'), eq(agentActions.status, 'pending')));
      if (pending.some((p) => (p.data as { partyId?: string }).partyId === party.id)) continue;
      const { row } = await this.settlements.build(workshopId, party.id);
      const view = settlementView(row);
      await this.actions.draft(workshopId, {
        kind: 'settlement',
        partyId: party.id,
        // What the owner pays is the net: labour less the money he signed for. Labour alone overstates it.
        title: `Settlement for ${party.name}: ${view.net} to pay${view.money.lines.length ? ` (labour ${view.labour})` : ''}`,
        body:
          `${view.lines.length} lot${view.lines.length === 1 ? '' : 's'}: ${view.lines.map((l) => `${l.ref} ${l.item} ${l.piece} g, labour ${l.labour}`).join('; ')}. Wastage saved ${view.saved} g${view.wastageIsWage ? ' (his earnings)' : ''}, over the allowance ${view.over} g.` +
          (view.money.lines.length ? ` Less money he signed for: ${view.money.lines.map((l) => l.label).join('; ')}. To pay: ${view.net}.` : '') +
          (view.money.waiting.length ? ` Not taken off, waiting for his OK: ${view.money.waiting.map((l) => l.label).join('; ')}.` : '') +
          (view.money.disputed.length ? ` Not taken off, he said Problem: ${view.money.disputed.map((l) => l.label).join('; ')}.` : '') +
          (view.silverLabourMissing
            ? ` No silver labour rate is agreed with ${party.name}, so ${view.lines.filter((l) => l.labourMissing).map((l) => `${l.ref} ${l.item}`).join(', ')} carries no labour here. Reject this draft, set his silver rate on his page, and Otto drafts it again with silver labour.`
            : ''),
        reason: 'Confirmed returns not settled yet',
        data: { key: `settlement:${row.id}`, settlementId: row.id, partyId: party.id },
        source: 'rule',
      });
      n += 1;
    }
    return n;
  }

  async findAttention(workshopId: string): Promise<Attention[]> {
    const open = await this.lotsService.list(workshopId, { status: 'open' });
    const recentClosed = (await this.lotsService.list(workshopId, { status: 'closed' })).filter((l) => l.dueDate == null || l.dueDate >= addDays(todayIst(), -60));
    const all = [...open, ...recentClosed];
    const ids = all.map((l) => l.id);
    const people = new Map((await this.db.select().from(parties).where(eq(parties.workshopId, workshopId))).map((p) => [p.id, p]));
    const billed = new Set(
      ids.length ? (await this.db.select({ lotId: documents.lotId }).from(documents).where(and(inArray(documents.lotId, ids), eq(documents.kind, 'labour_bill')))).map((d) => d.lotId) : [],
    );
    const out: Attention[] = [];
    const trips = await this.planner.trips(workshopId);
    const away = await this.planner.confirmedAway(workshopId, [...new Set(open.map((l) => l.karigar.id))]);
    for (const l of all) {
      const p = people.get(l.karigar.id);
      const karigar = { id: l.karigar.id, name: l.karigar.name, language: p?.language ?? 'en' };
      const base = { lotId: l.id, lotRef: l.ref, item: l.item, karigar };
      if (l.status === 'open' && (l.risk === 'late' || l.risk === 'watch') && l.dueDate) {
        // Hallmarking days are this lot's centre's measured turnaround once it has three trips.
        const settings = this.planner.settings(this.planner.hallmarkPlan(trips, l.id));
        const periods = away.get(l.karigar.id) ?? [];
        if (l.away) {
          // His away days push the work past the due date. The owner sees only "away" and the dates.
          const plan = replanForAway({ projected: l.away.projected }, todayIst(), periods, l.occasionDate, settings);
          out.push({ ...base, kind: 'late_or_close', detail: { dueDate: l.dueDate, risk: l.risk, occasionDate: l.occasionDate, away: { from: l.away.from, to: l.away.to }, projected: l.away.projected, lateByDays: l.away.lateByDays, shortByDays: plan.shortByDays, suggestedDueDate: plan.newDueDate } });
        } else {
          out.push({ ...base, kind: 'late_or_close', detail: { dueDate: l.dueDate, risk: l.risk, occasionDate: l.occasionDate, suggestedDueDate: this.suggestDue(l.occasionDate, l.dueDate, settings, periods) } });
        }
      }
      if (!billed.has(l.id) && (l.loss || l.returnedSoFar?.piece !== '0.000')) {
        const draft = await this.papers.labourBillFor(workshopId, l.id);
        if (draft && l.status === 'closed') out.push({ ...base, kind: 'unbilled', detail: { netWeight: formatWeight(draft.netMg), invoiceTotal: formatRupees(draft.bill.invoiceTotal), expectedPayment: formatRupees(draft.bill.expectedPayment) } });
      }
      if (l.loss?.verdict === 'near_limit' || l.loss?.verdict === 'over_terms') {
        out.push({ ...base, kind: 'wastage', detail: { loss: l.loss.loss, lossBp: l.loss.lossBp, allowedBp: l.agreedWastageBp ?? p?.wastageBp ?? null, verdict: l.loss.verdict } });
      }
    }
    return out;
  }

  /** The latest due date that still leaves time for hallmarking before the occasion, or three days from today; never a day he is away. */
  private suggestDue(occasion: string | null, current: string, settings?: PlanSettings, away: AwayPeriod[] = []): string {
    const today = todayIst();
    if (occasion) {
      const latest = latestDue(occasion, settings);
      if (latest > today) return latest;
    }
    return firstWorkingDay(current > today ? addDays(current, 3) : addDays(today, 3), away);
  }

  /**
   * Right after a karigar's away days are confirmed: draft replans for his lots they now push late,
   * so the owner sees them at once instead of at the next run. Drafts only; nothing is sent.
   */
  async planForParty(workshopId: string, partyId: string) {
    const items = (await this.findAttention(workshopId)).filter((a) => a.kind === 'late_or_close' && a.karigar.id === partyId && a.detail.away);
    return this.draftFromTemplates(workshopId, items, this.env.AGENT_DRIVER === 'lyzr' ? 'rule' : 'simulated');
  }

  private briefing(workshopId: string, items: Attention[]) {
    return [
      `Workshop ${workshopId}. Today is ${todayIst()} (IST).`,
      'These lots need attention. For each, decide whether to draft something, and use the tools to create drafts.',
      'Write messages to karigars in their language (the "language" field), short and polite. Never accuse anyone; ask.',
      'Never invent numbers or dates: use the numbers and suggestedDueDate given, or call the tools to get them.',
      'Every draft waits for the owner to approve it.',
      JSON.stringify(items),
    ].join('\n');
  }

  private async draftFromTemplates(workshopId: string, items: Attention[], source: 'simulated' | 'rule') {
    let n = 0;
    for (const a of items) {
      const lang = a.karigar.language as Parameters<typeof replanText>[0];
      if (a.kind === 'late_or_close') {
        const newDue = String(a.detail.suggestedDueDate);
        const away = a.detail.away as { from: string; to: string } | undefined;
        const short = Number(a.detail.shortByDays ?? 0);
        await this.actions.draft(workshopId, {
          kind: 'replan',
          lotId: a.lotId,
          partyId: a.karigar.id,
          title: `Re-plan ${a.lotRef} ${a.item}: ${a.karigar.name} by ${newDue}`,
          body: away ? awayReplanText(lang, a.item, newDue, away.from, away.to) : replanText(lang, a.item, newDue),
          reason: away
            ? `${a.karigar.name} is away ${away.from} to ${away.to}, so the work now finishes about ${String(a.detail.projected)}, ${String(a.detail.lateByDays)} days after ${String(a.detail.dueDate)}.${short > 0 ? ` Even ${newDue}, the last day that leaves time for hallmarking, is ${short} days short: ask the shop or share the work.` : ''}`
            : a.detail.risk === 'late'
              ? `Past its due date (${a.detail.dueDate})`
              : `Due ${a.detail.dueDate} and not reported done`,
          data: { key: `replan:${a.lotId}:${a.detail.dueDate}`, oldDueDate: a.detail.dueDate, newDueDate: newDue, ...(away ? { away, projected: a.detail.projected, shortByDays: short } : {}) },
          source,
        });
        n += 1;
      } else if (a.kind === 'unbilled') {
        await this.actions.draft(workshopId, {
          kind: 'labour_bill',
          lotId: a.lotId,
          title: `Challan and labour bill for ${a.lotRef} ${a.item}`,
          body: `Net ${a.detail.netWeight} g. Invoice total ${a.detail.invoiceTotal}; expected payment after TDS ${a.detail.expectedPayment}.`,
          reason: 'The piece is back and confirmed by both sides',
          data: { key: `bill:${a.lotId}`, ...a.detail },
          source,
        });
        n += 1;
      } else if (a.kind === 'wastage') {
        await this.actions.draft(workshopId, {
          kind: 'alert',
          lotId: a.lotId,
          partyId: a.karigar.id,
          title: `Ask ${a.karigar.name} about wastage on ${a.lotRef}`,
          body: `Loss ${a.detail.loss} g (${Number(a.detail.lossBp) / 100}%) against ${a.detail.allowedBp == null ? 'no written term' : `${Number(a.detail.allowedBp) / 100}% agreed`}. Worth a friendly question, not an accusation.`,
          reason: `Wastage ${a.detail.verdict === 'over_terms' ? 'above' : 'close to'} the agreed limit`,
          data: { key: `wastage:${a.lotId}`, ...a.detail },
          source,
        });
        n += 1;
      }
    }
    return n;
  }
}
