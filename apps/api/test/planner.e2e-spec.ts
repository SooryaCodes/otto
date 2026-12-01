import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { addDays, planBack } from '@otto/domain';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { messages } from '../src/db/schema.js';
import { LinksService } from '../src/links/links.js';
import { todayIst } from '../src/lots/lots.js';
import { createApp } from './app.js';

/** Home trips and real hallmarking times in the Planner, and spoken receipts. */
describe('Planner: away days, hallmarking turnaround, voice receipts (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;
  let links: LinksService;
  let n = 0;
  const today = todayIst();
  const accountToken = (partyId: string) => links.sign({ kind: 'account', partyId, workshopId: 'ws_demo' }, 30);
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

  const weighLocked = async (lotId: string, reading: string) => {
    n += 1;
    const res = await http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ lotId, direction: 'issue', kind: 'piece', phoneReading: reading, capturedAt: new Date().toISOString(), clientId: `planner-e2e-${n}` }))
      .attach('photo', randomBytes(1024), { filename: 's.jpg', contentType: 'image/jpeg' })
      .expect(201);
    await http.post('/v1/demo/simulate-reply').send({ weighingId: res.body.id, decision: 'ok' }).expect(201);
    return res.body.id as string;
  };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    links = app.get(LinksService);
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  }, 60_000);

  afterAll(async () => {
    await app.close();
  });

  describe('away days', () => {
    it('make a lot late and draft a replan for the owner, which changes nothing until approved', async () => {
      const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Away test chain', purityPpt: 916, dueDate: addDays(today, 10) }).expect(201)).body;
      expect(lot.risk).toBe('on_track');
      const t = accountToken('pty_demo_ravi');

      // Only dates: a reason is refused, so none can ever reach the owner.
      await http.post(`/v1/account/away?t=${t}`).send({ from: addDays(today, 2), to: addDays(today, 5), reason: 'family' }).expect(400);
      const set = (await http.post(`/v1/account/away?t=${t}`).send({ from: addDays(today, 2), to: addDays(today, 5) }).expect(201)).body;
      expect(set.away).toMatchObject({ from: addDays(today, 2), to: addDays(today, 5), days: 4, status: 'confirmed', setBy: 'karigar' });
      expect(set.away).not.toHaveProperty('reason');
      // His sample lot L2 (due in two days) is pushed too.
      expect(set.affected).toContainEqual({ lotId: lot.id, ref: lot.ref, item: 'Away test chain', dueDate: addDays(today, 10), projected: addDays(today, 14), lateByDays: 4 });
      expect(new Set(set.affected.map((a: { lotId: string }) => a.lotId))).toEqual(new Set([lot.id, 'lot_demo_2']));
      expect(set.drafted).toBeGreaterThanOrEqual(1);

      const flagged = (await http.get(`/v1/lots/${lot.id}`).set(auth).expect(200)).body;
      expect(flagged.risk).toBe('late');
      expect(flagged.away).toEqual({ from: addDays(today, 2), to: addDays(today, 5), projected: addDays(today, 14), lateByDays: 4 });

      const pending = (await http.get('/v1/agent/actions?status=pending').set(auth).expect(200)).body;
      const replan = pending.find((a: { kind: string; lotId: string }) => a.kind === 'replan' && a.lotId === lot.id);
      expect(replan.data).toMatchObject({ oldDueDate: addDays(today, 10), newDueDate: addDays(today, 14), away: { from: addDays(today, 2), to: addDays(today, 5) }, shortByDays: 0 });
      expect(replan.reason).toContain(`away ${addDays(today, 2)} to ${addDays(today, 5)}`);
      // Nothing changed yet.
      expect((await http.get(`/v1/lots/${lot.id}`).set(auth)).body.dueDate).toBe(addDays(today, 10));

      await http.post(`/v1/agent/actions/${replan.id}/approve`).set(auth).send({}).expect(201);
      const after = (await http.get(`/v1/lots/${lot.id}`).set(auth).expect(200)).body;
      expect(after.dueDate).toBe(addDays(today, 14));
      // The replan absorbed the trip: no flag, and the next run drafts nothing new for it.
      expect(after.away).toBeNull();
      expect(after.risk).toBe('on_track');
      await http.post('/v1/agent/run').set(auth).expect(201);
      const again = (await http.get('/v1/agent/actions?status=pending').set(auth)).body.filter((a: { kind: string; lotId: string }) => a.kind === 'replan' && a.lotId === lot.id);
      expect(again).toHaveLength(0);
    });

    it('lets the owner enter dates that count only once he confirms them', async () => {
      const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_manoj', item: 'Owner away test', purityPpt: 916, dueDate: addDays(today, 6) }).expect(201)).body;
      const proposed = (await http.post('/v1/parties/pty_demo_manoj/away').set(auth).send({ from: addDays(today, 1), to: addDays(today, 3) }).expect(201)).body;
      expect(proposed.away).toMatchObject({ status: 'proposed', setBy: 'owner' });
      expect((await http.get(`/v1/lots/${lot.id}`).set(auth)).body.away).toBeNull();
      const notice = await db.select().from(messages).where(and(eq(messages.partyId, 'pty_demo_manoj'), eq(messages.direction, 'out')));
      expect(notice.some((m) => m.body.includes(addDays(today, 1)) && m.body.includes('/a?t='))).toBe(true);

      // Overlapping dates are refused, so a day is never counted twice.
      await http.post('/v1/parties/pty_demo_manoj/away').set(auth).send({ from: addDays(today, 2), to: addDays(today, 4) }).expect(409);

      const t = accountToken('pty_demo_manoj');
      const mine = (await http.get(`/v1/account/away?t=${t}`).expect(200)).body;
      expect(mine.map((a: { id: string }) => a.id)).toContain(proposed.away.id);
      const confirmed = (await http.post(`/v1/account/away/${proposed.away.id}/confirm?t=${t}`).expect(201)).body;
      expect(confirmed.away.status).toBe('confirmed');
      expect(confirmed.affected.map((a: { lotId: string }) => a.lotId)).toContain(lot.id);
      expect((await http.get(`/v1/lots/${lot.id}`).set(auth)).body).toMatchObject({ risk: 'late', away: { projected: addDays(today, 9), lateByDays: 3 } });

      // The owner cannot take off dates he confirmed; he can.
      const ravi = (await http.get(`/v1/parties/pty_demo_ravi/away`).set(auth).expect(200)).body;
      await http.post(`/v1/parties/pty_demo_ravi/away/${ravi[0].id}/cancel`).set(auth).expect(403);
      await http.post(`/v1/account/away/${proposed.away.id}/cancel?t=${t}`).expect(201);
      expect((await http.get(`/v1/lots/${lot.id}`).set(auth)).body.away).toBeNull();

      const chain = (await http.get('/v1/events/verify').set(auth).expect(200)).body;
      expect(chain.ok).toBe(true);
    });

    it('shows the sample trip pushing the bridal necklace late, and a replan that still fits thanks to the measured turnaround', async () => {
      const l1 = (await http.get('/v1/lots/lot_demo_1').set(auth).expect(200)).body;
      expect(l1.away).toMatchObject({ from: addDays(today, 6), to: addDays(today, 9), projected: addDays(today, 26), lateByDays: 4 });
      expect(l1.plan.hallmark).toMatchObject({ centre: 'Sample Hallmarking Centre', days: 2, source: 'measured', trips: 4 });
      await http.post('/v1/agent/run').set(auth).expect(201);
      const replan = (await http.get('/v1/agent/actions?status=pending').set(auth)).body.find((a: { kind: string; lotId: string }) => a.kind === 'replan' && a.lotId === 'lot_demo_1');
      expect(replan.data).toMatchObject({ newDueDate: addDays(today, 26), shortByDays: 0 });
    });
  });

  describe('hallmarking turnaround', () => {
    it('replaces the fixed allowance with the measured one once a centre has three trips back', async () => {
      const occasion = addDays(today, 60);
      const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Turnaround test set', purityPpt: 916, occasionDate: occasion }).expect(201)).body;
      // A new lot plans with the usual centre's measured 2 days (not the fixed 3).
      expect(lot.dueDate).toBe(planBack(occasion, { fittingDaysBefore: 11, hallmarkDays: 2, bufferDays: 4 }).dueFromKarigar);

      const fiveDays = 5 * 24;
      await http.post('/v1/hallmarking/trips').set(auth).send({ centre: 'New Test Centre', lotId: lot.id, sentAt: hoursAgo(30 * 24), receivedAt: hoursAgo(30 * 24 - fiveDays) }).expect(201);
      let plan = (await http.get(`/v1/lots/${lot.id}`).set(auth).expect(200)).body.plan;
      expect(plan.hallmark).toEqual({ centre: 'New Test Centre', days: 3, source: 'default', trips: 1, medianMinutes: fiveDays * 60 });
      expect(plan.hallmarkFrom).toBe(addDays(plan.fitting, -3));

      await http.post('/v1/hallmarking/trips').set(auth).send({ centre: 'new test  centre', pieces: 4, sentAt: hoursAgo(20 * 24), receivedAt: hoursAgo(20 * 24 - fiveDays) }).expect(201);
      plan = (await http.get(`/v1/lots/${lot.id}`).set(auth)).body.plan;
      expect(plan.hallmark).toMatchObject({ days: 3, source: 'default', trips: 2 });

      // The third trip: sent now with the receipt photo, marked back later with the return receipt.
      const sent = (
        await http
          .post('/v1/hallmarking/trips')
          .set(auth)
          .field('data', JSON.stringify({ centre: 'New Test Centre', pieces: 3, sentAt: hoursAgo(fiveDays) }))
          .attach('photo', randomBytes(2048), { filename: 'r.jpg', contentType: 'image/jpeg' })
          .expect(201)
      ).body;
      expect(sent).toMatchObject({ centre: 'New Test Centre', pieces: 3, receivedAt: null, turnaroundMinutes: null });
      expect(sent.receiptPhotoSha256).toMatch(/^[0-9a-f]{64}$/);
      plan = (await http.get(`/v1/lots/${lot.id}`).set(auth)).body.plan;
      expect(plan.hallmark).toMatchObject({ source: 'default', trips: 2 });

      const back = (
        await http
          .post(`/v1/hallmarking/trips/${sent.id}/received`)
          .set(auth)
          .field('data', JSON.stringify({}))
          .attach('photo', randomBytes(2048), { filename: 'r2.jpg', contentType: 'image/jpeg' })
          .expect(201)
      ).body;
      expect(back.turnaroundMinutes).toBeGreaterThanOrEqual(fiveDays * 60 - 1);
      expect(back.receiptPhotoUrl).toBeTruthy();
      await http.post(`/v1/hallmarking/trips/${sent.id}/received`).set(auth).send({}).expect(400);

      plan = (await http.get(`/v1/lots/${lot.id}`).set(auth)).body.plan;
      expect(plan.hallmark).toEqual({ centre: 'New Test Centre', days: 5, source: 'measured', trips: 3, medianMinutes: fiveDays * 60 });
      expect(plan.hallmarkFrom).toBe(addDays(plan.fitting, -5));

      const centres = (await http.get('/v1/hallmarking/centres').set(auth).expect(200)).body;
      expect(centres.fallbackDays).toBe(3);
      const byName = Object.fromEntries(centres.centres.map((c: { centre: string }) => [c.centre, c]));
      expect(byName['New Test Centre']).toMatchObject({ trips: 3, days: 5, measured: true, atCentre: 0 });
      expect(byName['Town Assay Centre']).toMatchObject({ trips: 2, measured: false, atCentre: 1 });
      expect(byName['Sample Hallmarking Centre']).toMatchObject({ trips: 4, days: 2, measured: true, usedByPlanner: true });

      const forLot = (await http.get(`/v1/hallmarking/trips?lotId=${lot.id}`).set(auth).expect(200)).body;
      expect(forLot).toHaveLength(1);
      expect(forLot[0].lot).toMatchObject({ id: lot.id, ref: lot.ref });
    });

    it('refuses a trip with nothing in it, one that comes back before it went, or one in the future', async () => {
      await http.post('/v1/hallmarking/trips').set(auth).send({ centre: 'Sample Hallmarking Centre' }).expect(400);
      await http.post('/v1/hallmarking/trips').set(auth).send({ centre: 'Sample Hallmarking Centre', pieces: 2, sentAt: hoursAgo(2), receivedAt: hoursAgo(3) }).expect(400);
      await http.post('/v1/hallmarking/trips').set(auth).send({ centre: 'Sample Hallmarking Centre', pieces: 2, sentAt: new Date(Date.now() + 86_400_000).toISOString() }).expect(400);
    });
  });

  describe('voice receipts', () => {
    const voiceNotes = async (partyId: string) =>
      db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'), eq(messages.kind, 'voice')));

    it('go out only to someone whose setting asks for them, in his language', async () => {
      const raviLot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Voice receipt ring', purityPpt: 916 }).expect(201)).body;
      const manojLot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_manoj', item: 'Text receipt ring', purityPpt: 916 }).expect(201)).body;

      const patched = (await http.patch('/v1/parties/pty_demo_ravi').set(auth).send({ voiceReceipts: true }).expect(200)).body;
      expect(patched.voiceReceipts).toBe(true);
      expect(patched.language).toBe('ml');

      await weighLocked(raviLot.id, '12.340');
      await weighLocked(manojLot.id, '8.000');
      const ravi = await voiceNotes('pty_demo_ravi');
      expect(ravi).toHaveLength(1);
      expect(ravi[0]!.body).toContain('12.34 ഗ്രാം');
      expect(ravi[0]!.channel).toBe('simulated');
      expect(await voiceNotes('pty_demo_manoj')).toHaveLength(0);

      // He can ask for them himself from his own page.
      const t = accountToken('pty_demo_manoj');
      expect((await http.patch(`/v1/account/settings?t=${t}`).send({ voiceReceipts: true }).expect(200)).body).toEqual({ voiceReceipts: true });
      // A voice note is free-form, so it goes only inside his 24-hour window: he writes first.
      await http.post('/v1/webhooks/whatsapp').send({ entry: [{ changes: [{ value: { messages: [{ from: '911000000003', id: 'wamid.planner.hello', type: 'text', text: { body: 'hello' } }] } }] }] }).expect(200);
      await weighLocked(manojLot.id, '1.500');
      const manoj = await voiceNotes('pty_demo_manoj');
      expect(manoj).toHaveLength(1);
      expect(manoj[0]!.body).toContain('1.5 ഗ്രാം');
    });
  });
});
