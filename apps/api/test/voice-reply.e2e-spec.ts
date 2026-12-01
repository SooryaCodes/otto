import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { messages } from '../src/db/schema.js';
import { createApp, heard } from './app.js';

/** Voice replies are read back; only a tap from the karigar's own number locks. Then he gets a receipt. */
describe('voice replies and receipts (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;

  const voice = (from: string, id: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id, type: 'audio', audio: { id: `media.${id}`, mime_type: 'audio/ogg' } }] } }] }] });
  const tap = (from: string, payload: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.tap.${payload}`, type: 'interactive', interactive: { button_reply: { id: payload } } }] } }] }] });
  const lastOut = async (partyId: string) =>
    (await db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt)).limit(1))[0];

  beforeAll(async () => {
    app = await createApp({ voice: true });
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    await http.post('/v1/demo/reset').expect(201);
    const session = await http.post('/v1/demo/session').expect(201);
    auth = { Authorization: `Bearer ${session.body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('reads a voice OK back with buttons instead of locking, then locks on the tap and sends a receipt', async () => {
    // Clear Ravi's queue so exactly one weighing waits for him.
    const waiting = (await http.get('/v1/bench/ws_demo/waiting').expect(200)).body.filter((w: { party: { id: string } }) => w.party.id === 'pty_demo_ravi');
    for (const w of waiting) await http.post('/v1/demo/simulate-reply').send({ weighingId: w.weighingId, decision: 'ok' });
    const lot = await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Voice ring', purityPpt: 916 }).expect(201);
    const res = await http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ capturedAt: new Date().toISOString(), lotId: lot.body.id, direction: 'issue', phoneReading: '8.000', clientId: 'e2e-voice-ok' }))
      .attach('photo', randomBytes(2048), { filename: 'scale.jpg', contentType: 'image/jpeg' })
      .expect(201);

    heard.next = 'ശരി';
    await http.post('/v1/webhooks/whatsapp').send(voice('911000000001', 'wamid.voice.1')).expect(200);
    expect((await http.get(`/v1/weighings/${res.body.id}`).set(auth)).body.status).toBe('pending');
    const readBack = await lastOut('pty_demo_ravi');
    expect(readBack).toMatchObject({ weighingId: res.body.id });
    expect(readBack!.body).toContain('8.000 g');
    expect(readBack!.body).toContain('OK');

    // A tap from another number does nothing; his own tap locks.
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000098', `ok:${res.body.id}`)).expect(200);
    expect((await http.get(`/v1/weighings/${res.body.id}`).set(auth)).body.status).toBe('pending');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `ok:${res.body.id}`)).expect(200);
    const after = await http.get(`/v1/weighings/${res.body.id}`).set(auth).expect(200);
    expect(after.body.status).toBe('locked');

    const receipt = await lastOut('pty_demo_ravi');
    expect(receipt!.body).toMatch(/8\.000 g/);
    expect(receipt!.body).toMatch(/\d+\.\d{3} g/);
  });

  it('records every change to a person in the chain and tells them, on the old number too', async () => {
    const outs = async () => db.select().from(messages).where(and(eq(messages.partyId, 'pty_demo_manoj'), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt));
    const before = (await outs()).length;
    const original = (await http.get('/v1/parties/pty_demo_manoj').set(auth).expect(200)).body;
    const patched = await http.patch('/v1/parties/pty_demo_manoj').set(auth).send({ whatsapp: '+911000000077' }).expect(200);
    // Patching one field leaves the others alone.
    expect(patched.body.language).toBe(original.language);
    expect(patched.body.terms).toEqual(original.terms);
    // A new number is only proposed: it waits for him to confirm from the old one.
    expect(patched.body.whatsapp).toBe(original.whatsapp);
    expect(patched.body.numberChange).toMatchObject({ status: 'pending', from: original.whatsapp, to: '+911000000077' });
    const afterNumber = await outs();
    expect(afterNumber.length - before).toBe(2);
    expect(afterNumber[0]!.body).toContain('****0077');
    expect(afterNumber[0]!.body).not.toContain('911000000077');

    const party = (await http.get('/v1/parties/pty_demo_manoj').set(auth).expect(200)).body;
    await http.patch('/v1/parties/pty_demo_manoj').set(auth).send({ terms: { ...party.terms, wastageBp: 40 } }).expect(200);
    const afterTerms = await outs();
    expect(afterTerms[0]!.body).toContain('→ 0.40%');

    // Lots issued before the change keep the terms agreed then.
    const lots = (await http.get('/v1/lots?karigarId=pty_demo_manoj').set(auth).expect(200)).body as { agreedWastageBp: number | null }[];
    expect(lots.length).toBeGreaterThan(0);
    expect(lots.every((l) => l.agreedWastageBp === null || l.agreedWastageBp === party.terms.wastageBp)).toBe(true);
    const fresh = await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_manoj', item: 'New terms ring', purityPpt: 916 }).expect(201);
    expect(fresh.body.agreedWastageBp).toBe(40);

    const chain = (await http.get('/v1/events/verify').set(auth).expect(200)).body;
    expect(chain.ok).toBe(true);
    const { events } = await import('../src/db/schema.js');
    const rows = await db.select().from(events).where(eq(events.type, 'party.updated')).orderBy(desc(events.seq));
    const data = (rows[0]!.payload as { data: { partyId: string; changes: Record<string, { from: unknown; to: unknown }> } }).data;
    expect(data.partyId).toBe('pty_demo_manoj');
    expect(data.changes.wastageBp).toEqual({ from: party.terms.wastageBp, to: 40 });
  });

  it('sends a voice note it cannot understand to the owner', async () => {
    heard.next = null;
    await http.post('/v1/webhooks/whatsapp').send(voice('911000000001', 'wamid.voice.2')).expect(200);
    const alerts = (await http.get('/v1/agent/actions?status=pending').set(auth)).body.filter((a: { kind: string; title: string }) => a.kind === 'alert' && a.title === 'Ravi replied by voice');
    expect(alerts.length).toBeGreaterThan(0);
  });
});
