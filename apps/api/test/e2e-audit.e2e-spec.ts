import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { confirmations, messages, parties, weighings } from '../src/db/schema.js';
import { LinksService } from '../src/links/links.js';
import { createApp } from './app.js';

/**
 * Findings from walking the product on the real API (docs/engineering/E2E-AUDIT.md). Each test
 * failed before its fix. Placeholder numbers only.
 */
describe('end-to-end audit (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;
  let seq = 0;

  const weigh = (lotId: string, direction: 'issue' | 'return', reading: string, kind: 'piece' | 'scrap' | 'metal' = 'piece') => {
    seq += 1;
    return http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ capturedAt: new Date().toISOString(), clientId: `audit-${seq}-${Date.now()}`, lotId, direction, kind, phoneReading: reading }))
      .attach('photo', randomBytes(2048), { filename: 'scale.jpg', contentType: 'image/jpeg' })
      .expect(201);
  };
  const reply = (weighingId: string, decision: 'ok' | 'problem' = 'ok') => http.post('/v1/demo/simulate-reply').send({ weighingId, decision }).expect(201);
  const karigar = async (name: string, more: Record<string, unknown> = {}) => {
    seq += 1;
    const whatsapp = `+9110000007${String(seq).padStart(2, '0')}`;
    const p = (await http.post('/v1/parties').set(auth).send({ name, type: 'karigar', language: 'en', whatsapp, benchPin: '4321', noticeShown: { channel: 'in_person' }, terms: { wastageBp: 100, labourPaisePerGram: 30_000 }, ...more }).expect(201)).body as { id: string };
    return { ...p, whatsapp };
  };
  const lot = async (karigarId: string, item = 'Audit chain') => (await http.post('/v1/lots').set(auth).send({ karigarId, item, purityPpt: 916 }).expect(201)).body as { id: string };
  const outTo = async (partyId: string) => db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt));

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('a dispute never locks a weight by the owner alone', () => {
    it('keeps an owner-opened dispute from locking any weight he writes', async () => {
      const k = await karigar('Audit Owner Dispute');
      const l = await lot(k.id);
      const w = (await weigh(l.id, 'issue', '10.000', 'metal')).body;
      const d = (await http.post('/v1/disputes').set(auth).send({ weighingId: w.id, reason: 'Owner says the scale is off' }).expect(201)).body;
      const closed = (await http.post(`/v1/disputes/${d.id}/close`).set(auth).send({ outcome: 'I decided', agreedWeight: '25.000' }).expect(201)).body;

      // Nothing he holds changed: the original is still disputed at its reading, the agreed one waits for him.
      expect((await http.get(`/v1/weighings/${w.id}`).set(auth).expect(200)).body).toMatchObject({ status: 'disputed', weight: '10.000' });
      expect(closed.correction).toMatchObject({ weight: '25.000', status: 'pending' });
      expect((await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body.balance.heldFine).toBe('0.000');
      // He is asked, like for any weighing.
      expect((await outTo(k.id)).find((m) => m.weighingId === closed.correction.id)).toMatchObject({ purpose: 'confirm_weighing' });

      // He says Problem: it is disputed again, never locked.
      await reply(closed.correction.id, 'problem');
      expect((await http.get(`/v1/weighings/${closed.correction.id}`).set(auth).expect(200)).body.status).toBe('disputed');
      expect((await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body.balance.heldFine).toBe('0.000');
    });

    it('says on the lender record whether every locked entry carries his OK, and checks it', async () => {
      const k = await karigar('Audit Record');
      const l = await lot(k.id);
      const w = (await weigh(l.id, 'issue', '5.000', 'metal')).body;
      await reply(w.id);
      const share = async () => {
        const token = app.get(LinksService).sign({ kind: 'account', partyId: k.id, workshopId: 'ws_demo' });
        const grant = await http.post(`/v1/account/consents?t=${token}`).send({ viewer: 'Sample Co-operative Bank', until: '2099-01-01' }).expect(201);
        return (await http.get(`/v1/records/${grant.body.link.split('/records/')[1]}`).expect(200)).body;
      };
      expect((await share()).everyEntrySignedByBothSides).toBe(true);
      // A row locked with no OK of his (as the old dispute close made) must not pass as signed.
      const [orig] = await db.select().from(weighings).where(eq(weighings.id, w.id));
      await db.insert(weighings).values({ ...orig!, id: `wgh_audit_${seq}`, clientId: `audit-unsigned-${seq}`, status: 'locked', lockedAt: new Date() });
      expect((await share()).everyEntrySignedByBothSides).toBe(false);
    });
  });

  describe('locked means locked in the database too', () => {
    it('refuses to change or delete a locked weighing, a locked money entry or a signature', async () => {
      const k = await karigar('Audit Guard');
      const l = await lot(k.id);
      const w = (await weigh(l.id, 'issue', '7.000', 'metal')).body;
      await reply(w.id);
      await expect(db.update(weighings).set({ weightMg: 6_000 }).where(eq(weighings.id, w.id))).rejects.toThrow();
      await expect(db.update(weighings).set({ status: 'pending' }).where(eq(weighings.id, w.id))).rejects.toThrow();
      await expect(db.update(weighings).set({ touchBp: 9999 }).where(eq(weighings.id, w.id))).rejects.toThrow();
      await expect(db.update(confirmations).set({ decision: 'problem' }).where(eq(confirmations.weighingId, w.id))).rejects.toThrow();

      // The sample workshop may be rebuilt on reset; a real workshop's locked weighing is never deleted.
      const ws = `ws_audit_${Date.now()}`;
      await db.execute(sql`insert into workshops (id, name) values (${ws}, 'Audit Works')`);
      await db.execute(sql`insert into parties (id, workshop_id, name, type) values (${`pty_${ws}`}, ${ws}, 'Audit Real', 'karigar')`);
      await db.execute(sql`insert into lots (id, workshop_id, karigar_id, ref, item, purity_ppt) values (${`lot_${ws}`}, ${ws}, ${`pty_${ws}`}, 'L1', 'Real chain', 916)`);
      await db.execute(
        sql`insert into weighings (id, workshop_id, lot_id, client_id, direction, kind, weight_mg, photo_key, photo_hash, captured_at, status, locked_at) values (${`wgh_${ws}`}, ${ws}, ${`lot_${ws}`}, 'audit-real', 'issue', 'metal', 1000, 'k', 'h', now(), 'locked', now())`,
      );
      await expect(db.execute(sql`delete from weighings where id = ${`wgh_${ws}`}`)).rejects.toThrow();
      expect((await http.get(`/v1/weighings/${w.id}`).set(auth).expect(200)).body).toMatchObject({ status: 'locked', weight: '7.000' });

      const m = (await http.post('/v1/money').set(auth).send({ partyId: k.id, kind: 'advance', amountPaise: 100_000 }).expect(201)).body;
      await http.post('/v1/demo/simulate-reply').send({ moneyId: m.id, decision: 'ok' }).expect(201);
      await expect(db.execute(sql`update money_entries set amount_paise = 1 where id = ${m.id}`)).rejects.toThrow();
      // A pending weighing still moves on as before.
      const p = (await weigh(l.id, 'issue', '1.000', 'metal')).body;
      await reply(p.id);
      expect((await http.get(`/v1/weighings/${p.id}`).set(auth).expect(200)).body.status).toBe('locked');
    });
  });

  describe('a lot closes only when nothing on it waits', () => {
    it('refuses a hand close over a waiting return, and closes when the scrap and the piece are both in', async () => {
      const k = await karigar('Audit Close');
      const l = await lot(k.id);
      await reply((await weigh(l.id, 'issue', '10.000', 'metal')).body.id);
      const piece = (await weigh(l.id, 'return', '9.800')).body;
      const res = await http.post(`/v1/lots/${l.id}/close`).set(auth).expect(409);
      expect(res.body.error).toMatchObject({ code: 'WEIGHINGS_WAITING', details: { weighingIds: [piece.id] } });

      // Scrap confirmed first: the piece still waits, so the lot stays open.
      const scrap = (await weigh(l.id, 'return', '0.150', 'scrap')).body;
      await reply(scrap.id);
      expect((await http.get(`/v1/lots/${l.id}`).set(auth).expect(200)).body.status).toBe('open');
      await reply(piece.id);
      const closed = (await http.get(`/v1/lots/${l.id}`).set(auth).expect(200)).body;
      expect(closed.status).toBe('closed');
      expect(closed.loss).toMatchObject({ issued: '10.000', piece: '9.800', scrap: '0.150', loss: '0.050' });
      const ev = (await http.get(`/v1/lots/${l.id}/events`).set(auth).expect(200)).body;
      expect(ev.events.find((e: { type: string }) => e.type === 'lot.closed').payload.data).toMatchObject({ loss: '0.050', piece: '9.800' });
    });
  });

  describe('gold held is gold still out', () => {
    it("counts a closed lot's loss as lost, on his balance, his receipt and the board, as the holdings record does", async () => {
      const k = await karigar('Audit Held');
      const done = await lot(k.id, 'Closed chain');
      await reply((await weigh(done.id, 'issue', '10.000', 'metal')).body.id);
      await reply((await weigh(done.id, 'return', '9.800')).body.id);
      await reply((await weigh(done.id, 'return', '0.100', 'scrap')).body.id);
      const open = await lot(k.id, 'Open ring');
      const last = (await weigh(open.id, 'issue', '5.000', 'metal')).body;
      await reply(last.id);

      const p = (await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body;
      // 0.100 g lost on the closed lot is 0.091 g fine: judged at close, not with him.
      expect(p.balance).toEqual({ heldFine: '4.580', issuedFine: '13.740', returnedFine: '9.069', lostFine: '0.091' });
      const board = (await http.get('/v1/board').set(auth).expect(200)).body;
      expect(board.karigars.find((r: { party: { id: string } }) => r.party.id === k.id).heldFine).toBe('4.580');
      // His receipt after the last lock says what he really holds.
      const receipt = (await outTo(k.id)).find((m) => m.purpose === 'receipt' && m.weighingId === last.id);
      expect(receipt!.body).toContain('4.580');
      const holdings = (await http.get('/v1/papers/holdings?format=json').set(auth).expect(200)).body;
      const gold = holdings.lines.find((x: { metal: string }) => x.metal === 'gold');
      expect(gold.jobWorkers.find((x: { id: string }) => x.id === k.id).fine).toBe('4.580');
    });
  });

  describe('the WhatsApp window belongs to the number that wrote in', () => {
    it('never sends free-form to a new number, and a confirmed change closes the old window', async () => {
      const k = await karigar('Audit Window', { optIn: { channel: 'in_person' } });
      const tap = (from: string, payload: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.audit.${payload}.${from}`, type: 'interactive', interactive: { button_reply: { id: payload } } }] } }] }] });
      // He writes in from his number: its window is open.
      await http.post('/v1/webhooks/whatsapp').send({ entry: [{ changes: [{ value: { messages: [{ from: k.whatsapp.slice(1), id: 'wamid.audit.hi', type: 'text', text: { body: 'hello' } }] } }] }] }).expect(200);
      const change = (await http.post(`/v1/parties/${k.id}/number-change`).set(auth).send({ whatsapp: '+911000000799' }).expect(201)).body.change;
      const toNew = (await outTo(k.id)).find((m) => m.purpose === 'number_changed');
      // The new number never wrote in and has no opt-in: not sent free-form.
      expect(toNew).toMatchObject({ status: 'withheld', category: null });
      const ask = (await outTo(k.id)).find((m) => m.purpose === 'number_change_ask');
      expect(ask).toMatchObject({ category: 'service' });

      await http.post('/v1/webhooks/whatsapp').send(tap(k.whatsapp.slice(1), `ok:${change.id}`)).expect(200);
      const [after] = await db.select().from(parties).where(eq(parties.id, k.id));
      expect(after).toMatchObject({ whatsapp: '+911000000799', lastInboundAt: null });
      expect((await http.get(`/v1/parties/${k.id}`).set(auth).expect(200)).body.windowOpenUntil).toBeNull();
    });
  });

  describe('owed, PIN and the sample workshop', () => {
    it('shows on the board what each karigar is owed: labour on confirmed returns less money he signed for', async () => {
      const board = (await http.get('/v1/board').set(auth).expect(200)).body;
      const manoj = board.karigars.find((r: { party: { id: string } }) => r.party.id === 'pty_demo_manoj');
      const preview = (await http.get('/v1/settlements/preview?partyId=pty_demo_manoj').set(auth).expect(200)).body;
      expect(preview.netPaise).toBeGreaterThan(0);
      expect(manoj.owedPaise).toBe(preview.netPaise);
      expect(board.totals.owedPaise).toBe(board.karigars.reduce((s: number, r: { owedPaise: number }) => s + r.owedPaise, 0));
    });

    it('tells a karigar when someone sets a new bench PIN for him', async () => {
      const k = await karigar('Audit Pin');
      await http.patch(`/v1/parties/${k.id}`).set(auth).send({ benchPin: '9999' }).expect(200);
      const msg = (await outTo(k.id)).find((m) => m.purpose === 'terms_changed');
      expect(msg!.body).toContain('bench PIN was changed');
    });

    it('seeds a sample record a lender would read as on time', async () => {
      const token = app.get(LinksService).sign({ kind: 'account', partyId: 'pty_demo_manoj', workshopId: 'ws_demo' });
      const grant = await http.post(`/v1/account/consents?t=${token}`).send({ viewer: 'Sample Finance', until: '2099-01-01' }).expect(201);
      const rec = (await http.get(`/v1/records/${grant.body.link.split('/records/')[1]}`).expect(200)).body;
      expect(rec).toMatchObject({ lotsDelivered: 1, onTimePercent: 100, everyEntrySignedByBothSides: true });
    });
  });
});
