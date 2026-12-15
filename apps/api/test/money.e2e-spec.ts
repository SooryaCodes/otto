import type { INestApplication } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { events, messages } from '../src/db/schema.js';
import { LinksService } from '../src/links/links.js';
import { todayIst } from '../src/lots/lots.js';
import { createApp, heard } from './app.js';

/** Advances and part payments are signed like a weighing, and netted in the settlement line by line. */
describe('money entries (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;
  let n = 0;

  const tap = (from: string, payload: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.tap.${payload}.${from}`, type: 'interactive', interactive: { button_reply: { id: payload } } }] } }] }] });
  const voice = (from: string, id: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id, type: 'audio', audio: { id: `media.${id}`, mime_type: 'audio/ogg' } }] } }] }] });
  const outs = async (partyId: string) => db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt));
  const give = (partyId: string, amountPaise: number, extra: Record<string, unknown> = {}) => {
    n += 1;
    return http.post('/v1/money').set(auth).send({ partyId, kind: 'advance', amountPaise, clientId: `money-e2e-${n}-${Date.now()}`, ...extra });
  };
  const status = async (id: string) => (await http.get(`/v1/money/${id}`).set(auth).expect(200)).body.status as string;

  beforeAll(async () => {
    app = await createApp({ voice: true });
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    await http.post('/v1/demo/reset').expect(201);
    const session = await http.post('/v1/demo/session').expect(201);
    auth = { Authorization: `Bearer ${session.body.accessToken}` };
    // Sign what the sample workshop leaves waiting, so each test controls the queue.
    await http.post('/v1/demo/simulate-reply').send({ moneyId: 'mny_demo_2', decision: 'ok' }).expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('records an advance as waiting, signed by the owner, and asks the karigar with buttons', async () => {
    const res = await give('pty_demo_ravi', 250_000, { note: 'Weekly advance' }).expect(201);
    expect(res.body).toMatchObject({ kind: 'advance', amountPaise: 250_000, amountText: '₹2,500.00', date: todayIst(), status: 'pending', replayed: false });
    expect(res.body.confirmations).toEqual([expect.objectContaining({ side: 'giver', via: 'app', decision: 'ok' })]);
    const ask = (await outs('pty_demo_ravi'))[0]!;
    expect(ask.body).toContain('₹2,500.00');
    expect(ask.body).toContain('/c/');
    expect(ask.weighingId).toBeNull();
  });

  it('locks only on a tap from his own number, then sends a receipt', async () => {
    const res = await give('pty_demo_ravi', 100_000).expect(201);
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000098', `ok:${res.body.id}`)).expect(200);
    expect(await status(res.body.id)).toBe('pending');
    // Another karigar's number cannot sign it either.
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000002', `ok:${res.body.id}`)).expect(200);
    expect(await status(res.body.id)).toBe('pending');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `ok:${res.body.id}`)).expect(200);
    const after = (await http.get(`/v1/money/${res.body.id}`).set(auth).expect(200)).body;
    expect(after.status).toBe('locked');
    expect(after.confirmations).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'receiver', via: 'whatsapp', decision: 'ok' })]));
    const receipt = (await outs('pty_demo_ravi'))[0]!;
    expect(receipt.body).toContain('₹1,000.00');
    // A second tap changes nothing.
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `problem:${res.body.id}`)).expect(200);
    expect(await status(res.body.id)).toBe('locked');
    const [ev] = await db.select().from(events).where(eq(events.type, 'money.locked')).orderBy(desc(events.seq)).limit(1);
    expect((ev!.payload as { data: { moneyId: string } }).data.moneyId).toBe(res.body.id);
  });

  it('goes to dispute on Problem and tells the owner', async () => {
    const pending = (await http.get('/v1/money?partyId=pty_demo_ravi&status=pending').set(auth).expect(200)).body as { id: string }[];
    for (const p of pending) await http.post('/v1/demo/simulate-reply').send({ moneyId: p.id, decision: 'ok' }).expect(201);
    const res = await give('pty_demo_ravi', 70_000).expect(201);
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `problem:${res.body.id}`)).expect(200);
    expect(await status(res.body.id)).toBe('disputed');
    const alerts = (await http.get('/v1/agent/actions?status=pending').set(auth)).body as { kind: string; data: { moneyId?: string } }[];
    expect(alerts.some((a) => a.kind === 'alert' && a.data.moneyId === res.body.id)).toBe(true);
  });

  it('reads a voice OK about money back with buttons, and only the tap locks', async () => {
    const res = await give('pty_demo_ravi', 30_000).expect(201);
    heard.next = 'ശരി';
    await http.post('/v1/webhooks/whatsapp').send(voice('911000000001', 'wamid.money.voice.1')).expect(200);
    expect(await status(res.body.id)).toBe('pending');
    const readBack = (await outs('pty_demo_ravi'))[0]!;
    expect(readBack.body).toContain('₹300.00');
    expect(readBack.body).toContain('OK');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `ok:${res.body.id}`)).expect(200);
    expect(await status(res.body.id)).toBe('locked');
  });

  it('confirms by the signed link and at the bench with his PIN', async () => {
    const byLink = await give('pty_demo_biswajit', 120_000).expect(201);
    const token = app.get(LinksService).sign({ kind: 'money', partyId: 'pty_demo_biswajit', moneyId: byLink.body.id, workshopId: 'ws_demo' });
    const view = (await http.get(`/v1/confirm/${token}`).expect(200)).body;
    expect(view).toMatchObject({ subject: 'money', party: { id: 'pty_demo_biswajit' }, money: { id: byLink.body.id, amountText: '₹1,200.00', status: 'pending' } });
    // A link for someone else's entry is refused.
    const wrong = app.get(LinksService).sign({ kind: 'money', partyId: 'pty_demo_ravi', moneyId: byLink.body.id, workshopId: 'ws_demo' });
    await http.get(`/v1/confirm/${wrong}`).expect(403);
    expect((await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(201)).body.status).toBe('locked');

    const atBench = await give('pty_demo_biswajit', 80_000).expect(201);
    const waiting = (await http.get('/v1/bench/ws_demo/money').expect(200)).body as { moneyId: string; amountText: string }[];
    expect(waiting.find((w) => w.moneyId === atBench.body.id)?.amountText).toBe('₹800.00');
    await http.post('/v1/bench/confirm').send({ moneyId: atBench.body.id, partyId: 'pty_demo_ravi', pin: '1234' }).expect(400);
    await http.post('/v1/bench/confirm').send({ moneyId: atBench.body.id, partyId: 'pty_demo_biswajit', pin: '9999' }).expect(401);
    expect((await http.post('/v1/bench/confirm').send({ moneyId: atBench.body.id, partyId: 'pty_demo_biswajit', pin: '1234' }).expect(201)).body.status).toBe('locked');
    // The bench needs exactly one thing to sign; a weighing still signs as before.
    await http.post('/v1/bench/confirm').send({ partyId: 'pty_demo_shafeeq', pin: '1234' }).expect(400);
    expect((await http.post('/v1/bench/confirm').send({ weighingId: 'wgh_demo_6', partyId: 'pty_demo_shafeeq', pin: '1234' }).expect(201)).body.status).toBe('locked');
  });

  it('refuses amounts that are not whole paise, future dates and shops, and replays a retry', async () => {
    expect((await give('pty_demo_ravi', 0).expect(400)).body.error.code).toBe('MONEY_INVALID');
    expect((await give('pty_demo_ravi', 10.5).expect(400)).body.error.details.findings).toEqual(['AMOUNT_NOT_WHOLE_PAISE']);
    expect((await give('pty_demo_ravi', 100, { date: '2999-01-01' }).expect(400)).body.error.details.findings).toEqual(['DATE_IN_FUTURE']);
    expect((await give('pty_demo_ruby', 100).expect(400)).body.error.code).toBe('NOT_A_WORKER');
    const first = await http.post('/v1/money').set(auth).send({ partyId: 'pty_demo_manoj', kind: 'part_payment', amountPaise: 40_000, clientId: 'money-e2e-retry-1' }).expect(201);
    const again = await http.post('/v1/money').set(auth).send({ partyId: 'pty_demo_manoj', kind: 'part_payment', amountPaise: 99_900, clientId: 'money-e2e-retry-1' }).expect(201);
    expect(again.body).toMatchObject({ id: first.body.id, amountPaise: 40_000, replayed: true });
  });

  it('nets only signed entries in the settlement, line by line, and flags the rest', async () => {
    // Manoj: the sample advance of ₹5,000 is locked; the part payment above is still waiting.
    const preview = (await http.get('/v1/settlements/preview?partyId=pty_demo_manoj').set(auth).expect(200)).body;
    expect(preview.labourPaise).toBe(1_146_000);
    expect(preview.money.lines).toEqual([expect.objectContaining({ id: 'mny_demo_1', amountPaise: 500_000, amountText: '-₹5,000.00' })]);
    expect(preview.money.waiting).toEqual([expect.objectContaining({ kind: 'part_payment', amountPaise: 40_000 })]);
    expect(preview.netPaise).toBe(646_000);
    expect(preview.net).toBe('₹6,460.00');

    await http.post('/v1/agent/run').set(auth).send({}).expect(201);
    const drafts = (await http.get('/v1/agent/actions?status=pending').set(auth).expect(200)).body as { id: string; kind: string; partyId: string; title: string; body: string }[];
    const draft = drafts.find((a) => a.kind === 'settlement' && a.partyId === 'pty_demo_manoj')!;
    // The title is what he is paid, not the labour before the advance came off.
    expect(draft.title).toBe('Settlement for Manoj: ₹6,460.00 to pay (labour ₹11,460.00)');
    expect(draft.body).toContain('Advance');
    expect(draft.body).toContain('-₹5,000.00');
    expect(draft.body).toContain('waiting for his OK');
    await http.post(`/v1/agent/actions/${draft.id}/approve`).set(auth).send({}).expect(201);

    const accountToken = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_manoj', workshopId: 'ws_demo' });
    const account = (await http.get(`/v1/account?t=${accountToken}`).expect(200)).body;
    const sent = account.settlements[0];
    expect(sent).toMatchObject({ status: 'sent', labour: '₹11,460.00', net: '₹6,460.00' });
    expect(sent.money.lines.map((l: { id: string }) => l.id)).toEqual(['mny_demo_1']);
    expect(account.money.map((m: { id: string }) => m.id)).toContain('mny_demo_1');
    const ready = (await outs('pty_demo_manoj'))[0]!;
    expect(ready.body).toContain('₹6,460.00');

    // The advance is now settled: it is not taken off twice.
    const next = (await http.get('/v1/settlements/preview?partyId=pty_demo_manoj').set(auth).expect(200)).body;
    expect(next.money.lines).toEqual([]);
    expect(next.money.waiting).toHaveLength(1);
  });

  it('keeps the chain verifiable', async () => {
    expect((await http.get('/v1/events/verify').set(auth).expect(200)).body.ok).toBe(true);
  });
});
