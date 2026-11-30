import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { LinksService } from '../src/links/links.js';
import { createApp } from './app.js';

describe('Otto AI (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let lotId: string;
  let n = 0;

  const weighLocked = async (direction: 'issue' | 'return', kind: 'piece' | 'scrap', reading: string) => {
    n += 1;
    const res = await http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ lotId, direction, kind, phoneReading: reading, capturedAt: new Date().toISOString(), clientId: `agent-e2e-${n}` }))
      .attach('photo', randomBytes(1024), { filename: 's.jpg', contentType: 'image/jpeg' })
      .expect(201);
    expect(res.body.status).toBe('pending');
    await http.post('/v1/demo/simulate-reply').send({ weighingId: res.body.id, decision: 'ok' }).expect(201);
  };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    await http.post('/v1/demo/reset').expect(201);
    const session = await http.post('/v1/demo/session').expect(201);
    auth = { Authorization: `Bearer ${session.body.accessToken}` };
    const lot = await http.post('/v1/lots').set(auth).send({ orderId: 'ord_demo_bridal', karigarId: 'pty_demo_ravi', item: 'Earrings', purityPpt: 916 }).expect(201);
    lotId = lot.body.id;
    await weighLocked('issue', 'piece', '10.000');
    await weighLocked('return', 'piece', '9.900');
    await weighLocked('return', 'scrap', '0.080');
  }, 60_000);

  afterAll(async () => {
    await app.close();
  });

  it('keeps the tools behind the API key', async () => {
    await http.get('/v1/tools/open-lots?workshopId=ws_demo').expect(401);
    const res = await http.get('/v1/tools/open-lots?workshopId=ws_demo').set('x-api-key', 'test-tools-key').expect(200);
    expect(res.body.lots.length).toBeGreaterThan(0);
    const spec = await http.get('/v1/tools/openapi.json').expect(200);
    expect(Object.keys(spec.body.paths)).toContain('/tools/drafts/replan');
  });

  it('drafts a bill and a re-plan, and sends nothing on its own', async () => {
    const run = await http.post('/v1/agent/run').set(auth).expect(201);
    expect(run.body.driver).toBe('simulated');
    const pending = await http.get('/v1/agent/actions?status=pending').set(auth).expect(200);
    const kinds = pending.body.map((a: { kind: string }) => a.kind);
    expect(kinds).toContain('labour_bill');
    expect(kinds).toContain('replan');
    const bill = pending.body.find((a: { kind: string; lotId: string }) => a.kind === 'labour_bill' && a.lotId === lotId);
    expect(bill.body).toContain('Net 9.900 g');
    expect(bill.body).toContain('₹3,638.26');
    expect(bill.body).toContain('₹3,603.61');
  });

  it('does not draft the same thing twice', async () => {
    const before = (await http.get('/v1/agent/actions?status=pending').set(auth).expect(200)).body.length;
    await http.post('/v1/agent/run').set(auth).expect(201);
    const after = (await http.get('/v1/agent/actions?status=pending').set(auth).expect(200)).body.length;
    expect(after).toBe(before);
  });

  it('creates the challan and labour bill PDFs only when the owner approves', async () => {
    const pending = (await http.get('/v1/agent/actions?status=pending').set(auth)).body;
    const bill = pending.find((a: { kind: string; lotId: string }) => a.kind === 'labour_bill' && a.lotId === lotId);
    expect((await http.get('/v1/documents').set(auth)).body.filter((d: { lotId: string }) => d.lotId === lotId)).toHaveLength(0);
    const approved = await http.post(`/v1/agent/actions/${bill.id}/approve`).set(auth).send({}).expect(201);
    expect(approved.body.status).toBe('approved');
    const docs = (await http.get('/v1/documents').set(auth)).body.filter((d: { lotId: string }) => d.lotId === lotId);
    expect(docs.map((d: { kind: string }) => d.kind).sort()).toEqual(['challan', 'labour_bill']);
    const pdf = await http.get(`/v1/documents/${docs[0].id}/pdf`).set(auth).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
  }, 60_000);

  it('changes a due date only after approval', async () => {
    const pending = (await http.get('/v1/agent/actions?status=pending').set(auth)).body;
    const replan = pending.find((a: { kind: string }) => a.kind === 'replan');
    const lotBefore = (await http.get(`/v1/lots/${replan.lotId}`).set(auth)).body;
    expect(lotBefore.dueDate).toBe(replan.data.oldDueDate);
    await http.post(`/v1/agent/actions/${replan.id}/approve`).set(auth).send({ editedText: 'Please finish by the new date. Thank you.' }).expect(201);
    const lotAfter = (await http.get(`/v1/lots/${replan.lotId}`).set(auth)).body;
    expect(lotAfter.dueDate).toBe(replan.data.newDueDate);
  });

  it('matches a pasted bank SMS to the bill after TDS', async () => {
    const res = await http.post('/v1/payments/parse').set(auth).send({ smsText: 'Rs.3,603.61 credited to a/c XX1234 by NEFT from RUBY JEWELLERS' }).expect(201);
    expect(res.body.amount).toBe('₹3,603.61');
    expect(res.body.matched?.number).toMatch(/LB/);
    expect(res.body.simulated).toBe(true);
  });

  it('sends a settlement to the karigar only after the owner approves, and lets him approve it once', async () => {
    const pending = (await http.get('/v1/agent/actions?status=pending').set(auth)).body;
    const draft = pending.find((a: { kind: string; partyId: string }) => a.kind === 'settlement' && a.partyId === 'pty_demo_ravi');
    expect(draft.title).toContain('Ravi');
    expect(draft.body).toContain('9.900 g');
    const accountToken = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_ravi', workshopId: 'ws_demo' });
    expect((await http.get(`/v1/account?t=${accountToken}`)).body.settlements).toHaveLength(0);
    await http.post(`/v1/agent/actions/${draft.id}/approve`).set(auth).send({}).expect(201);
    const account = (await http.get(`/v1/account?t=${accountToken}`)).body;
    expect(account.settlements).toHaveLength(1);
    const s = account.settlements[0];
    expect(s).toMatchObject({ status: 'sent', labour: '₹3,465.00' });
    const ok = await http.post(`/v1/account/settlements/${s.id}?t=${accountToken}`).send({ decision: 'approve' }).expect(201);
    expect(ok.body.status).toBe('approved');
    await http.post(`/v1/account/settlements/${s.id}?t=${accountToken}`).send({ decision: 'question' }).expect(400);
  });

  it('keeps the chain verifiable after all of it', async () => {
    const v = await http.get('/v1/events/verify').set(auth).expect(200);
    expect(v.body.ok).toBe(true);
  });
});
