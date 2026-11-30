import type { INestApplication } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { events, messages } from '../src/db/schema.js';
import { createApp } from './app.js';

/** A WhatsApp number change is an entry both sides sign: a tap from the old number, his PIN, or a forced change with a reason. */
describe('number changes (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;

  const tap = (from: string, payload: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.num.${payload}.${from}`, type: 'interactive', interactive: { button_reply: { id: payload } } }] } }] }] });
  const outs = async (partyId: string) => db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt));
  const party = async (id: string) => (await http.get(`/v1/parties/${id}`).set(auth).expect(200)).body;
  const propose = (id: string, whatsapp: string | null) => http.post(`/v1/parties/${id}/number-change`).set(auth).send({ whatsapp });
  const lastEvent = async (type: string) => {
    const [row] = await db.select().from(events).where(eq(events.type, type)).orderBy(desc(events.seq)).limit(1);
    return (row?.payload as { data: Record<string, unknown> } | undefined)?.data;
  };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    await http.post('/v1/demo/reset').expect(201);
    const session = await http.post('/v1/demo/session').expect(201);
    auth = { Authorization: `Bearer ${session.body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('waits for a tap from the old number; a tap from the new number does nothing', async () => {
    const before = (await outs('pty_demo_ravi')).length;
    const res = await propose('pty_demo_ravi', '+911000000071').expect(201);
    expect(res.body).toMatchObject({ plan: 'confirm', change: { status: 'pending', from: '+911000000001', to: '+911000000071' } });
    expect((await party('pty_demo_ravi')).whatsapp).toBe('+911000000001');
    expect((await party('pty_demo_ravi')).numberChange).toMatchObject({ id: res.body.change.id, status: 'pending' });
    // The old number gets the buttons, the new one a notice. Both show only the last four digits.
    const sent = (await outs('pty_demo_ravi')).slice(0, (await outs('pty_demo_ravi')).length - before);
    expect(sent).toHaveLength(2);
    expect(sent.every((m) => m.body.includes('****0071') && !m.body.includes('911000000071'))).toBe(true);

    const id = res.body.change.id as string;
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000071', `ok:${id}`)).expect(200);
    expect((await party('pty_demo_ravi')).whatsapp).toBe('+911000000001');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `ok:${id}`)).expect(200);
    const after = await party('pty_demo_ravi');
    expect(after.whatsapp).toBe('+911000000071');
    expect(after.numberChange).toBeNull();
    expect(await lastEvent('party.number_changed')).toMatchObject({ changeId: id, from: '+911000000001', to: '+911000000071', via: 'whatsapp' });
    // Both numbers are told it is done.
    expect((await outs('pty_demo_ravi')).slice(0, 2).every((m) => m.body.includes('****0071'))).toBe(true);
  });

  it('keeps the old number when he says Problem', async () => {
    const res = await propose('pty_demo_ravi', '+911000000072').expect(201);
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000071', `problem:${res.body.change.id}`)).expect(200);
    expect((await party('pty_demo_ravi')).whatsapp).toBe('+911000000071');
    expect(await lastEvent('party.number_change_refused')).toMatchObject({ changeId: res.body.change.id, to: '+911000000072' });
  });

  it('confirms at the bench only with his PIN', async () => {
    const res = await propose('pty_demo_manoj', '+911000000073').expect(201);
    const id = res.body.change.id as string;
    const waiting = (await http.get('/v1/bench/ws_demo/numbers').expect(200)).body as { numberChangeId: string; to: string }[];
    expect(waiting.find((w) => w.numberChangeId === id)?.to).toBe('****0073');
    await http.post('/v1/bench/confirm').send({ numberChangeId: id, partyId: 'pty_demo_manoj', pin: '9999' }).expect(401);
    expect((await party('pty_demo_manoj')).whatsapp).toBe('+911000000003');
    expect((await http.post('/v1/bench/confirm').send({ numberChangeId: id, partyId: 'pty_demo_manoj', pin: '1234' }).expect(201)).body.status).toBe('confirmed');
    expect((await party('pty_demo_manoj')).whatsapp).toBe('+911000000073');
  });

  it('lets the owner force it when the old phone is lost, with a written reason told to both numbers', async () => {
    await http.post('/v1/parties/pty_demo_biswajit/number-change/force').set(auth).send({ reason: 'Phone lost, came in person' }).expect(404);
    const res = await propose('pty_demo_biswajit', '+911000000074').expect(201);
    expect((await http.post('/v1/parties/pty_demo_biswajit/number-change/force').set(auth).send({ reason: 'lost' }).expect(400)).body.error.code).toBe('REASON_TOO_SHORT');
    const before = (await outs('pty_demo_biswajit')).length;
    const forced = await http.post('/v1/parties/pty_demo_biswajit/number-change/force').set(auth).send({ reason: 'Old phone lost on the train, he came in person' }).expect(201);
    expect(forced.body).toMatchObject({ id: res.body.change.id, status: 'forced', via: 'forced', reason: 'Old phone lost on the train, he came in person' });
    expect((await party('pty_demo_biswajit')).whatsapp).toBe('+911000000074');
    expect(await lastEvent('party.number_changed')).toMatchObject({ via: 'forced', reason: 'Old phone lost on the train, he came in person', from: '+911000000002', to: '+911000000074' });
    const told = (await outs('pty_demo_biswajit')).slice(0, (await outs('pty_demo_biswajit')).length - before);
    expect(told).toHaveLength(2);
    expect(told.every((m) => m.body.includes('Old phone lost on the train'))).toBe(true);
    // A tap on the old buttons after that changes nothing.
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000002', `problem:${res.body.change.id}`)).expect(200);
    expect((await party('pty_demo_biswajit')).whatsapp).toBe('+911000000074');
  });

  it('replaces an older proposal, and sets a first number at once', async () => {
    const first = await propose('pty_demo_shafeeq', '+911000000075').expect(201);
    const second = await propose('pty_demo_shafeeq', '+911000000076').expect(201);
    expect((await party('pty_demo_shafeeq')).numberChange.id).toBe(second.body.change.id);
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000004', `ok:${first.body.change.id}`)).expect(200);
    expect((await party('pty_demo_shafeeq')).whatsapp).toBe('+911000000004');

    const added = await http.post('/v1/parties').set(auth).send({ name: 'New helper', type: 'karigar', language: 'hi' }).expect(201);
    const set = await propose(added.body.id, '+911000000077').expect(201);
    expect(set.body).toMatchObject({ plan: 'first', change: { status: 'confirmed', via: 'first' } });
    expect((await party(added.body.id)).whatsapp).toBe('+911000000077');
  });

  it('keeps the chain verifiable', async () => {
    expect((await http.get('/v1/events/verify').set(auth).expect(200)).body.ok).toBe(true);
  });
});
