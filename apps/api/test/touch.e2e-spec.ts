import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { messages } from '../src/db/schema.js';
import { LinksService } from '../src/links/links.js';
import { createApp } from './app.js';

const photo = () => randomBytes(2048);
let seq = 0;

describe('touch, stones and metals (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };

  const weigh = (data: Record<string, unknown>, slip?: Buffer) => {
    seq += 1;
    const req = http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ capturedAt: new Date().toISOString(), clientId: `touch-e2e-${seq}-${Date.now()}`, kind: 'piece', ...data, phoneReading: data.reading }))
      .attach('photo', photo(), { filename: 'scale.jpg', contentType: 'image/jpeg' });
    return slip ? req.attach('slip', slip, { filename: 'slip.jpg', contentType: 'image/jpeg' }) : req;
  };
  const ok = (weighingId: string, decision: 'ok' | 'problem' = 'ok') => http.post('/v1/demo/simulate-reply').send({ weighingId, decision }).expect(201);
  const party = async (name: string, terms: Record<string, unknown> = {}) =>
    (await http.post('/v1/parties').set(auth).send({ name, type: 'karigar', language: 'en', whatsapp: `+9110000000${String(60 + seq).slice(-2)}`, terms, noticeShown: { channel: 'in_person' } }).expect(201)).body as { id: string };
  const lot = async (body: Record<string, unknown>) => (await http.post('/v1/lots').set(auth).send({ item: 'Test piece', purityPpt: 916, ...body }).expect(201)).body as { id: string; agreedWastageBp: number; touch: string };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('flags a return tested below the touch given out, tells the owner, and settles it by fire assay', async () => {
    const k = await party('Touch Karigar', { touchToleranceBp: 40 });
    const l = await lot({ karigarId: k.id, item: 'Plain chain', touch: '91.70' });
    expect(l.touch).toBe('91.70');

    const issue = await weigh({ lotId: l.id, direction: 'issue', reading: '40.000', touch: '91.70' }, photo()).expect(201);
    expect(issue.body).toMatchObject({ status: 'pending', touch: { value: '91.70', bp: 9170, measured: true }, fine: '36.680' });
    expect(issue.body.touch.slipUrl).toBeTruthy();
    await ok(issue.body.id);

    // Within the 0.40 tolerance: no flag.
    const close = await weigh({ lotId: l.id, direction: 'return', reading: '10.000', touch: '91.40' }).expect(201);
    expect(close.body.check.findings).toEqual([]);
    await ok(close.body.id);

    // 0.50 below: flagged, still goes to the karigar, and the owner gets a "needs you" item.
    const low = await weigh({ lotId: l.id, direction: 'return', reading: '29.700', touch: '91.20' }, photo()).expect(201);
    expect(low.body.status).toBe('pending');
    expect(low.body.check.findings).toEqual([expect.objectContaining({ code: 'TOUCH_BELOW_ISSUE', severity: 'warn' })]);
    expect(low.body.touch).toMatchObject({ value: '91.20', measured: true });
    const needs = (await http.get('/v1/agent/actions?status=pending').set(auth).expect(200)).body as { kind: string; title: string; data: { key?: string } }[];
    expect(needs.find((a) => a.data.key === `touch:${low.body.id}`)).toMatchObject({ kind: 'alert', title: expect.stringContaining('91.20') });

    const detail = (await http.get(`/v1/lots/${l.id}`).set(auth).expect(200)).body;
    expect(detail.touchCheck).toEqual({ issued: '91.70', returned: '91.20', tolerance: '0.40', verdict: 'below_tolerance' });
    expect(detail.weighings.find((w: { id: string }) => w.id === low.body.id).touch.value).toBe('91.20');

    // The karigar says Problem: it opens as a touch dispute.
    await ok(low.body.id, 'problem');
    const disputes = (await http.get('/v1/disputes').set(auth).expect(200)).body as { id: string; kind: string; weighing: { id: string } }[];
    const d = disputes.find((x) => x.weighing.id === low.body.id)!;
    expect(d.kind).toBe('touch');

    await http.post(`/v1/disputes/${d.id}/assay`).set(auth).send({ touch: '91.45' }).expect(400);
    await http.post(`/v1/disputes/${d.id}/advance`).set(auth).send({ stage: 'assay', note: 'Melt a sample' }).expect(400);
    await http.post(`/v1/disputes/${d.id}/advance`).set(auth).send({ stage: 'assay', note: 'Melt a sample', assayCentre: 'Sample Assay Centre' }).expect(201);
    await http.post(`/v1/disputes/${d.id}/assay`).set(auth).send({ touch: '91.45', note: 'Fire assay certificate' }).expect(201);
    const closedRes = await http.post(`/v1/disputes/${d.id}/close`).set(auth).send({ outcome: 'Fire assay result accepted by both', agreedTouch: '91.45' }).expect(201);
    // The assay touch is a new entry at the same weight; it counts only after his OK.
    expect(closedRes.body.correction).toMatchObject({ weight: '29.700', touch: '91.45', status: 'pending' });
    await ok(closedRes.body.correction.id);

    const after = (await http.get(`/v1/disputes`).set(auth).expect(200)).body.find((x: { id: string }) => x.id === d.id);
    expect(after).toMatchObject({
      stage: 'closed',
      assay: { centre: 'Sample Assay Centre', touch: '91.45' },
      weighing: { touch: '91.20', status: 'disputed' },
      correction: { touch: '91.45', status: 'locked' },
    });
    const ev = (await http.get(`/v1/lots/${l.id}/events`).set(auth).expect(200)).body;
    expect(ev.events.find((e: { type: string }) => e.type === 'dispute.assayed').payload.data).toMatchObject({ centre: 'Sample Assay Centre', touch: '91.45', testedTouch: '91.20' });
    expect(ev.verify.ok).toBe(true);

    // Fine at each weighing's own touch: 36.680 given; 9.140 + 27.161 back.
    const final = (await http.get(`/v1/lots/${l.id}`).set(auth).expect(200)).body;
    expect(final.fine).toEqual({ issued: '36.680', returned: '36.301', out: '0.379' });
    // The assay settled it: the lot's touch check reads the agreed entry, not the one it replaced.
    expect(final.touchCheck).toMatchObject({ returned: '91.40', verdict: 'within_tolerance' });
  });

  it('lets the owner raise a touch dispute on a flagged weighing still waiting', async () => {
    const k = await party('Owner Dispute Karigar');
    const l = await lot({ karigarId: k.id, touch: '91.70' });
    const issue = await weigh({ lotId: l.id, direction: 'issue', reading: '20.000' }).expect(201);
    expect(issue.body.touch).toMatchObject({ value: '91.70', measured: false });
    await ok(issue.body.id);
    const low = await weigh({ lotId: l.id, direction: 'return', reading: '19.800', touch: '90.00' }).expect(201);
    const d = await http.post('/v1/disputes').set(auth).send({ weighingId: low.body.id, reason: 'Touch far below what was given' }).expect(201);
    expect(d.body).toMatchObject({ kind: 'touch', stage: 'scale_gap' });
    expect((await http.get(`/v1/weighings/${low.body.id}`).set(auth).expect(200)).body.status).toBe('disputed');
    await http.post('/v1/disputes').set(auth).send({ weighingId: issue.body.id, reason: 'Already locked' }).expect(400);
  });

  it('refuses a slip with no touch, and a touch it would have to guess', async () => {
    const l = await lot({ karigarId: 'pty_demo_biswajit' });
    const noTouch = await weigh({ lotId: l.id, direction: 'issue', reading: '1.000' }, photo()).expect(400);
    expect(noTouch.body.error.code).toBe('TOUCH_MISSING');
    const bad = await weigh({ lotId: l.id, direction: 'issue', reading: '1.000', touch: '101.00' }).expect(400);
    expect(bad.body.error.code).toBe('BAD_TOUCH');
  });

  it('keeps issued gold = net pieces + scrap + loss on a stone-set lot, with stones in carats', async () => {
    const k = await party('Stone Karigar', { wastageBp: 50, wastageByTypeBp: { stone_set: 250 } });
    const l = await lot({ karigarId: k.id, item: 'Stone-set bangles', itemType: 'stone_set' });
    expect(l.agreedWastageBp).toBe(250);

    const issue = await weigh({ lotId: l.id, direction: 'issue', reading: '50.000', stoneCount: 24, stoneCarats: '7.50' }).expect(201);
    expect(issue.body.stones).toMatchObject({ count: 24, weight: '1.500', carats: '7.50' });
    expect(issue.body.net).toBe('50.000');
    await ok(issue.body.id);

    // Stones heavier than the piece, or sent both ways: refused.
    expect((await weigh({ lotId: l.id, direction: 'return', reading: '1.000', stoneWeight: '1.000' }).expect(201)).body.check.findings.map((f: { code: string }) => f.code)).toContain('STONES_EXCEED_GROSS');
    await weigh({ lotId: l.id, direction: 'return', reading: '1.000', stoneWeight: '1.000', stoneCarats: '5.00' }).expect(400);

    // 51.000 g gross is more than the 50.000 g issued, but its net gold is not.
    const back = await weigh({ lotId: l.id, direction: 'return', reading: '51.000', stoneCount: 24, stoneCarats: '7.50' }).expect(201);
    expect(back.body).toMatchObject({ status: 'pending', gross: '51.000', net: '49.500', stones: { carats: '7.50' } });
    const db = app.get<Db>(DB);
    const [sent] = await db.select().from(messages).where(and(eq(messages.partyId, k.id), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt)).limit(1);
    expect(sent!.body).toContain('51.000 g gross, stones 24, 7.50 ct, net 49.500 g');
    await ok(back.body.id);
    const scrap = await weigh({ lotId: l.id, direction: 'return', kind: 'scrap', reading: '0.300' }).expect(201);
    await ok(scrap.body.id);

    const closed = (await http.get(`/v1/lots/${l.id}`).set(auth).expect(200)).body;
    expect(closed.status).toBe('closed');
    expect(closed.stones).toEqual({ gross: '51.000', stones: '1.500', net: '49.500' });
    expect(closed.loss).toMatchObject({ issued: '50.000', piece: '49.500', scrap: '0.300', loss: '0.200', lossBp: 40, verdict: 'within_terms' });
    const account = (await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body;
    // 50.000 x 0.916 = 45.800 given; (49.500 + 0.300) x 0.916 = 45.617 back. The lot is closed, so the
    // 0.183 g is lost in making (judged against terms), not gold he still holds.
    expect(account.balance).toMatchObject({ heldFine: '0.000', lostFine: '0.183' });
  });

  it('never adds silver into gold: balances, the board and the karigar account are per metal', async () => {
    const before = (await http.get('/v1/board').set(auth).expect(200)).body;
    const k = await party('Silver Karigar');
    const silver = await lot({ karigarId: k.id, item: 'Silver anklets', metal: 'silver', purityPpt: 925 });
    const gold = await lot({ karigarId: k.id, item: 'Gold ring' });
    await ok((await weigh({ lotId: silver.id, direction: 'issue', reading: '100.000' }).expect(201)).body.id);
    await ok((await weigh({ lotId: gold.id, direction: 'issue', reading: '10.000' }).expect(201)).body.id);

    const p = (await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body;
    expect(p.balance.heldFine).toBe('9.160');
    expect(p.silver.heldFine).toBe('92.500');

    const after = (await http.get('/v1/board').set(auth).expect(200)).body;
    const mg = (t: string) => Math.round(Number(t) * 1000);
    expect(mg(after.totals.heldFine) - mg(before.totals.heldFine)).toBe(9_160);
    expect(mg(after.totals.heldFineSilver) - mg(before.totals.heldFineSilver ?? '0.000')).toBe(92_500);
    const row = after.karigars.find((r: { party: { id: string } }) => r.party.id === k.id);
    expect(row).toMatchObject({ heldFine: '9.160', heldFineSilver: '92.500' });

    const token = app.get(LinksService).sign({ kind: 'account', partyId: k.id, workshopId: 'ws_demo' });
    const acc = (await http.get(`/v1/account?t=${token}`).expect(200)).body;
    expect(acc.balance.heldFine).toBe('9.160');
    expect(acc.silver.heldFine).toBe('92.500');
    const db = app.get<Db>(DB);
    const [receipt] = await db.select().from(messages).where(and(eq(messages.partyId, k.id), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt)).limit(1);
    expect(receipt!.body).toContain('9.160 g of pure gold');
  });

  it('credits returned pieces at the agreed touch when the relationship settles touch-based', async () => {
    const k = await party('Credit Karigar', { creditTouchBp: 9200 });
    const l = await lot({ karigarId: k.id, touch: '91.70' });
    expect((await http.get(`/v1/lots/${l.id}`).set(auth).expect(200)).body.creditTouch).toBe('92.00');
    await ok((await weigh({ lotId: l.id, direction: 'issue', reading: '10.000' }).expect(201)).body.id);
    await ok((await weigh({ lotId: l.id, direction: 'return', reading: '9.900', touch: '91.50' }).expect(201)).body.id);
    // 10.000 x 0.9170 = 9.170 given; 9.900 credited at 92.00 = 9.108, not 9.059 at the tested 91.50.
    expect((await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body.balance.heldFine).toBe('0.062');
  });

  it('seeds the sample workshop with a touch flag, a kundan lot and silver', async () => {
    const l6 = (await http.get('/v1/lots/lot_demo_6').set(auth).expect(200)).body;
    expect(l6.touchCheck.verdict).toBe('below_tolerance');
    const l5 = (await http.get('/v1/lots/lot_demo_5').set(auth).expect(200)).body;
    expect(l5).toMatchObject({ itemType: 'kundan', agreedWastageBp: 300, stones: { gross: '45.400', stones: '6.000', net: '39.400' } });
    const l7 = (await http.get('/v1/lots/lot_demo_7').set(auth).expect(200)).body;
    expect(l7).toMatchObject({ metal: 'silver', touch: '92.50' });
  });
});
