import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { messages, moneyEntries } from '../src/db/schema.js';
import { LinksService } from '../src/links/links.js';
import { createApp } from './app.js';

type Action = { id: string; kind: string; status: string; title: string; resolvedWhy: string | null; data: Record<string, unknown> };

/**
 * The five items the real-API audit left open (docs/engineering/E2E-AUDIT.md, "Found, not fixed"):
 * Needs you keeping decided items, silver at the gold labour rate, payments not recorded, the papers
 * rate label, and away dates with a reason. Placeholder numbers only.
 */
describe('open audit items (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;
  let links: LinksService;
  let seq = 0;

  const weigh = (lotId: string, direction: 'issue' | 'return', reading: string, kind: 'piece' | 'scrap' | 'metal' = 'piece', more: Record<string, unknown> = {}) => {
    seq += 1;
    return http
      .post('/v1/weighings')
      .set(auth)
      .field('data', JSON.stringify({ capturedAt: new Date().toISOString(), clientId: `open5-${seq}-${Date.now()}`, lotId, direction, kind, phoneReading: reading, ...more }))
      .attach('photo', randomBytes(2048), { filename: 'scale.jpg', contentType: 'image/jpeg' })
      .expect(201);
  };
  const reply = (weighingId: string, decision: 'ok' | 'problem' = 'ok') => http.post('/v1/demo/simulate-reply').send({ weighingId, decision }).expect(201);
  /** A karigar with no WhatsApp opt-in: nothing reaches him on WhatsApp, so the owner is given each link. */
  const karigar = async (name: string, more: Record<string, unknown> = {}, terms: Record<string, unknown> = {}) => {
    seq += 1;
    const whatsapp = `+9110000006${String(seq).padStart(2, '0')}`;
    const p = (await http.post('/v1/parties').set(auth).send({ name, type: 'karigar', language: 'en', whatsapp, benchPin: '4321', noticeShown: { channel: 'in_person' }, terms: { wastageBp: 100, labourPaisePerGram: 30_000, ...terms }, ...more }).expect(201)).body as { id: string; terms: Record<string, unknown> };
    return { ...p, whatsapp };
  };
  const lot = async (karigarId: string, item = 'Open chain', more: Record<string, unknown> = {}) => (await http.post('/v1/lots').set(auth).send({ karigarId, item, purityPpt: 916, ...more }).expect(201)).body as { id: string; ref: string };
  const pending = async () => (await http.get('/v1/agent/actions?status=pending').set(auth).expect(200)).body as Action[];
  const resolved = async () => (await http.get('/v1/agent/actions?status=resolved').set(auth).expect(200)).body as Action[];
  const outTo = async (partyId: string) => db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt));
  const account = (partyId: string) => links.sign({ kind: 'account', partyId, workshopId: 'ws_demo' });
  const verified = async () => expect((await http.get('/v1/events/verify').set(auth).expect(200)).body.ok).toBe(true);

  /** Issues 10 g and takes back a piece and scrap, all confirmed, so the lot is closed and ready to settle. */
  const finishedLot = async (karigarId: string, item: string, more: Record<string, unknown> = {}) => {
    const l = await lot(karigarId, item, more);
    await reply((await weigh(l.id, 'issue', '10.000', 'metal')).body.id);
    await reply((await weigh(l.id, 'return', '9.800')).body.id);
    await reply((await weigh(l.id, 'return', '0.150', 'scrap')).body.id);
    return l;
  };
  /** Otto drafts the settlement, the owner approves (it is sent), the karigar approves it from his page. */
  const approvedSettlement = async (partyId: string) => {
    await http.post('/v1/agent/run').set(auth).expect(201);
    const draft = (await pending()).find((a) => a.kind === 'settlement' && a.data.partyId === partyId)!;
    await http.post(`/v1/agent/actions/${draft.id}/approve`).set(auth).send({}).expect(201);
    const id = String(draft.data.settlementId);
    await http.post(`/v1/account/settlements/${id}?t=${account(partyId)}`).send({ decision: 'approve' }).expect(201);
    return (await http.get(`/v1/settlements/${id}`).set(auth).expect(200)).body;
  };

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    links = app.get(LinksService);
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Needs you resolves an item once what it is about is decided', () => {
    it('resolves "give him this link" when he says OK to the weight, with the reason, and hides it by default', async () => {
      const k = await karigar('Open Link');
      const l = await lot(k.id);
      const w = (await weigh(l.id, 'issue', '12.000', 'metal')).body;
      const alert = (await pending()).find((a) => a.data.key === `withheld:${w.id}:self:confirm_weighing`)!;
      expect(alert).toMatchObject({ kind: 'alert', status: 'pending' });
      const before = (await http.get('/v1/board').set(auth).expect(200)).body.totals.needsYou;

      // He confirms at the bench with his PIN: the owner no longer has a link to hand over.
      await http.post('/v1/bench/confirm').send({ weighingId: w.id, partyId: k.id, pin: '4321' }).expect(201);
      expect((await pending()).some((a) => a.id === alert.id)).toBe(false);
      expect((await http.get('/v1/agent/actions').set(auth).expect(200)).body.some((a: Action) => a.id === alert.id)).toBe(false);
      expect((await resolved()).find((a) => a.id === alert.id)).toMatchObject({ status: 'resolved', resolvedWhy: 'Confirmed by both sides. The weight is locked.' });
      expect((await http.get('/v1/board').set(auth).expect(200)).body.totals.needsYou).toBe(before - 1);
      const ev = (await http.get(`/v1/lots/${l.id}/events`).set(auth).expect(200)).body.events as { type: string; payload: { data: Record<string, unknown> } }[];
      expect(ev.find((e) => e.type === 'agent.resolved')?.payload.data).toMatchObject({ actionId: alert.id, why: 'Confirmed by both sides. The weight is locked.', subject: { subject: 'weighing', id: w.id, outcome: 'locked' } });
      await verified();
    });

    it('resolves the money link when he signs the money', async () => {
      const k = await karigar('Open Money');
      const m = (await http.post('/v1/money').set(auth).send({ partyId: k.id, kind: 'advance', amountPaise: 150_000 }).expect(201)).body;
      const alert = (await pending()).find((a) => a.data.subject === m.id && a.data.purpose === 'confirm_money')!;
      expect(alert).toBeTruthy();
      const token = links.sign({ kind: 'money', partyId: k.id, moneyId: m.id, workshopId: 'ws_demo' });
      await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(201);
      expect((await resolved()).find((a) => a.id === alert.id)?.resolvedWhy).toBe('He confirmed he got the money. It is locked.');
    });

    it('keeps a touch alert through the dispute and resolves it when the dispute closes', async () => {
      const k = await karigar('Open Touch');
      const l = await lot(k.id, 'Touch chain', { touch: '91.70' });
      await reply((await weigh(l.id, 'issue', '20.000', 'metal', { touch: '91.70' })).body.id);
      const low = (await weigh(l.id, 'return', '19.800', 'piece', { touch: '91.00' })).body;
      const touch = (await pending()).find((a) => a.data.key === `touch:${low.id}`)!;
      await reply(low.id, 'problem');
      // The "give him this link" alert for the return is answered; the touch alert still needs the owner.
      expect((await pending()).some((a) => a.id === touch.id)).toBe(true);
      expect((await resolved()).find((a) => a.data.key === `withheld:${low.id}:self:confirm_weighing`)?.resolvedWhy).toBe('A problem was raised. A dispute is open.');
      const d = (await http.get('/v1/disputes').set(auth).expect(200)).body.find((x: { weighing: { id: string } }) => x.weighing.id === low.id);
      await http.post(`/v1/disputes/${d.id}/close`).set(auth).send({ outcome: 'Second test agreed', agreedTouch: '91.40' }).expect(201);
      expect((await resolved()).find((a) => a.id === touch.id)?.resolvedWhy).toBe('The dispute is closed.');
    });

    it('resolves away dates the owner entered once he confirms them, and when they are taken off', async () => {
      const k = await karigar('Open Away');
      const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
      const a1 = (await http.post(`/v1/parties/${k.id}/away`).set(auth).send({ from: day(5), to: day(7) }).expect(201)).body.away;
      const a2 = (await http.post(`/v1/parties/${k.id}/away`).set(auth).send({ from: day(20), to: day(22) }).expect(201)).body.away;
      const alertFor = async (id: string) => (await pending()).find((a) => a.data.subject === id && a.data.purpose === 'away_proposed');
      expect(await alertFor(a1.id)).toBeTruthy();
      await http.post(`/v1/account/away/${a1.id}/confirm?t=${account(k.id)}`).expect(201);
      expect(await alertFor(a1.id)).toBeUndefined();
      await http.post(`/v1/parties/${k.id}/away/${a2.id}/cancel`).set(auth).expect(201);
      const why = (await resolved()).filter((a) => a.data.purpose === 'away_proposed' && [a1.id, a2.id].includes(String(a.data.subject))).map((a) => a.resolvedWhy ?? '').sort((x, y) => x.localeCompare(y));
      expect(why).toEqual(['He confirmed the away dates.', 'The away dates were taken off.']);
    });

    it("resolves the guardian's link once the guardian agrees", async () => {
      const k = await karigar('Open Helper', { under18: true, guardian: { name: 'Open Guardian', whatsapp: '+911000000698' } });
      const alert = (await pending()).find((a) => a.data.purpose === 'guardian_consent' && a.data.recipient === 'guardian' && String(a.data.key).includes(k.id))!;
      expect(alert).toBeTruthy();
      const token = links.sign({ kind: 'guardian', partyId: k.id, workshopId: 'ws_demo' });
      const view = (await http.get(`/v1/guardian/${token}`).expect(200)).body;
      await http.post(`/v1/guardian/${token}`).send({ decision: 'agree', version: view.words.version, sha256: view.words.sha256, lang: 'en' }).expect(201);
      expect((await resolved()).find((a) => a.id === alert.id)?.resolvedWhy).toBe('The guardian agreed.');
    });

    it("resolves a complaint's alert when it is answered, and a lot's re-plan when the lot closes", async () => {
      const k = await karigar('Open Complaint');
      const g = (await http.post(`/v1/account/grievances?t=${account(k.id)}`).send({ text: 'Please check my last weight' }).expect(201)).body;
      const alert = (await pending()).find((a) => a.data.key === `grievance:${g.id}`)!;
      await http.post(`/v1/grievances/${g.id}/answer`).set(auth).send({ answer: 'Checked, it is right' }).expect(201);
      expect((await resolved()).find((a) => a.id === alert.id)?.resolvedWhy).toBe('The complaint was answered.');

      const l = await lot(k.id, 'Late chain', { dueDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) });
      await reply((await weigh(l.id, 'issue', '10.000', 'metal')).body.id);
      const drafted = (await http.post('/v1/tools/drafts/replan').set({ 'x-api-key': 'test-tools-key' }).send({ workshopId: 'ws_demo', lotId: l.id, newDueDate: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10), messageToKarigar: 'New date', reason: 'Test' }).expect(201)).body;
      expect((await pending()).some((a) => a.id === drafted.draftId)).toBe(true);
      await reply((await weigh(l.id, 'return', '9.900')).body.id);
      await reply((await weigh(l.id, 'return', '0.050', 'scrap')).body.id);
      expect((await resolved()).find((a) => a.id === drafted.draftId)?.resolvedWhy).toBe('The lot is closed.');
    });
  });

  describe('silver has its own labour rate', () => {
    it('settles silver with no labour, and says so, until a silver rate is agreed; never at the gold rate', async () => {
      const k = await karigar('Open Silver');
      expect(k.terms.silverLabourPaisePerGram).toBeNull();
      await finishedLot(k.id, 'Silver anklets', { metal: 'silver', purityPpt: 925 });
      const preview = (await http.get(`/v1/settlements/preview?partyId=${k.id}`).set(auth).expect(200)).body;
      expect(preview).toMatchObject({ silverLabourMissing: true, labourPaise: 0 });
      expect(preview.lines[0]).toMatchObject({ metal: 'silver', labour: '₹0.00', rate: null, labourMissing: true });

      // Otto's draft says so too, rather than guessing.
      await http.post('/v1/agent/run').set(auth).expect(201);
      const draft = (await pending()).find((a) => a.kind === 'settlement' && a.data.partyId === k.id)!;
      expect(draft).toBeTruthy();
      const body = (await http.get('/v1/agent/actions?status=pending').set(auth)).body.find((a: Action & { body: string }) => a.id === draft.id).body as string;
      expect(body).toContain('No silver labour rate is agreed');

      // He is told the new rate in his language; rejecting the draft frees the lot to be drafted again at it.
      await http.patch(`/v1/parties/${k.id}`).set(auth).send({ terms: { silverLabourPaisePerGram: 1_500 } }).expect(200);
      expect((await outTo(k.id)).find((m) => m.purpose === 'terms_changed')!.body).toContain('silver labour not set → ₹15.00/g');
      await http.post(`/v1/agent/actions/${draft.id}/reject`).set(auth).send({}).expect(201);
      const again = (await http.get(`/v1/settlements/preview?partyId=${k.id}`).set(auth).expect(200)).body;
      expect(again).toMatchObject({ silverLabourMissing: false, labourPaise: 14_700 });
      expect(again.lines[0]).toMatchObject({ rate: '₹15.00/g', labour: '₹147.00' });
    });

    it('keeps the silver rate a lot was issued with, and the gold rate for gold', async () => {
      const k = await karigar('Open Both', {}, { silverLabourPaisePerGram: 2_000 });
      await finishedLot(k.id, 'Silver chain', { metal: 'silver', purityPpt: 925 });
      await finishedLot(k.id, 'Gold ring');
      await http.patch(`/v1/parties/${k.id}`).set(auth).send({ terms: { silverLabourPaisePerGram: 9_000 } }).expect(200);
      const preview = (await http.get(`/v1/settlements/preview?partyId=${k.id}`).set(auth).expect(200)).body;
      const silver = preview.lines.find((l: { metal: string }) => l.metal === 'silver');
      const gold = preview.lines.find((l: { metal: string }) => l.metal === 'gold');
      expect(silver).toMatchObject({ rate: '₹20.00/g', labour: '₹196.00' });
      expect(gold).toMatchObject({ rate: '₹300.00/g', labour: '₹2,940.00' });
    });

    it('tells him the silver rate in Malayalam, and refuses a silver labour bill with no silver rate for the shop', async () => {
      const k = await karigar('Open Malayalam', { language: 'ml' });
      await http.patch(`/v1/parties/${k.id}`).set(auth).send({ terms: { silverLabourPaisePerGram: 1_200 } }).expect(200);
      expect((await outTo(k.id)).find((m) => m.purpose === 'terms_changed')!.body).toContain('വെള്ളി കൂലി നിശ്ചയിച്ചിട്ടില്ല → ₹12.00/g');

      const l = await finishedLot(k.id, 'Silver bowl', { metal: 'silver', purityPpt: 925, orderId: 'ord_demo_bridal' });
      const res = await http.post('/v1/tools/drafts/labour-bill').set({ 'x-api-key': 'test-tools-key' }).send({ workshopId: 'ws_demo', lotId: l.id }).expect(400);
      expect(res.body.error.code).toBe('NO_SILVER_RATE');
    });
  });

  describe('payments against a settlement', () => {
    it('records part payments he confirms, shows paid and left, and counts owed until his OK', async () => {
      const k = await karigar('Open Pay');
      await finishedLot(k.id, 'Pay chain');
      const s = await approvedSettlement(k.id);
      expect(s).toMatchObject({ status: 'approved', netPaise: 294_000, payment: { paidPaise: 0, leftPaise: 294_000, payments: [] } });
      const owed = async () => (await http.get('/v1/board').set(auth).expect(200)).body.karigars.find((r: { party: { id: string } }) => r.party.id === k.id).owedPaise as number;
      expect(await owed()).toBe(294_000);

      // Part by bank transfer with TDS taken off, waiting for his OK: still owed.
      const first = (await http.post(`/v1/settlements/${s.id}/payments`).set(auth).send({ amountPaise: 196_000, tdsPaise: 4_000, mode: 'bank_transfer', reference: 'UTR 0001' }).expect(201)).body;
      expect(first).toMatchObject({ kind: 'payment', status: 'pending', settlementId: s.id, mode: 'bank_transfer', reference: 'UTR 0001', tdsPaise: 4_000, tdsText: '₹40.00' });
      expect(await owed()).toBe(294_000);
      expect((await http.get(`/v1/settlements/${s.id}`).set(auth).expect(200)).body.payment).toMatchObject({ paidPaise: 0, waitingPaise: 200_000, leftPaise: 294_000, openPaise: 94_000 });

      // More than is left, counting what waits, is refused by name.
      const tooMuch = await http.post(`/v1/settlements/${s.id}/payments`).set(auth).send({ amountPaise: 100_000, mode: 'cash' }).expect(400);
      expect(tooMuch.body.error).toMatchObject({ code: 'PAYMENT_MORE_THAN_LEFT', details: { openPaise: 94_000 } });

      // He confirms on his confirm page: paid counts the TDS, the rest stays owed, and he gets a receipt.
      const token = links.sign({ kind: 'money', partyId: k.id, moneyId: first.id, workshopId: 'ws_demo' });
      const view = (await http.get(`/v1/confirm/${token}`).expect(200)).body;
      expect(view.money).toMatchObject({ kind: 'payment', mode: 'bank_transfer', reference: 'UTR 0001', tdsText: '₹40.00' });
      await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(201);
      expect(await owed()).toBe(94_000);
      expect((await http.get(`/v1/settlements/${s.id}`).set(auth).expect(200)).body.payment).toMatchObject({ paidPaise: 200_000, tdsPaise: 4_000, leftPaise: 94_000, paid: '₹2,000.00', left: '₹940.00' });
      const receipt = (await outTo(k.id)).find((m) => m.purpose === 'payment_receipt');
      expect(receipt!.body).toContain('Left to pay: ₹940.00');

      // The rest in cash at the bench: nothing is owed now.
      const rest = (await http.post(`/v1/settlements/${s.id}/payments`).set(auth).send({ amountPaise: 94_000, mode: 'cash' }).expect(201)).body;
      expect((await http.get('/v1/bench/ws_demo/money').expect(200)).body.find((x: { moneyId: string }) => x.moneyId === rest.id)).toMatchObject({ kind: 'payment', mode: 'cash' });
      await http.post('/v1/bench/confirm').send({ moneyId: rest.id, partyId: k.id, pin: '4321' }).expect(201);
      expect(await owed()).toBe(0);
      expect((await http.post(`/v1/settlements/${s.id}/payments`).set(auth).send({ amountPaise: 100, mode: 'upi' }).expect(409)).body.error.code).toBe('NOTHING_LEFT');

      // His page shows the settlement paid; a payment is never taken off a later settlement.
      const acc = (await http.get(`/v1/account?t=${account(k.id)}`).expect(200)).body;
      expect(acc.settlements.find((x: { id: string }) => x.id === s.id).payment).toMatchObject({ leftPaise: 0, paidPaise: 294_000 });
      expect(acc.money.filter((m: { kind: string }) => m.kind === 'payment')).toHaveLength(2);
      await finishedLot(k.id, 'Next chain');
      const next = (await http.get(`/v1/settlements/preview?partyId=${k.id}`).set(auth).expect(200)).body;
      expect(next.money.lines).toEqual([]);
      await verified();
    });

    it('takes a payment only against a settlement he approved, and a Problem on it is not paid', async () => {
      const k = await karigar('Open Unpaid', { optIn: { channel: 'in_person' } });
      await finishedLot(k.id, 'Unpaid chain');
      await http.post('/v1/agent/run').set(auth).expect(201);
      const draft = (await pending()).find((a) => a.kind === 'settlement' && a.data.partyId === k.id)!;
      const sid = String(draft.data.settlementId);
      expect((await http.post(`/v1/settlements/${sid}/payments`).set(auth).send({ amountPaise: 1_000, mode: 'cash' }).expect(409)).body.error.code).toBe('SETTLEMENT_NOT_APPROVED');
      await http.post(`/v1/agent/actions/${draft.id}/approve`).set(auth).send({}).expect(201);
      await http.post(`/v1/account/settlements/${sid}?t=${account(k.id)}`).send({ decision: 'approve' }).expect(201);

      const p = (await http.post(`/v1/settlements/${sid}/payments`).set(auth).send({ amountPaise: 50_000, mode: 'upi', reference: 'UPI 42' }).expect(201)).body;
      // He is asked on WhatsApp with OK and Problem, like any money.
      const ask = (await outTo(k.id)).find((m) => m.purpose === 'confirm_money')!;
      expect(ask.body).toContain('Payment from Sample Gold Works for your settlement: ₹500.00 by UPI');
      const tap = { entry: [{ changes: [{ value: { messages: [{ from: k.whatsapp.slice(1), id: `wamid.open5.${p.id}`, type: 'interactive', interactive: { button_reply: { id: `problem:${p.id}` } } }] } }] }] };
      await http.post('/v1/webhooks/whatsapp').send(tap).expect(200);
      const [row] = await db.select().from(moneyEntries).where(eq(moneyEntries.id, p.id));
      expect(row!.status).toBe('disputed');
      expect((await http.get(`/v1/settlements/${sid}`).set(auth).expect(200)).body.payment).toMatchObject({ paidPaise: 0, waitingPaise: 0, leftPaise: 294_000 });
      expect((await pending()).find((a) => a.data.moneyId === p.id)?.title).toContain('said Problem to a settlement payment of ₹500.00');
      expect((await http.get(`/v1/money?partyId=${k.id}&kind=payment`).set(auth).expect(200)).body).toHaveLength(1);
    });

    it('keeps a confirmed payment as it was signed, in the database too', async () => {
      const k = await karigar('Open Locked Pay');
      await finishedLot(k.id, 'Locked chain');
      const s = await approvedSettlement(k.id);
      const p = (await http.post(`/v1/settlements/${s.id}/payments`).set(auth).send({ amountPaise: 10_000, mode: 'cash' }).expect(201)).body;
      await http.post('/v1/bench/confirm').send({ moneyId: p.id, partyId: k.id, pin: '4321' }).expect(201);
      await expect(db.update(moneyEntries).set({ mode: 'upi' }).where(eq(moneyEntries.id, p.id))).rejects.toThrow();
      await expect(db.update(moneyEntries).set({ tdsPaise: 500 }).where(eq(moneyEntries.id, p.id))).rejects.toThrow();
    });
  });

  describe('papers and away dates', () => {
    it('labels the rate from the purity it was saved for', async () => {
      const set = (await http.patch('/v1/workshop/papers').set(auth).send({ gold: { paisePerGram: 1_300_000, purityPpt: 999 }, silver: { paisePerGram: 15_000, purityPpt: 925 } }).expect(200)).body;
      expect(set.rates.gold).toMatchObject({ purityPpt: 999, label: '24K 999', text: '₹13,000.00/g' });
      expect(set.rates.silver).toMatchObject({ purityPpt: 925, label: 'Silver 925' });
      // The web form sends the amount only: the purity it was saved for stays, and so does its label.
      const again = (await http.patch('/v1/workshop/papers').set(auth).send({ gold: { paisePerGram: 1_310_000 } }).expect(200)).body;
      expect(again.rates.gold).toMatchObject({ purityPpt: 999, label: '24K 999' });
      await http.patch('/v1/workshop/papers').set(auth).send({ gold: { paisePerGram: 1_150_000, purityPpt: 916 } }).expect(200);
      expect((await http.get('/v1/workshop/papers').set(auth).expect(200)).body.rates.gold.label).toBe('22K 916');
    });

    it('refuses away dates sent with a reason by name, and stores nothing', async () => {
      const k = await karigar('Open Reason');
      const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
      const owner = await http.post(`/v1/parties/${k.id}/away`).set(auth).send({ from: day(3), to: day(4), reason: 'Wedding at home' }).expect(400);
      expect(owner.body.error).toMatchObject({ code: 'AWAY_REASON_NOT_KEPT', details: { fields: ['reason'] } });
      expect(owner.body.error.message).toContain('never a reason');
      const his = await http.post(`/v1/account/away?t=${account(k.id)}`).send({ from: day(3), to: day(4), reason: 'Festival' }).expect(400);
      expect(his.body.error.code).toBe('AWAY_REASON_NOT_KEPT');
      expect((await http.get(`/v1/parties/${k.id}/away`).set(auth).expect(200)).body).toEqual([]);
      await http.post(`/v1/account/away?t=${account(k.id)}`).send({ from: day(3), to: day(4) }).expect(201);
    });
  });
});
