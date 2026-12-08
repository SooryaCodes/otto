import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { canonicalJson, formatWeight, parseWeight } from '@otto/domain';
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

  it('slows down repeated wrong logins', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i += 1) codes.push((await http.post('/v1/auth/login').send({ phone: '+911000000099', password: 'wrong-password' })).status);
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codes.slice(10)).toContain(429);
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
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000098', `problem:${res.body.id}`)).expect(200);
    const still = await http.get(`/v1/weighings/${res.body.id}`).set(auth).expect(200);
    expect(still.body.status).toBe('pending');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000001', `problem:${res.body.id}`)).expect(200);
    const after = await http.get(`/v1/weighings/${res.body.id}`).set(auth).expect(200);
    expect(after.body.status).toBe('disputed');
  });

  it('takes a typed reply in Malayalam as OK when exactly one weighing is waiting', async () => {
    await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Chain', purityPpt: 916 }).expect(201);
    const waiting = (await http.get('/v1/bench/ws_demo/waiting').expect(200)).body.filter((w: { party: { id: string } }) => w.party.id === 'pty_demo_ravi');
    for (const w of waiting) await http.post('/v1/demo/simulate-reply').send({ weighingId: w.weighingId, decision: 'ok' });
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '6.000', clientId: 'e2e-text-reply' }).expect(201);
    const text = (from: string, body: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.t.${body}`, type: 'text', text: { body } }] } }] }] });
    await http.post('/v1/webhooks/whatsapp').send(text('911000000001', 'ശരി')).expect(200);
    const after = await http.get(`/v1/weighings/${res.body.id}`).set(auth).expect(200);
    expect(after.body.status).toBe('locked');
    expect(after.body.confirmations.map((c: { via: string }) => c.via)).toContain('whatsapp');
  });

  it('sends an unclear reply to the owner instead of guessing', async () => {
    const res = await weigh({ lotId, direction: 'issue', phoneReading: '7.000', clientId: 'e2e-unclear' }).expect(201);
    const text = { entry: [{ changes: [{ value: { messages: [{ from: '911000000001', id: 'wamid.unclear', type: 'text', text: { body: 'ok but 2 grams less' } }] } }] }] };
    await http.post('/v1/webhooks/whatsapp').send(text).expect(200);
    expect((await http.get(`/v1/weighings/${res.body.id}`).set(auth)).body.status).toBe('pending');
    const alerts = (await http.get('/v1/agent/actions?status=pending').set(auth)).body.filter((a: { kind: string; title: string }) => a.kind === 'alert' && a.title.startsWith('Ravi replied'));
    expect(alerts[0].body).toContain('2 grams less');
  });

  it('exports a lot as evidence whose SHA-256 anyone can recompute', async () => {
    const res = await http.get(`/v1/lots/${lotId}/evidence`).set(auth).expect(200);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="otto-evidence-.+\.json"/);
    const file = res.body;
    expect(file.integrity.algorithm).toBe('SHA-256');
    expect(file.integrity.workshopChain.verify.ok).toBe(true);
    expect(file.record.events.length).toBeGreaterThan(0);
    expect(file.record.weighings.every((w: { photoSha256: string }) => /^[0-9a-f]{64}$/.test(w.photoSha256))).toBe(true);
    const { createHash } = await import('node:crypto');
    expect(createHash('sha256').update(canonicalJson(file.record)).digest('hex')).toBe(file.integrity.recordSha256);
    // Change one gram anywhere and the hash no longer matches.
    const tampered = JSON.parse(JSON.stringify(file.record));
    tampered.weighings[0].weight = '999.000';
    expect(createHash('sha256').update(canonicalJson(tampered)).digest('hex')).not.toBe(file.integrity.recordSha256);
  });

  it('shows the lot with only locked weight counted, and a chain that verifies', async () => {
    const lot = await http.get(`/v1/lots/${lotId}`).set(auth).expect(200);
    const locked = lot.body.weighings.filter((w: { status: string; direction: string }) => w.status === 'locked' && w.direction === 'issue');
    const lockedMg = locked.reduce((sum: number, w: { weight: string }) => sum + parseWeight(w.weight), 0);
    expect(lot.body.issued).toBe(formatWeight(lockedMg));
    expect(lot.body.weighings.some((w: { status: string }) => w.status === 'blocked' || w.status === 'pending' || w.status === 'disputed')).toBe(true);
    expect(lot.body.loss).toBeNull();
    const events = await http.get(`/v1/lots/${lotId}/events`).set(auth).expect(200);
    expect(events.body.verify.ok).toBe(true);
    expect(events.body.events.map((e: { type: string }) => e.type)).toContain('weighing.locked');
    // The lot page's line, "The workshop's record checks out: N entries, M of them for this lot", reads
    // N from verify (the whole workshop chain) and M from the events (only this lot's).
    const whole = await http.get('/v1/events/verify').set(auth).expect(200);
    expect(events.body.verify.length).toBe(whole.body.length);
    expect(events.body.events.every((e: { lotId: string | null }) => e.lotId === lotId)).toBe(true);
    expect(events.body.events.length).toBeLessThan(events.body.verify.length);
  });

  it("gives the karigar his own account by link, and nobody else's", async () => {
    const token = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_ravi', workshopId: 'ws_demo' });
    const res = await http.get(`/v1/account?t=${token}`).expect(200);
    expect(res.body.party.name).toBe('Ravi');
    expect(res.body.entries.every((e: { status: string }) => e.status !== 'blocked')).toBe(true);
    await http.get('/v1/account?t=not-a-token').expect(401);
  });

  it('puts an answer link on each weight in his account that still waits for his OK', async () => {
    const waiting = await weigh({ lotId, direction: 'issue', phoneReading: '3.210', clientId: 'e2e-account-link' }).expect(201);
    const token = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_ravi', workshopId: 'ws_demo' });
    const res = await http.get(`/v1/account?t=${token}`).expect(200);
    type Entry = { id: string; status: string; confirmUrl: string | null };
    const entry = (res.body.entries as Entry[]).find((e) => e.id === waiting.body.id);
    expect(entry?.status).toBe('pending');
    expect(entry?.confirmUrl).toMatch(/\/c\/[^/?]+$/);
    expect((res.body.entries as Entry[]).filter((e) => e.status !== 'pending').every((e) => e.confirmUrl === null)).toBe(true);
    // The link opens that same weight, for him.
    const view = await http.get(`/v1/confirm/${entry!.confirmUrl!.split('/c/')[1]}`).expect(200);
    expect(view.body.weighing.id).toBe(waiting.body.id);
  });
});

describe('disputes and records (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('walks a dispute up the ladder; the agreed weight is a new entry that locks only on his OK', async () => {
    await http.post('/v1/demo/simulate-reply').send({ weighingId: 'wgh_demo_6', decision: 'problem', note: 'My scale shows 3.950' }).expect(201);
    const [d] = (await http.get('/v1/disputes').set(auth).expect(200)).body;
    expect(d).toMatchObject({ stage: 'scale_gap', weighing: { weight: '4.000', status: 'disputed' }, correction: null });
    await http.post(`/v1/disputes/${d.id}/advance`).set(auth).send({ stage: 'scale_gap', note: 'x' }).expect(400);
    await http.post(`/v1/disputes/${d.id}/advance`).set(auth).send({ stage: 'third_scale', note: 'Weighed at the hallmarking centre' }).expect(201);
    const closedRes = await http.post(`/v1/disputes/${d.id}/close`).set(auth).send({ outcome: 'Third scale read 3.990; both agreed', agreedWeight: '3.990' }).expect(201);
    expect(closedRes.body.correction).toMatchObject({ weight: '3.990', status: 'pending' });

    // The disputed weighing keeps what was read and never locks; the agreed weight waits for him.
    const w = await http.get('/v1/weighings/wgh_demo_6').set(auth).expect(200);
    expect(w.body).toMatchObject({ status: 'disputed', weight: '4.000' });
    const correctionId = closedRes.body.correction.id as string;
    const c = await http.get(`/v1/weighings/${correctionId}`).set(auth).expect(200);
    expect(c.body).toMatchObject({ status: 'pending', weight: '3.990', lotId: 'lot_demo_4' });
    expect(c.body.check.findings.map((f: { code: string }) => f.code)).toEqual(['AGREED_AFTER_DISPUTE']);
    expect(c.body.confirmations).toEqual([expect.objectContaining({ side: 'giver', via: 'app', decision: 'ok' })]);

    await http.post('/v1/demo/simulate-reply').send({ weighingId: correctionId, decision: 'ok' }).expect(201);
    expect((await http.get(`/v1/weighings/${correctionId}`).set(auth).expect(200)).body.status).toBe('locked');
    const after = (await http.get('/v1/disputes').set(auth).expect(200)).body.find((x: { id: string }) => x.id === d.id);
    expect(after).toMatchObject({ stage: 'closed', weighing: { status: 'disputed' }, correction: { id: correctionId, status: 'locked' } });

    const ev = await http.get('/v1/lots/lot_demo_4/events').set(auth).expect(200);
    const closed = ev.body.events.find((e: { type: string }) => e.type === 'dispute.closed');
    expect(closed.payload.data).toMatchObject({ readWeight: '4.000', agreedWeight: '3.990', correctionId });
    const captured = ev.body.events.find((e: { type: string; payload: { data: { weighingId?: string } } }) => e.type === 'weighing.captured' && e.payload.data.weighingId === correctionId);
    expect(captured.payload.data).toMatchObject({ correctionOf: 'wgh_demo_6', disputeId: d.id, weight: '3.990' });
    expect(ev.body.verify.ok).toBe(true);
  });

  it('lets only the karigar share his record, until a date he sets', async () => {
    const accountToken = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_manoj', workshopId: 'ws_demo' });
    await http.post(`/v1/account/consents?t=${accountToken}`).send({ viewer: 'Sample Co-operative Bank', until: '2020-01-01' }).expect(400);
    const grant = await http.post(`/v1/account/consents?t=${accountToken}`).send({ viewer: 'Sample Co-operative Bank', until: '2099-01-01' }).expect(201);
    const token = grant.body.link.split('/records/')[1];
    const rec = await http.get(`/v1/records/${token}`).expect(200);
    expect(rec.body).toMatchObject({ party: { name: 'Manoj' }, goldHandled: '59.082', lotsDelivered: 1, lenderConnection: { simulated: true }, consent: { viewer: 'Sample Co-operative Bank' } });
    expect(rec.body.wastage).toEqual({ lossBp: 61, agreedBp: 250 });

    // He sees who he shared with, and can take it back in one tap.
    const list = await http.get(`/v1/account/consents?t=${accountToken}`).expect(200);
    expect(list.body.find((c: { id: string }) => c.id === grant.body.consentId)).toMatchObject({ viewer: 'Sample Co-operative Bank', status: 'active' });
    const relink = list.body.find((c: { id: string }) => c.id === grant.body.consentId).link.split('/records/')[1];
    await http.get(`/v1/records/${relink}`).expect(200);
    await http.post(`/v1/account/consents/${grant.body.consentId}/revoke?t=${accountToken}`).expect(201);
    await http.get(`/v1/records/${token}`).expect(403);
    const after = await http.get(`/v1/account/consents?t=${accountToken}`).expect(200);
    expect(after.body.find((c: { id: string }) => c.id === grant.body.consentId).status).toBe('revoked');
    expect(after.body.find((c: { id: string }) => c.id === grant.body.consentId).link).toBeNull();
    await http.get(`/v1/records/${relink}`).expect(403);
    await http.post(`/v1/account/consents/cns_nope/revoke?t=${accountToken}`).expect(404);

    // A copy of everything held about him.
    const exp = await http.get(`/v1/account/export?t=${accountToken}`).expect(200);
    expect(exp.body.party).toMatchObject({ name: 'Manoj', type: 'karigar' });
    expect(exp.body.lots.length).toBeGreaterThan(0);
    expect(exp.body.weighings.every((w: { weight: string | null }) => w.weight === null || /^\d+\.\d{3}$/.test(w.weight))).toBe(true);
    expect(exp.body.consents.some((c: { status: string }) => c.status === 'revoked')).toBe(true);
    await http.get('/v1/account/export?t=bad').expect(401);
  });
});

describe('lot closing and sample links (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('judges loss only on closed lots', async () => {
    const open = (await http.get('/v1/lots/lot_demo_1').set(auth).expect(200)).body;
    expect(open).toMatchObject({ status: 'open', loss: null });
    const closed = (await http.get('/v1/lots/lot_demo_3').set(auth).expect(200)).body;
    expect(closed).toMatchObject({ status: 'closed', loss: { loss: '0.362', lossBp: 61, verdict: 'within_terms' } });
    const board = (await http.get('/v1/board').set(auth).expect(200)).body;
    const biswajit = board.karigars.find((k: { party: { name: string } }) => k.party.name === 'Biswajit');
    expect(biswajit.lossVerdict).toBeNull();
  });

  it('closes a lot by itself when the scrap is confirmed', async () => {
    const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_manoj', item: 'Ring', purityPpt: 916 }).expect(201)).body;
    const weigh = async (direction: string, kind: string, reading: string, id: string) => {
      const res = await http.post('/v1/weighings').set(auth)
        .field('data', JSON.stringify({ lotId: lot.id, direction, kind, phoneReading: reading, capturedAt: new Date().toISOString(), clientId: id }))
        .attach('photo', Buffer.from(id.repeat(64)), { filename: 's.jpg', contentType: 'image/jpeg' }).expect(201);
      await http.post('/v1/demo/simulate-reply').send({ weighingId: res.body.id, decision: 'ok' }).expect(201);
    };
    await weigh('issue', 'piece', '5.000', 'close-e2e-1');
    await weigh('return', 'piece', '4.950', 'close-e2e-2');
    expect((await http.get(`/v1/lots/${lot.id}`).set(auth)).body.status).toBe('open');
    await weigh('return', 'scrap', '0.040', 'close-e2e-3');
    const after = (await http.get(`/v1/lots/${lot.id}`).set(auth)).body;
    expect(after).toMatchObject({ status: 'closed', loss: { loss: '0.010' } });
  });

  it('names the workshop for the app shell, and serves sample photos as drawings', async () => {
    const me = (await http.get('/v1/auth/me').set(auth).expect(200)).body;
    expect(me.workshop).toMatchObject({ id: 'ws_demo', name: 'Sample Gold Works', isDemo: true });
    const w = (await http.get('/v1/weighings/wgh_demo_1').set(auth).expect(200)).body;
    const photo = await http.get(new URL(w.photoUrl).pathname).expect(200);
    expect(photo.headers['content-type']).toContain('image/svg+xml');
    expect(photo.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('keeps workshop settings, and the Checker follows the workshop scale', async () => {
    const before = (await http.get('/v1/workshop').set(auth).expect(200)).body;
    expect(before).toMatchObject({ name: 'Sample Gold Works', scale: { decimals: 3 } });
    await http.patch('/v1/workshop').set(auth).send({ gstin: 'bad' }).expect(400);
    const after = (await http.patch('/v1/workshop').set(auth).send({ scale: { decimals: 2, capacityMg: 500_000 } }).expect(200)).body;
    expect(after.scale).toEqual({ decimals: 2, capacityMg: 500_000 });
    const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Nose pin', purityPpt: 916 }).expect(201)).body;
    const res = await http.post('/v1/weighings').set(auth)
      .field('data', JSON.stringify({ lotId: lot.id, direction: 'issue', phoneReading: '1.25', capturedAt: new Date().toISOString(), clientId: 'scale-two-decimals' }))
      .attach('photo', Buffer.from('two-decimal-scale'.repeat(40)), { filename: 's.jpg', contentType: 'image/jpeg' }).expect(201);
    expect(res.body).toMatchObject({ status: 'pending', weight: '1.250' });
    await http.patch('/v1/workshop').set(auth).send({ scale: { decimals: 3, capacityMg: 6_000_000 } }).expect(200);
  });

  it('lists recent weighings, newest first', async () => {
    const list = (await http.get('/v1/weighings?limit=3').set(auth).expect(200)).body;
    expect(list.length).toBeLessThanOrEqual(3);
    expect(list[0]).toHaveProperty('lot.ref');
    expect(list[0]).toHaveProperty('karigar.name');
    const times = list.map((w: { createdAt: string }) => Date.parse(w.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it('hands out signed sample links that work', async () => {
    const links = (await http.get('/v1/demo/links').expect(200)).body;
    expect(links.account).toMatch(/^\/a\?t=/);
    expect(links.record).toMatch(/^\/records\//);
    await http.get(`/v1/account?t=${links.account.split('t=')[1]}`).expect(200);
    await http.get(`/v1/records/${links.record.split('/records/')[1]}`).expect(200);
    if (links.confirm) await http.get(`/v1/confirm/${links.confirm.split('/c/')[1]}`).expect(200);
  });
});
