import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { LinksService } from '../src/links/links.js';
import { createApp } from './app.js';

/**
 * What the dispute screens need from the API: the list with its filters, one dispute with what each
 * side said and every step, what the workshop may do now, the dispute in Needs you, and the karigar's
 * own view of a disputed weight and the agreed one waiting for him. Placeholder numbers only.
 */
describe('disputes for the screens (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let links: LinksService;
  let seq = 0;

  const weigh = (lotId: string, reading: string, direction: 'issue' | 'return' = 'issue', more: Record<string, unknown> = {}) => {
    seq += 1;
    return http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ capturedAt: new Date().toISOString(), clientId: `dsp-${seq}-${Date.now()}`, lotId, direction, kind: direction === 'issue' ? 'metal' : 'piece', phoneReading: reading, ...more }))
      .attach('photo', randomBytes(2048), { filename: 'scale.jpg', contentType: 'image/jpeg' })
      .expect(201);
  };
  const karigar = async (name: string) => {
    seq += 1;
    const whatsapp = `+9110000008${String(seq).padStart(2, '0')}`;
    return (await http.post('/v1/parties').set(auth).send({ name, type: 'karigar', language: 'ml', whatsapp, benchPin: '4321', noticeShown: { channel: 'in_person' }, terms: { wastageBp: 100, labourPaisePerGram: 30_000, scaleGapMg: 200 } }).expect(201)).body as { id: string };
  };
  const lot = async (karigarId: string) => (await http.post('/v1/lots').set(auth).send({ karigarId, item: 'Dispute studs', purityPpt: 916 }).expect(201)).body as { id: string; ref: string };
  const confirmToken = (partyId: string, weighingId: string) => links.sign({ kind: 'confirm', partyId, weighingId, workshopId: 'ws_demo' });
  const accountToken = (partyId: string) => links.sign({ kind: 'account', partyId, workshopId: 'ws_demo' });

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    links = app.get(LinksService);
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists disputes open or closed, for one lot or one person, and refuses an unknown filter', async () => {
    const k = await karigar('Dispute List');
    const l = await lot(k.id);
    const a = (await weigh(l.id, '10.000')).body;
    const b = (await weigh(l.id, '6.000')).body;
    await http.post(`/v1/confirm/${confirmToken(k.id, a.id)}`).send({ decision: 'problem', note: 'My scale shows 9.700' }).expect(201);
    await http.post(`/v1/confirm/${confirmToken(k.id, b.id)}`).send({ decision: 'problem' }).expect(201);
    const mine = (await http.get(`/v1/disputes?partyId=${k.id}`).set(auth).expect(200)).body as { id: string; weighing: { id: string }; openedBy: string }[];
    expect(new Set(mine.map((d) => d.weighing.id))).toEqual(new Set([a.id, b.id]));
    expect(mine.every((d) => d.openedBy === 'karigar')).toBe(true);
    const second = mine.find((d) => d.weighing.id === b.id)!;
    await http.post(`/v1/disputes/${second.id}/close`).set(auth).send({ outcome: 'He weighed again and agreed', agreedWeight: '6.000' }).expect(201);

    const open = (await http.get(`/v1/disputes?status=open&lotId=${l.id}`).set(auth).expect(200)).body as { weighing: { id: string } }[];
    expect(open.map((d) => d.weighing.id)).toEqual([a.id]);
    const closed = (await http.get(`/v1/disputes?status=closed&lotId=${l.id}`).set(auth).expect(200)).body as { weighing: { id: string }; correction: { status: string } }[];
    expect(closed.map((d) => d.weighing.id)).toEqual([b.id]);
    expect(closed[0]!.correction.status).toBe('pending');
    // The sample workshop's own dispute is not on this lot.
    expect((await http.get('/v1/disputes?status=open').set(auth).expect(200)).body.some((d: { id: string }) => d.id === 'dsp_demo_1')).toBe(true);
    expect((await http.get('/v1/disputes?status=waiting').set(auth).expect(400)).body.error.code).toBeDefined();
  });

  it('shows one dispute: the reading, what each side said, every step, and what may be done now', async () => {
    const k = await karigar('Dispute Detail');
    const l = await lot(k.id);
    const w = (await weigh(l.id, '12.500')).body;
    await http.post(`/v1/confirm/${confirmToken(k.id, w.id)}`).send({ decision: 'problem', note: 'My scale shows 12.100' }).expect(201);
    const [d] = (await http.get(`/v1/disputes?lotId=${l.id}`).set(auth).expect(200)).body as { id: string }[];

    const first = (await http.get(`/v1/disputes/${d!.id}`).set(auth).expect(200)).body;
    expect(first).toMatchObject({
      kind: 'weight',
      stage: 'scale_gap',
      openedBy: 'karigar',
      usualGap: '0.200',
      ladder: ['scale_gap', 'third_scale', 'neutral_person'],
      weighing: { id: w.id, weight: '12.500', status: 'disputed', phoneReading: '12.500' },
      party: { id: k.id, name: 'Dispute Detail' },
      lot: { id: l.id },
      correction: null,
      actions: { primary: 'advance', next: 'third_scale', close: true, recordAssay: false },
    });
    expect(first.weighing.photoUrl).toBeTruthy();
    // The workshop signed as it weighed; he said Problem with his note, after.
    expect(first.weighing.said.map((s: { side: string; decision: string; note: string | null }) => [s.side, s.decision, s.note])).toEqual([
      ['giver', 'ok', null],
      ['receiver', 'problem', 'My scale shows 12.100'],
    ]);
    expect(first.steps).toEqual([expect.objectContaining({ kind: 'opened', stage: 'scale_gap', note: 'My scale shows 12.100', by: 'Dispute Detail' })]);

    await http.post(`/v1/disputes/${d!.id}/advance`).set(auth).send({ stage: 'third_scale', note: 'Gap 0.400 g, more than the usual 0.200 g' }).expect(201);
    const atThird = (await http.get(`/v1/disputes/${d!.id}`).set(auth).expect(200)).body;
    expect(atThird.actions).toMatchObject({ primary: 'close', advance: ['assay', 'neutral_person'] });
    expect(atThird.steps.at(-1)).toMatchObject({ kind: 'moved', stage: 'third_scale', note: 'Gap 0.400 g, more than the usual 0.200 g', by: 'Owner' });

    await http.post(`/v1/disputes/${d!.id}/close`).set(auth).send({ outcome: 'Third scale read 12.300', agreedWeight: '12.300' }).expect(201);
    const closed = (await http.get(`/v1/disputes/${d!.id}`).set(auth).expect(200)).body;
    expect(closed).toMatchObject({ stage: 'closed', outcome: 'Third scale read 12.300', actions: { primary: null, close: false, advance: [] } });
    // The reading is never changed; the agreed weight waits for his OK, signed so far by the workshop alone.
    expect(closed.weighing).toMatchObject({ weight: '12.500', status: 'disputed' });
    expect(closed.correction).toMatchObject({ weight: '12.300', status: 'pending', lockedAt: null });
    expect(closed.correction.said.map((s: { side: string }) => s.side)).toEqual(['giver']);
    expect(closed.steps.at(-1)).toMatchObject({ kind: 'closed', weight: '12.300', note: 'Third scale read 12.300' });

    await http.post(`/v1/confirm/${confirmToken(k.id, closed.correction.id)}`).send({ decision: 'ok' }).expect(201);
    const locked = (await http.get(`/v1/disputes/${d!.id}`).set(auth).expect(200)).body;
    expect(locked.correction).toMatchObject({ status: 'locked' });
    expect(locked.correction.said.map((s: { side: string; decision: string }) => [s.side, s.decision])).toEqual([
      ['giver', 'ok'],
      ['receiver', 'ok'],
    ]);
    expect((await http.get('/v1/disputes/dsp_nope').set(auth).expect(404)).body.error.code).toBe('NOT_FOUND');
  });

  it('takes a touch dispute to an assay: the result first, then the close at that touch', async () => {
    const k = await karigar('Dispute Touch');
    const l = await lot(k.id);
    const issue = (await weigh(l.id, '20.000', 'issue', { touch: '91.70' })).body;
    await http.post(`/v1/confirm/${confirmToken(k.id, issue.id)}`).send({ decision: 'ok' }).expect(201);
    const back = (await weigh(l.id, '19.800', 'return', { touch: '91.00' })).body;
    // The workshop raises it on the return still waiting: the touch is short.
    const d = (await http.post('/v1/disputes').set(auth).send({ weighingId: back.id, reason: 'Touch 91.00 against 91.70 given' }).expect(201)).body;
    const opened = (await http.get(`/v1/disputes/${d.id}`).set(auth).expect(200)).body;
    expect(opened).toMatchObject({ kind: 'touch', openedBy: 'workshop', ladder: ['scale_gap', 'assay', 'neutral_person'], actions: { next: 'assay', primary: 'advance' } });
    expect(opened.weighing.said.at(-1)).toMatchObject({ side: 'giver', decision: 'problem', note: 'Touch 91.00 against 91.70 given', name: 'Owner' });

    await http.post(`/v1/disputes/${d.id}/advance`).set(auth).send({ stage: 'assay', note: 'Both named the centre', assayCentre: 'Sample Assay Centre' }).expect(201);
    expect((await http.get(`/v1/disputes/${d.id}`).set(auth).expect(200)).body.actions).toMatchObject({ primary: 'assay', recordAssay: true });
    await http.post(`/v1/disputes/${d.id}/assay`).set(auth).send({ touch: '91.45', note: 'Certificate 0001' }).expect(201);
    const assayed = (await http.get(`/v1/disputes/${d.id}`).set(auth).expect(200)).body;
    expect(assayed).toMatchObject({ assay: { centre: 'Sample Assay Centre', touch: '91.45' }, actions: { primary: 'close', recordAssay: true } });
    expect(assayed.steps.map((s: { kind: string }) => s.kind)).toEqual(['opened', 'moved', 'assayed']);
    expect(assayed.steps[1]).toMatchObject({ centre: 'Sample Assay Centre' });
  });

  it('puts each open dispute in Needs you, linked to it, until it closes', async () => {
    const k = await karigar('Dispute Board');
    const l = await lot(k.id);
    const w = (await weigh(l.id, '4.000')).body;
    await http.post(`/v1/confirm/${confirmToken(k.id, w.id)}`).send({ decision: 'problem' }).expect(201);
    const [d] = (await http.get(`/v1/disputes?partyId=${k.id}`).set(auth).expect(200)).body as { id: string }[];
    const alerts = (await http.get('/v1/board').set(auth).expect(200)).body.alerts as { kind: string; disputeId?: string; lotId: string; partyId?: string; text: string }[];
    expect(alerts.find((a) => a.disputeId === d!.id)).toMatchObject({ kind: 'dispute', lotId: l.id, partyId: k.id, text: expect.stringContaining('4.000 g') });
    await http.post(`/v1/disputes/${d!.id}/close`).set(auth).send({ outcome: 'Weighed again together' }).expect(201);
    expect(((await http.get('/v1/board').set(auth).expect(200)).body.alerts as { disputeId?: string }[]).some((a) => a.disputeId === d!.id)).toBe(false);
  });

  it('shows the karigar his weight in dispute, its step, and the agreed weight with its own link', async () => {
    const k = await karigar('Dispute Mine');
    const l = await lot(k.id);
    const w = (await weigh(l.id, '7.000')).body;
    const token = confirmToken(k.id, w.id);
    await http.post(`/v1/confirm/${token}`).send({ decision: 'problem', note: 'Mine says 6.800' }).expect(201);
    const [d] = (await http.get(`/v1/disputes?partyId=${k.id}`).set(auth).expect(200)).body as { id: string }[];
    await http.post(`/v1/disputes/${d!.id}/advance`).set(auth).send({ stage: 'third_scale', note: 'Both weigh it again' }).expect(201);

    const atThird = (await http.get(`/v1/confirm/${token}`).expect(200)).body;
    expect(atThird.weighing.status).toBe('disputed');
    expect(atThird.dispute).toMatchObject({ id: d!.id, stage: 'third_scale', correction: null });
    expect(atThird.correctionOf).toBeNull();
    let account = (await http.get(`/v1/account?t=${accountToken(k.id)}`).expect(200)).body;
    expect(account.entries.find((e: { id: string }) => e.id === w.id).dispute).toMatchObject({ stage: 'third_scale' });

    const closed = (await http.post(`/v1/disputes/${d!.id}/close`).set(auth).send({ outcome: 'Third scale read 6.900', agreedWeight: '6.900' }).expect(201)).body;
    const after = (await http.get(`/v1/confirm/${token}`).expect(200)).body;
    expect(after.dispute).toMatchObject({ stage: 'closed', correction: { id: closed.correction.id, weight: '6.900', status: 'pending' } });
    expect(after.dispute.correction.confirmUrl).toMatch(/\/c\//);

    // The agreed weight's own link says what it stands in for.
    const agreedToken = after.dispute.correction.confirmUrl.split('/c/')[1];
    const agreed = (await http.get(`/v1/confirm/${agreedToken}`).expect(200)).body;
    expect(agreed).toMatchObject({ weighing: { id: closed.correction.id, weight: '6.900', status: 'pending' }, correctionOf: { disputeId: d!.id, weighingId: w.id, weight: '7.000' }, dispute: null });

    account = (await http.get(`/v1/account?t=${accountToken(k.id)}`).expect(200)).body;
    const entry = account.entries.find((e: { id: string }) => e.id === closed.correction.id);
    expect(entry).toMatchObject({ status: 'pending', correctionOf: { weighingId: w.id, weight: '7.000' } });
    expect(entry.confirmUrl).toBeTruthy();

    // His OK locks only the agreed one; the reading stays in dispute, never counted.
    await http.post(`/v1/confirm/${agreedToken}`).send({ decision: 'ok' }).expect(201);
    const done = (await http.get(`/v1/confirm/${token}`).expect(200)).body;
    expect(done.dispute.correction).toMatchObject({ status: 'locked', confirmUrl: null });
    expect((await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body.balance.heldFine).toBe('6.320');
  });
});
