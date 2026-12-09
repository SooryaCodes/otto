import { Body, Controller, Get, Inject, Module, Param, Post, Query } from '@nestjs/common';
import { formatRupees, formatWeight } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Public, ToolsApiKey } from '../auth/auth.js';
import { AppError, notFound } from '../common/errors.js';
import { newId } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/db.module.js';
import { documents, lots, parties, payments } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { LotsModule, LotsService, todayIst } from '../lots/lots.js';
import { PapersModule, PapersService } from '../papers/papers.js';
import { PlannerModule } from '../planner/planner.service.js';
import { SettlementsModule } from '../settlements/settlements.js';
import { AgentActionsService } from './agent-actions.service.js';
import { AgentRunner } from './agent-runner.js';
import { LyzrClient } from './lyzr.js';

/** Without a status, everything but resolved items; `status=resolved` shows those, each with `resolvedWhy`. */
const listSchema = z.object({ status: z.enum(['pending', 'approved', 'rejected', 'sent', 'resolved']).optional() });
const approveSchema = z.object({ editedText: z.string().max(2000).optional() });
const rejectSchema = z.object({ reason: z.string().max(500).optional() });

/** What the owner sees: Otto AI's drafts, with Approve, Edit and Reject. */
@Controller('agent')
export class AgentController {
  constructor(
    private readonly actions: AgentActionsService,
    private readonly runner: AgentRunner,
  ) {}

  @Get('actions')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) q: z.infer<typeof listSchema>) {
    return this.actions.list(user.workshopId, q.status);
  }

  @Post('actions/:id/approve')
  approve(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: approveSchema }) body: z.infer<typeof approveSchema>) {
    return this.actions.approve(user, id, body.editedText);
  }

  @Post('actions/:id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: rejectSchema }) body: z.infer<typeof rejectSchema>) {
    return this.actions.reject(user, id, body.reason);
  }

  @Post('run')
  run(@CurrentUser() user: AuthUser) {
    return this.runner.run(user.workshopId);
  }
}

const ws = z.object({ workshopId: z.string() });
const messageSchema = ws.extend({ lotId: z.string(), partyId: z.string(), text: z.string().min(1).max(1000), reason: z.string().max(300) });
const replanSchema = ws.extend({ lotId: z.string(), newDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), messageToKarigar: z.string().min(1).max(1000), reason: z.string().max(300) });
const billSchema = ws.extend({ lotId: z.string() });
const alertSchema = ws.extend({ lotId: z.string().optional(), partyId: z.string().optional(), title: z.string().min(1).max(140), text: z.string().min(1).max(1000), reason: z.string().max(300) });

/**
 * Otto AI's tools on Lyzr (x-api-key). Reads are plain; every write creates a pending draft.
 * Numbers in drafts come from our code, never from the model.
 */
@Controller('tools')
export class ToolsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly actions: AgentActionsService,
    private readonly lotsService: LotsService,
    private readonly papers: PapersService,
    private readonly events: EventsService,
  ) {}

  private async lot(workshopId: string, lotId: string) {
    const [l] = await this.db.select().from(lots).where(and(eq(lots.workshopId, workshopId), eq(lots.id, lotId)));
    if (!l) throw notFound('Lot');
    return l;
  }

  @ToolsApiKey()
  @Get('open-lots')
  async openLots(@Query({ schema: ws }) q: z.infer<typeof ws>) {
    const list = await this.lotsService.list(q.workshopId, { status: 'open' });
    return { today: todayIst(), lots: list };
  }

  @ToolsApiKey()
  @Get('lots/:id/history')
  async history(@Param('id') id: string, @Query({ schema: ws }) q: z.infer<typeof ws>) {
    const detail = await this.lotsService.get(q.workshopId, id);
    const { events } = await this.events.forLot(q.workshopId, id);
    return { lot: detail, events: events.map((e) => ({ seq: e.seq, type: e.type, payload: e.payload, at: e.createdAt })) };
  }

  @ToolsApiKey()
  @Post('drafts/message')
  async message(@Body({ schema: messageSchema }) b: z.infer<typeof messageSchema>) {
    const l = await this.lot(b.workshopId, b.lotId);
    const a = await this.actions.draft(b.workshopId, { kind: 'reminder', lotId: l.id, partyId: b.partyId, title: `Message to karigar about ${l.ref} ${l.item}`, body: b.text, reason: b.reason, data: { key: `msg:${l.id}:${todayIst()}` }, source: 'lyzr', model: 'lyzr' });
    return { draftId: a.id, status: a.status };
  }

  @ToolsApiKey()
  @Post('drafts/replan')
  async replan(@Body({ schema: replanSchema }) b: z.infer<typeof replanSchema>) {
    const l = await this.lot(b.workshopId, b.lotId);
    if (b.newDueDate < todayIst()) throw new AppError('BAD_DATE', 'The new date must be today or later');
    if (l.occasionDate && b.newDueDate >= l.occasionDate) throw new AppError('BAD_DATE', 'The new date must be before the occasion date');
    const a = await this.actions.draft(b.workshopId, { kind: 'replan', lotId: l.id, partyId: l.karigarId, title: `Re-plan ${l.ref} ${l.item} to ${b.newDueDate}`, body: b.messageToKarigar, reason: b.reason, data: { key: `replan:${l.id}:${l.dueDate}`, oldDueDate: l.dueDate, newDueDate: b.newDueDate }, source: 'lyzr', model: 'lyzr' });
    return { draftId: a.id, status: a.status };
  }

  @ToolsApiKey()
  @Post('drafts/labour-bill')
  async bill(@Body({ schema: billSchema }) b: z.infer<typeof billSchema>) {
    const l = await this.lot(b.workshopId, b.lotId);
    const r = await this.papers.labourBillOrProblem(b.workshopId, l.id);
    if ('problem' in r) throw new AppError(r.problem.code, r.problem.message);
    const draft = r.draft;
    const a = await this.actions.draft(b.workshopId, {
      kind: 'labour_bill',
      lotId: l.id,
      title: `Challan and labour bill for ${l.ref} ${l.item}`,
      body: `Net ${formatWeight(draft.netMg)} g. Invoice total ${formatRupees(draft.bill.invoiceTotal)}; expected payment after TDS ${formatRupees(draft.bill.expectedPayment)}.`,
      reason: 'The piece is back and confirmed by both sides',
      data: { key: `bill:${l.id}` },
      source: 'lyzr',
      model: 'lyzr',
    });
    return { draftId: a.id, status: a.status, invoiceTotal: formatRupees(draft.bill.invoiceTotal) };
  }

  @ToolsApiKey()
  @Post('alerts')
  async alert(@Body({ schema: alertSchema }) b: z.infer<typeof alertSchema>) {
    const a = await this.actions.draft(b.workshopId, { kind: 'alert', lotId: b.lotId ?? null, partyId: b.partyId ?? null, title: b.title, body: b.text, reason: b.reason, data: { key: `alert:${b.lotId ?? b.partyId}:${b.title}` }, source: 'lyzr', model: 'lyzr' });
    return { draftId: a.id, status: a.status };
  }

  /** The tools as an OpenAPI 3 document, to import into Lyzr as a custom tool. */
  @Public()
  @Get('openapi.json')
  spec() {
    const server = `${this.env.PUBLIC_API_URL}/v1`;
    const body = (props: Record<string, unknown>, required: string[]) => ({ required: true, content: { 'application/json': { schema: { type: 'object', properties: props, required } } } });
    const str = { type: 'string' };
    return {
      openapi: '3.0.3',
      info: { title: 'Otto AI tools', version: '1', description: 'Read open lots and history; create drafts for the owner to approve. Nothing is sent without approval.' },
      servers: [{ url: server }],
      components: { securitySchemes: { apiKey: { type: 'apiKey', in: 'header', name: 'x-api-key' } } },
      security: [{ apiKey: [] }],
      paths: {
        '/tools/open-lots': { get: { operationId: 'listOpenLots', summary: 'Open lots with due dates, risk and loss', parameters: [{ name: 'workshopId', in: 'query', required: true, schema: str }], responses: { '200': { description: 'Open lots' } } } },
        '/tools/lots/{id}/history': { get: { operationId: 'getLotHistory', summary: 'Every weighing and event on a lot', parameters: [{ name: 'id', in: 'path', required: true, schema: str }, { name: 'workshopId', in: 'query', required: true, schema: str }], responses: { '200': { description: 'Lot history' } } } },
        '/tools/drafts/message': { post: { operationId: 'draftMessage', summary: 'Draft a message to a karigar in his language', requestBody: body({ workshopId: str, lotId: str, partyId: str, text: str, reason: str }, ['workshopId', 'lotId', 'partyId', 'text', 'reason']), responses: { '201': { description: 'Draft created' } } } },
        '/tools/drafts/replan': { post: { operationId: 'draftReplan', summary: 'Propose a new due date with a message to the karigar', requestBody: body({ workshopId: str, lotId: str, newDueDate: { type: 'string', description: 'YYYY-MM-DD' }, messageToKarigar: str, reason: str }, ['workshopId', 'lotId', 'newDueDate', 'messageToKarigar', 'reason']), responses: { '201': { description: 'Draft created' } } } },
        '/tools/drafts/labour-bill': { post: { operationId: 'draftLabourBill', summary: 'Draft the challan and labour bill for a returned lot (amounts computed by Otto)', requestBody: body({ workshopId: str, lotId: str }, ['workshopId', 'lotId']), responses: { '201': { description: 'Draft created' } } } },
        '/tools/alerts': { post: { operationId: 'raiseAlert', summary: 'Tell the owner about something to ask or check (never accuse)', requestBody: body({ workshopId: str, lotId: str, partyId: str, title: str, text: str, reason: str }, ['workshopId', 'title', 'text', 'reason']), responses: { '201': { description: 'Draft created' } } } },
      },
    };
  }
}

const smsSchema = z.object({ smsText: z.string().min(10).max(1000) });

/** Bank SMS pasted by the owner (the bank feed is simulated in this version). Code parses and matches; the owner approves. */
@Controller('payments')
export class PaymentsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly actions: AgentActionsService,
  ) {}

  @Post('parse')
  async parse(@CurrentUser() user: AuthUser, @Body({ schema: smsSchema }) b: z.infer<typeof smsSchema>) {
    const m = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i.exec(b.smsText);
    if (!m) throw new AppError('NO_AMOUNT', 'No amount found in this message');
    const [whole, frac = '0'] = m[1]!.replace(/,/g, '').split('.');
    const amountPaise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
    const paymentId = newId('pay');
    await this.db.insert(payments).values({ id: paymentId, workshopId: user.workshopId, amountPaise, sourceText: b.smsText, simulated: true });
    const bills = await this.db.select().from(documents).where(and(eq(documents.workshopId, user.workshopId), eq(documents.kind, 'labour_bill')));
    const match = bills.find((d) => Math.abs(((d.data as { amounts?: { expectedPayment: number } }).amounts?.expectedPayment ?? -1) - amountPaise) <= 100);
    const shops = await this.db.select().from(parties).where(and(eq(parties.workshopId, user.workshopId), eq(parties.type, 'shop')));
    const from = shops.find((s) => b.smsText.toLowerCase().includes(s.name.toLowerCase().split(' ')[0]!));
    const draft = await this.actions.draft(user.workshopId, {
      kind: 'payment_match',
      lotId: match?.lotId ?? null,
      partyId: from?.id ?? null,
      title: match ? `Payment ${formatRupees(amountPaise)} matches ${match.number}` : `Payment ${formatRupees(amountPaise)} with no matching bill`,
      body: match ? `Matches the expected payment after TDS on ${match.number}${from ? ` from ${from.name}` : ''}.` : 'No labour bill expects this amount. Check it by hand.',
      reason: 'Bank SMS pasted by the owner (simulated bank feed)',
      data: { key: `pay:${paymentId}`, paymentId, documentId: match?.id ?? null, amountPaise, simulated: true },
      source: 'rule',
    });
    return { paymentId, amount: formatRupees(amountPaise), matched: match ? { documentId: match.id, number: match.number } : null, draftId: draft.id, simulated: true };
  }
}

@Module({
  imports: [LotsModule, PapersModule, SettlementsModule, PlannerModule],
  controllers: [AgentController, ToolsController, PaymentsController],
  providers: [AgentActionsService, AgentRunner, LyzrClient],
  exports: [AgentActionsService, AgentRunner],
})
export class AgentModule {}
