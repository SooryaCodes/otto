import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { LinksService } from '../src/links/links.js';
import { cloud, createApp } from './app.js';

const photo = () => randomBytes(2048);

describe('weighing flow (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let lotId: string;

  const weigh = (data: Record<string, unknown>, body: Buffer = photo()) =>
    http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ capturedAt: new Date().toISOString(), ...data }))
      .attach('photo', body, { filename: 'scale.jpg', contentType: 'image/jpeg' });

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    await http.post('/v1/demo/reset').expect(201);
    const session = await http.post('/v1/demo/session').expect(201);
    auth = { Authorization: `Bearer ${session.body.accessToken}` };
    const lot = await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Test ring', purityPpt: 916, dueDate: '2027-01-15' }).expect(201);
    lotId = lot.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a login', async () => {
    await http.get('/v1/board').expect(401);
  });

  it('accepts two agreeing readings and waits for the karigar', async () => {
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '12.345 g', clientId: 'e2e-issue-1' }).expect(201);
    expect(res.body).toMatchObject({ status: 'pending', weight: '12.345', check: { ok: true, findings: [] } });
    expect(res.body.confirmations).toEqual([expect.objectContaining({ side: 'giver', via: 'app', decision: 'ok' })]);
  });

  it('returns the first result when the phone retries with the same clientId', async () => {
    const first = await weigh({ lotId, direction: 'issue', phoneReading: '1.000', clientId: 'e2e-retry' }).expect(201);
    const again = await weigh({ lotId, direction: 'issue', phoneReading: '9.999', clientId: 'e2e-retry' }).expect(201);
    expect(again.body.id).toBe(first.body.id);
    expect(again.body.replayed).toBe(true);
    expect(again.body.weight).toBe('1.000');
  });

  it('blocks when the cloud reading disagrees with the phone', async () => {
    cloud.next = '68.000';
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '62.000', clientId: 'e2e-disagree' }).expect(201);
    expect(res.body.status).toBe('blocked');
    expect(res.body.weight).toBeNull();
    expect(res.body.check.findings.map((f: { code: string }) => f.code)).toEqual(['READINGS_DISAGREE']);
  });

  it('blocks a photo that was already used', async () => {
    const body = photo();
    await weigh({ lotId, direction: 'issue', phoneReading: '2.000', clientId: 'e2e-photo-a' }, body).expect(201);
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '2.000', clientId: 'e2e-photo-b' }, body).expect(201);
    expect(res.body.check.findings.map((f: { code: string }) => f.code)).toContain('PHOTO_REUSED');
  });

  it('blocks a return heavier than what was issued', async () => {
    const res = await weigh({ lotId, direction: 'return', phoneReading: '500.000', clientId: 'e2e-return-big' }).expect(201);
    expect(res.body.check.findings.map((f: { code: string }) => f.code)).toContain('RETURN_EXCEEDS_ISSUED');
  });

  it('locks the weighing when the karigar taps OK on the link, and only once', async () => {
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '3.210', clientId: 'e2e-link' }).expect(201);
    const links = app.get(LinksService);
    const token = links.sign({ kind: 'confirm', partyId: 'pty_demo_ravi', weighingId: res.body.id, workshopId: 'ws_demo' });
    const view = await http.get(`/v1/confirm/${token}`).expect(200);
    expect(view.body).toMatchObject({ party: { name: 'Ravi', language: 'ml' }, weighing: { weight: '3.210', status: 'pending' } });
    const ok = await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(201);
    expect(ok.body.status).toBe('locked');
    const twice = await http.post(`/v1/confirm/${token}`).send({ decision: 'problem' }).expect(201);
    expect(twice.body.status).toBe('locked');
  });

  it('refuses a link for someone else', async () => {
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '4.000', clientId: 'e2e-wrong-person' }).expect(201);
    const token = app.get(LinksService).sign({ kind: 'confirm', partyId: 'pty_demo_manoj', weighingId: res.body.id, workshopId: 'ws_demo' });
    await http.get(`/v1/confirm/${token}`).expect(403);
  });

  it('opens a dispute when the karigar taps Problem on WhatsApp from his own number', async () => {
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '5.000', clientId: 'e2e-whatsapp' }).expect(201);
    const tap = (from: string, payload: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.${from}`, type: 'button', button: { payload, text: 'Problem' } }] } }] }] });
    await http.post('/v1/webhooks/whatsapp').send(tap('919999999999', `problem:${res.body.id}`)).expect(200);
    const still = await http.get(`/v1/weighings/${res.body.id}`).set(auth).expect(200);
    expect(still.body.status).toBe('pending');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `problem:${res.body.id}`)).expect(200);
    const after = await http.get(`/v1/weighings/${res.body.id}`).set(auth).expect(200);
    expect(after.body.status).toBe('disputed');
  });

  it('shows the lot with only locked weight counted, and a chain that verifies', async () => {
    const lot = await http.get(`/v1/lots/${lotId}`).set(auth).expect(200);
    expect(lot.body.issued).toBe('3.210');
    expect(lot.body.loss).toBeNull();
    const events = await http.get(`/v1/lots/${lotId}/events`).set(auth).expect(200);
    expect(events.body.verify.ok).toBe(true);
    expect(events.body.events.map((e: { type: string }) => e.type)).toContain('weighing.locked');
  });

  it("gives the karigar his own account by link, and nobody else's", async () => {
    const token = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_ravi', workshopId: 'ws_demo' });
    const res = await http.get(`/v1/account?t=${token}`).expect(200);
    expect(res.body.party.name).toBe('Ravi');
    expect(res.body.entries.every((e: { status: string }) => e.status !== 'blocked')).toBe(true);
    await http.get('/v1/account?t=not-a-token').expect(401);
  });
});
