import { Body, Controller, Get, HttpStatus, Inject, Injectable, Logger, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { awayProblem } from '@otto/domain';
import { and, desc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { AgentModule } from '../agent/agent.js';
import { AgentRunner } from '../agent/agent-runner.js';
import { type AuthUser, CurrentUser, Public } from '../auth/auth.js';
import { resolveNeedsYou } from '../agent/needs-you.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { awayPeriods, parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LinksService } from '../links/links.js';
import { LotsModule, LotsService } from '../lots/lots.js';
import { OutboxService } from '../messaging/outbox.js';
import { awayProposedText } from '../messaging/texts.js';
import { PlannerModule, awayView, plannerToday } from './planner.service.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/**
 * Only the dates. There is no reason field on purpose: the workshop sees "away" and the dates, never why.
 * Other fields pass the schema only to be refused by name (AWAY_REASON_NOT_KEPT), not as a bare 400.
 */
const awaySchema = z.looseObject({ from: isoDate, to: isoDate });

/** The dates alone. A reason (or anything else) sent with them is refused and never stored. */
function onlyDates(body: z.infer<typeof awaySchema>): { from: string; to: string } {
  const extra = Object.keys(body).filter((k) => k !== 'from' && k !== 'to');
  if (extra.length) {
    throw new AppError('AWAY_REASON_NOT_KEPT', 'Otto keeps only the dates someone is away, never a reason. Nothing was saved. Send the dates alone.', HttpStatus.BAD_REQUEST, { fields: extra });
  }
  return { from: body.from, to: body.to };
}
const settingsSchema = z.strictObject({ voiceReceipts: z.boolean().optional() });

const PROBLEM_TEXT: Record<NonNullable<ReturnType<typeof awayProblem>>, string> = {
  bad_date: 'Dates must be YYYY-MM-DD',
  ends_before_start: 'The last day is before the first day',
  too_long: 'A trip can be at most 120 days. Add a second one if it is longer',
  in_the_past: 'These dates are over already',
};

type AwayRow = typeof awayPeriods.$inferSelect;

/**
 * A karigar's away days. He sets them himself from his account page, or the owner enters them and he
 * confirms with a tap. Only confirmed days count in the Planner. Every change is an event in the chain.
 */
@Injectable()
export class AwayService {
  private readonly log = new Logger('Away');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly events: EventsService,
    private readonly links: LinksService,
    private readonly outbox: OutboxService,
    private readonly lots: LotsService,
    private readonly runner: AgentRunner,
  ) {}

  private async person(workshopId: string, partyId: string) {
    const [p] = await this.db.select().from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, partyId)));
    if (!p) throw notFound('Person');
    if (p.type === 'shop') throw new AppError('NOT_A_WORKER', 'Away days are for karigars and specialists');
    return p;
  }

  async list(workshopId: string, partyId: string) {
    await this.person(workshopId, partyId);
    const rows = await this.db
      .select()
      .from(awayPeriods)
      .where(and(eq(awayPeriods.workshopId, workshopId), eq(awayPeriods.partyId, partyId), ne(awayPeriods.status, 'cancelled')))
      .orderBy(desc(awayPeriods.fromDate));
    // Trips over more than 30 days ago drop off the list; they stay in the event chain.
    const cutoff = new Date(Date.parse(`${plannerToday()}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
    return rows.filter((r) => r.toDate >= cutoff).map(awayView);
  }

  private async check(workshopId: string, partyId: string, input: { from: string; to: string }) {
    const problem = awayProblem(input, plannerToday());
    if (problem) throw new AppError('BAD_AWAY_DATES', PROBLEM_TEXT[problem], HttpStatus.BAD_REQUEST, { problem });
    const others = await this.db
      .select()
      .from(awayPeriods)
      .where(and(eq(awayPeriods.workshopId, workshopId), eq(awayPeriods.partyId, partyId), ne(awayPeriods.status, 'cancelled')));
    const clash = others.find((o) => o.fromDate <= input.to && input.from <= o.toDate);
    if (clash) throw new AppError('AWAY_OVERLAPS', `These dates overlap days already noted: ${clash.fromDate} to ${clash.toDate}`, HttpStatus.CONFLICT, { awayId: clash.id });
  }

  /** His own lots this trip now pushes past their due date, and the replans drafted for the owner. */
  private async consequences(workshopId: string, partyId: string) {
    const open = await this.lots.list(workshopId, { status: 'open', karigarId: partyId });
    const affected = open.filter((l) => l.away).map((l) => ({ lotId: l.id, ref: l.ref, item: l.item, dueDate: l.dueDate, projected: l.away!.projected, lateByDays: l.away!.lateByDays }));
    const drafted = affected.length ? await this.runner.planForParty(workshopId, partyId) : 0;
    return { affected, drafted };
  }

  /** The karigar sets his own trip: it counts at once. */
  async setByKarigar(workshopId: string, partyId: string, input: { from: string; to: string }) {
    await this.person(workshopId, partyId);
    await this.check(workshopId, partyId, input);
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx
        .insert(awayPeriods)
        .values({ id: newId('awy'), workshopId, partyId, fromDate: input.from, toDate: input.to, status: 'confirmed', setBy: 'karigar', createdBy: partyId, confirmedAt: new Date() })
        .returning();
      await this.events.append(tx, workshopId, { type: 'away.set', data: { awayId: r!.id, partyId, from: input.from, to: input.to, by: 'karigar' } });
      return r!;
    });
    return { away: awayView(row), ...(await this.consequences(workshopId, partyId)) };
  }

  /** The owner enters a trip for him. It waits for his tap, and he is told on WhatsApp with a link to his page. */
  async proposeByOwner(user: AuthUser, partyId: string, input: { from: string; to: string }) {
    const p = await this.person(user.workshopId, partyId);
    await this.check(user.workshopId, partyId, input);
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx
        .insert(awayPeriods)
        .values({ id: newId('awy'), workshopId: user.workshopId, partyId, fromDate: input.from, toDate: input.to, status: 'proposed', setBy: 'owner', createdBy: user.id })
        .returning();
      await this.events.append(tx, user.workshopId, { type: 'away.proposed', data: { awayId: r!.id, partyId, from: input.from, to: input.to, by: user.id } });
      return r!;
    });
    try {
      const [ws] = await this.db.select({ name: workshops.name }).from(workshops).where(eq(workshops.id, user.workshopId));
      const link = this.links.accountUrl(this.links.sign({ kind: 'account', partyId, workshopId: user.workshopId }, 30));
      const name = ws?.name ?? 'Your workshop';
      // Through the send policy: free-form in his window, the away-dates template if he opted in, else the owner gets the link.
      await this.outbox.toParty(p.id, { purpose: 'away_proposed', body: awayProposedText(p.language, name, input.from, input.to, `${link}#away`), template: { params: [name, input.from, input.to] }, link: `${link}#away`, subject: row.id });
    } catch (error) {
      this.log.warn(`away notice to ${partyId} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    return { away: awayView(row), affected: [], drafted: 0 };
  }

  private async one(workshopId: string, partyId: string, awayId: string): Promise<AwayRow> {
    const [a] = await this.db.select().from(awayPeriods).where(and(eq(awayPeriods.workshopId, workshopId), eq(awayPeriods.partyId, partyId), eq(awayPeriods.id, awayId)));
    if (!a) throw notFound('Away days');
    return a;
  }

  /** His tap on dates the owner entered. */
  async confirm(workshopId: string, partyId: string, awayId: string) {
    const a = await this.one(workshopId, partyId, awayId);
    if (a.status === 'confirmed') return { away: awayView(a), affected: [], drafted: 0 };
    if (a.status !== 'proposed') throw new AppError('NOT_PROPOSED', 'These dates were taken off');
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx.update(awayPeriods).set({ status: 'confirmed', confirmedAt: new Date() }).where(and(eq(awayPeriods.id, awayId), eq(awayPeriods.status, 'proposed'))).returning();
      if (!r) throw new AppError('NOT_PROPOSED', 'These dates were already decided');
      await this.events.append(tx, workshopId, { type: 'away.confirmed', data: { awayId, partyId, from: r.fromDate, to: r.toDate, by: 'karigar' } });
      await resolveNeedsYou(tx, this.events, workshopId, { subject: 'away', id: awayId, outcome: 'confirmed' });
      return r;
    });
    return { away: awayView(row), ...(await this.consequences(workshopId, partyId)) };
  }

  /** Taken off: by him (any of his, or "Not right" on the owner's entry), or by the owner (only what the owner entered). */
  async cancel(workshopId: string, partyId: string, awayId: string, by: { karigar: true } | { userId: string }) {
    const a = await this.one(workshopId, partyId, awayId);
    if (a.status === 'cancelled') return { away: awayView(a) };
    if (!('karigar' in by) && a.setBy !== 'owner') throw new AppError('HIS_DATES', 'He set these dates himself; only he can take them off', HttpStatus.FORBIDDEN);
    const row = await this.db.transaction(async (tx) => {
      const [r] = await tx.update(awayPeriods).set({ status: 'cancelled', cancelledAt: new Date() }).where(eq(awayPeriods.id, awayId)).returning();
      await this.events.append(tx, workshopId, { type: 'away.cancelled', data: { awayId, partyId, from: a.fromDate, to: a.toDate, wasStatus: a.status, by: 'karigar' in by ? 'karigar' : by.userId } });
      await resolveNeedsYou(tx, this.events, workshopId, { subject: 'away', id: awayId, outcome: 'cancelled' });
      return r!;
    });
    return { away: awayView(row) };
  }

  /** His own settings from his page: for now, whether receipts also come as a voice note. */
  async settings(workshopId: string, partyId: string, input: z.infer<typeof settingsSchema>) {
    const before = await this.person(workshopId, partyId);
    if (input.voiceReceipts !== undefined && input.voiceReceipts !== before.voiceReceipts) {
      await this.db.transaction(async (tx) => {
        await tx.update(parties).set({ voiceReceipts: input.voiceReceipts }).where(eq(parties.id, partyId));
        await this.events.append(tx, workshopId, { type: 'party.updated', data: { partyId, changes: { voiceReceipts: { from: before.voiceReceipts, to: input.voiceReceipts } }, pinChanged: false, by: 'karigar' } });
      });
    }
    return { voiceReceipts: input.voiceReceipts ?? before.voiceReceipts };
  }
}

/** The owner's side: see a person's away days, enter them for him (he confirms), take off what the owner entered. */
@Controller('parties/:id/away')
export class PartyAwayController {
  constructor(private readonly away: AwayService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.away.list(user.workshopId, id);
  }

  @Post()
  propose(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: awaySchema }) body: z.infer<typeof awaySchema>) {
    return this.away.proposeByOwner(user, id, onlyDates(body));
  }

  @Post(':awayId/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('awayId') awayId: string) {
    return this.away.cancel(user.workshopId, id, awayId, { userId: user.id });
  }
}

/** The karigar's side, from his signed account link. */
@Controller('account')
export class AccountAwayController {
  constructor(
    private readonly away: AwayService,
    private readonly links: LinksService,
  ) {}

  @Public()
  @Get('away')
  list(@Query('t') token: string) {
    const c = this.links.verify(token, 'account');
    return this.away.list(c.workshopId, c.partyId);
  }

  @Public()
  @Post('away')
  set(@Query('t') token: string, @Body({ schema: awaySchema }) body: z.infer<typeof awaySchema>) {
    const c = this.links.verify(token, 'account');
    return this.away.setByKarigar(c.workshopId, c.partyId, onlyDates(body));
  }

  @Public()
  @Post('away/:id/confirm')
  confirm(@Query('t') token: string, @Param('id') id: string) {
    const c = this.links.verify(token, 'account');
    return this.away.confirm(c.workshopId, c.partyId, id);
  }

  @Public()
  @Post('away/:id/cancel')
  cancel(@Query('t') token: string, @Param('id') id: string) {
    const c = this.links.verify(token, 'account');
    return this.away.cancel(c.workshopId, c.partyId, id, { karigar: true });
  }

  @Public()
  @Patch('settings')
  settings(@Query('t') token: string, @Body({ schema: settingsSchema }) body: z.infer<typeof settingsSchema>) {
    const c = this.links.verify(token, 'account');
    return this.away.settings(c.workshopId, c.partyId, body);
  }
}

@Module({ imports: [PlannerModule, LotsModule, AgentModule], controllers: [PartyAwayController, AccountAwayController], providers: [AwayService] })
export class AwayModule {}
