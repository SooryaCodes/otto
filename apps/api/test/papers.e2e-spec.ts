import { createHash, randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { canonicalJson } from '@otto/domain';
import { createApp } from './app.js';

/** OTTO_WRITE_SAMPLES=1 writes the sample papers made from the demo data into /papers. */
const SAMPLES = process.env.OTTO_WRITE_SAMPLES === '1' ? join(import.meta.dirname, '..', '..', '..', 'papers', 'compliance') : null;
async function sample(name: string, body: Buffer | string) {
  if (!SAMPLES) return;
  await mkdir(SAMPLES, { recursive: true });
  await writeFile(join(SAMPLES, name), body);
}

const receipt = () => randomBytes(1024);
const binary = (res: request.Response, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('papers: HUIDs, e-way check, evidence and CA exports (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };

  const addHuids = (lotId: string, data: unknown, photo: Buffer | null = receipt()) => {
    const req = http.post(`/v1/lots/${lotId}/huids`).set(auth).field('data', JSON.stringify(data));
    return photo ? req.attach('photo', photo, { filename: 'receipt.jpg', contentType: 'image/jpeg' }) : req;
  };
  const eway = (body: object) => http.post('/v1/papers/eway/check').set(auth).send(body);
  const verify = async () => (await http.get('/v1/events/verify').set(auth).expect(200)).body;

  beforeAll(async () => {
    app = await createApp();
    http = request(app.getHttpServer());
    await http.post('/v1/demo/reset').expect(201);
    const session = await http.post('/v1/demo/session').expect(201);
    auth = { Authorization: `Bearer ${session.body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('the owner\'s rate', () => {
    it('shows the sample rate and the Kerala limit', async () => {
      const res = await http.get('/v1/workshop/papers').set(auth).expect(200);
      expect(res.body.rates.gold).toMatchObject({ paisePerGram: 1_125_000, purityPpt: 916 });
      expect(res.body.eway).toMatchObject({ applies: true, thresholdPaise: 100_000_000 });
    });

    it('changes only what is sent, and logs the change in the chain', async () => {
      const res = await http.patch('/v1/workshop/papers').set(auth).send({ silver: { paisePerGram: 16_000 } }).expect(200);
      expect(res.body.rates.silver).toMatchObject({ paisePerGram: 16_000, purityPpt: 999 });
      expect(res.body.rates.gold.paisePerGram).toBe(1_125_000);
      expect(res.body.pinCode).toBe('680001');
      expect((await verify()).ok).toBe(true);
    });

    it('refuses a rate with decimals', async () => {
      await http.patch('/v1/workshop/papers').set(auth).send({ gold: { paisePerGram: 1125000.5 } }).expect(400);
    });
  });

  describe('Kerala e-way check', () => {
    it('stays quiet for a 62 g issue at the sample rate', async () => {
      const res = await eway({ purpose: 'issue', items: [{ lotId: 'lot_demo_2', weight: '62.000' }] }).expect(200);
      expect(res.body).toMatchObject({ level: 'below', warn: false, totalPaise: 71_842_500 });
    });

    it('says near from 90% of ₹10 lakh', async () => {
      expect((await eway({ purpose: 'issue', items: [{ lotId: 'lot_demo_2', weight: '85.000' }] }).expect(200)).body.level).toBe('near');
    });

    it('warns before saving an issue at ₹10 lakh with tax, and fills Part A', async () => {
      const res = await eway({ purpose: 'issue', items: [{ lotId: 'lot_demo_2', weight: '90.000' }], documentNumber: 'SGW/JW/0001' }).expect(200);
      expect(res.body).toMatchObject({ level: 'required', warn: true, goodsPaise: 101_250_000, needsCaCheck: true });
      const fields = Object.fromEntries(res.body.partA.fields.map((f: { code: string; value: string }) => [f.code, f.value]));
      expect(fields).toMatchObject({ 'A.1': '32AAAAA0000A1Z5', 'A.2': '680001', 'A.3': 'URP', 'A.5': 'SGW/JW/0001', 'A.7': '1042875.00', 'A.8': '7108', 'A.9': '3 Job Work' });
      expect(res.body.partA.partBRequired).toBe(false);
    });

    it('puts the line exactly at ₹10 lakh', async () => {
      // 86.299 g x ₹11,250 x 1.03 is just under; 86.300 g is at or over.
      expect((await eway({ purpose: 'issue', items: [{ lotId: 'lot_demo_2', weight: '86.299' }] }).expect(200)).body.level).toBe('near');
      expect((await eway({ purpose: 'issue', items: [{ lotId: 'lot_demo_2', weight: '86.300' }] }).expect(200)).body.level).toBe('required');
    });

    it('checks a hallmarking trip of whole lots by what came back', async () => {
      const res = await eway({ purpose: 'hallmarking', lotIds: ['lot_demo_3'] }).expect(200);
      expect(res.body).toMatchObject({ level: 'below', weight: '57.300' });
      expect(res.body.partA.fields.find((f: { code: string }) => f.code === 'A.9').value).toBe('0 Others: hallmarking');
    });

    it('gives the Part A sheet as a PDF', async () => {
      const res = await http.post('/v1/papers/eway/sheet').set(auth).send({ purpose: 'issue', items: [{ lotId: 'lot_demo_2', weight: '90.000' }] }).buffer(true).parse(binary).expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      await sample('eway-part-a-90g-issue.pdf', res.body as Buffer);
    });

    it('asks for a rate it does not have', async () => {
      const res = await eway({ purpose: 'issue', items: [{ metal: 'silver', purityPpt: 925, weight: '9000.000' }] }).expect(200);
      expect(res.body.level).toBe('required');
      await http.patch('/v1/workshop/papers').set(auth).send({ silver: { paisePerGram: null } }).expect(200);
      const none = await eway({ purpose: 'issue', items: [{ metal: 'silver', purityPpt: 925, weight: '9000.000' }] }).expect(200);
      expect(none.body).toMatchObject({ level: 'no_rate', warn: true, missingRates: ['silver'] });
      await http.patch('/v1/workshop/papers').set(auth).send({ silver: { paisePerGram: 15_000 } }).expect(200);
    });
  });

  describe('HUIDs', () => {
    let silverLotId: string;

    it('lists the sample HUIDs from the receipt on lot L3', async () => {
      const res = await http.get('/v1/lots/lot_demo_3/huids').set(auth).expect(200);
      expect(res.body.map((h: { huid: string }) => h.huid)).toEqual(['A1B2C3', 'D4E5F6', 'G7H8J9', 'K1L2M3']);
      expect(res.body[0]).toMatchObject({ status: 'in_stock', purity: '22K 916', weight: '14.320', centre: 'City Hallmarking Centre', next: ['sold', 'melted'] });
      expect(res.body[0].receiptSha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it('rejects a code that is not six letters or digits, and stores nothing', async () => {
      const res = await addHuids('lot_demo_1', { items: [{ huid: 'ab12cd' }, { huid: 'AB12C' }, { huid: 'AB-12-C!' }] }).expect(400);
      expect(res.body.error.code).toBe('BAD_HUID');
      expect(res.body.error.details.items).toEqual([
        { index: 1, huid: 'AB12C', reason: 'length' },
        { index: 2, huid: 'AB-12-C!', reason: 'characters' },
      ]);
      expect((await http.get('/v1/lots/lot_demo_1/huids').set(auth).expect(200)).body).toEqual([]);
    });

    it('needs the receipt photo', async () => {
      const res = await addHuids('lot_demo_1', { items: [{ huid: 'ZX98YW' }] }, null).expect(400);
      expect(res.body.error.code).toBe('PHOTO_MISSING');
    });

    it('stores HUIDs typed in lower case with spaces, once', async () => {
      const res = await addHuids('lot_demo_1', { centre: 'Sample Hallmarking Centre', items: [{ huid: 'zx 98 yw', article: 'Necklace', weight: '61.800' }] }).expect(201);
      expect(res.body).toEqual([expect.objectContaining({ huid: 'ZX98YW', article: 'Necklace', weight: '61.800', status: 'in_stock', lotRef: 'L1' })]);
      const again = await addHuids('lot_demo_1', { items: [{ huid: 'ZX98YW' }] }).expect(409);
      expect(again.body.error).toMatchObject({ code: 'HUID_TAKEN', details: { huids: ['ZX98YW'] } });
      const ev = await http.get('/v1/lots/lot_demo_1/events').set(auth).expect(200);
      const added = ev.body.events.find((e: { type: string }) => e.type === 'huid.added');
      expect(added.payload.data.huids[0]).toMatchObject({ huid: 'ZX98YW', weight: '61.800' });
      expect(added.payload.data.receiptSha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it('moves through the BIS HUID Transfer states with an event each time', async () => {
      const [h] = (await http.get('/v1/huids?lotId=lot_demo_1').set(auth).expect(200)).body;
      await http.post(`/v1/huids/${h.id}/status`).set(auth).send({ status: 'sold', soldTo: 'consumer' }).expect(201);
      const bad = await http.post(`/v1/huids/${h.id}/status`).set(auth).send({ status: 'melted' }).expect(409);
      expect(bad.body.error).toMatchObject({ code: 'BAD_STATUS_CHANGE', details: { from: 'sold', to: 'melted', allowed: ['returned'] } });
      const back = await http.post(`/v1/huids/${h.id}/status`).set(auth).send({ status: 'returned', note: 'Customer returned it unworn' }).expect(201);
      expect(back.body).toMatchObject({ status: 'returned', next: ['sold', 'melted'] });
      const ev = await http.get('/v1/lots/lot_demo_1/events').set(auth).expect(200);
      const moves = ev.body.events.filter((e: { type: string }) => e.type === 'huid.status_changed').map((e: { payload: { data: { from: string; to: string } } }) => [e.payload.data.from, e.payload.data.to]);
      expect(moves).toEqual([
        ['in_stock', 'sold'],
        ['sold', 'returned'],
      ]);
      expect(ev.body.verify.ok).toBe(true);
    });

    it('treats silver pieces and silver HUIDs the same way', async () => {
      const lot = await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_manoj', item: 'Silver anklets', metal: 'silver', purityPpt: 925 }).expect(201);
      silverLotId = lot.body.id;
      const res = await addHuids(silverLotId, { items: [{ huid: 'S1L2V3', article: 'Anklet pair', weight: '48.500' }] }).expect(201);
      expect(res.body[0]).toMatchObject({ metal: 'silver', purity: 'Silver 925' });
    });

    it('prints HUIDs, gold and silver, and the BIS line on a sale bill, and marks them sold', async () => {
      const all = (await http.get('/v1/huids?status=in_stock').set(auth).expect(200)).body as { id: string; huid: string }[];
      const pick = all.filter((h) => ['A1B2C3', 'D4E5F6', 'S1L2V3'].includes(h.huid)).map((h) => h.id);
      const res = await http.post('/v1/papers/sale-bills').set(auth).send({ huidIds: pick, shopId: 'pty_demo_ruby', hallmarkingPaise: 13_500, silverLabourPaisePerGram: 2_000 }).expect(201);
      expect(res.body).toMatchObject({ kind: 'sale_bill' });
      expect(res.body.number).toMatch(/^SGW\/SB\/\d{4}-\d{2}\/0001$/);
      expect(res.body.huids.sort()).toEqual(['A1B2C3', 'D4E5F6', 'S1L2V3']);
      const sold = (await http.get('/v1/huids?status=sold').set(auth).expect(200)).body.map((h: { huid: string }) => h.huid);
      expect(sold).toEqual(expect.arrayContaining(['A1B2C3', 'D4E5F6', 'S1L2V3']));
      const pdf = await http.get(`/v1/documents/${res.body.id}/pdf`).set(auth).buffer(true).parse(binary).expect(200);
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      await sample('sale-bill-hallmarked.pdf', pdf.body as Buffer);
      const again = await http.post('/v1/papers/sale-bills').set(auth).send({ huidIds: pick, shopId: 'pty_demo_ruby' }).expect(409);
      expect(again.body.error.code).toBe('HUID_NOT_IN_STOCK');
    });
  });

  describe('one hallmarking trip: times and grams', () => {
    const trips = '/v1/hallmarking/trips';

    it('keeps the grams on the Planner trip, counted as entrusted until they are weighed back', async () => {
      const trip = await http.post(trips).set(auth).send({ lotId: 'lot_demo_1', centre: 'Test Assay Centre', pieces: 1, weight: '61.800', challanNumber: 'SGW/HM/0002' }).expect(201);
      expect(trip.body).toMatchObject({ status: 'sent', sent: '61.800', back: null, purity: '22K 916', receivedAt: null, challanNumber: 'SGW/HM/0002', eway: { level: 'below', warn: false } });
      expect((await http.get('/v1/papers/holdings').set(auth).expect(200)).body.lines[0].entrustedHallmarking).toBe('61.800');

      const noWeight = await http.post(`${trips}/${trip.body.id}/received`).set(auth).send({}).expect(400);
      expect(noWeight.body.error.code).toBe('WEIGHT_BACK_NEEDED');
      const tooMuch = await http.post(`${trips}/${trip.body.id}/received`).set(auth).send({ weight: '61.900' }).expect(400);
      expect(tooMuch.body.error.code).toBe('BACK_EXCEEDS_SENT');
      const back = await http.post(`${trips}/${trip.body.id}/received`).set(auth).send({ weight: '61.795' }).expect(201);
      expect(back.body).toMatchObject({ status: 'back', sent: '61.800', back: '61.795', kept: '0.005' });
      expect(back.body.turnaroundMinutes).toBeGreaterThanOrEqual(0);
      expect((await http.post(`${trips}/${trip.body.id}/received`).set(auth).send({ weight: '61.795' }).expect(400)).body.error.code).toBe('ALREADY_BACK');
      expect((await http.get('/v1/papers/holdings').set(auth).expect(200)).body.lines[0].entrustedHallmarking).toBe('0.000');

      const ev = (await http.get('/v1/lots/lot_demo_1/events').set(auth).expect(200)).body.events as { type: string; payload: { data: Record<string, unknown> } }[];
      expect(ev.find((e) => e.type === 'hallmark.sent')!.payload.data).toMatchObject({ weight: '61.800', metal: 'gold', purityPpt: 916, ewayLevel: 'below' });
      expect(ev.find((e) => e.type === 'hallmark.received')!.payload.data).toMatchObject({ back: '61.795', kept: '0.005' });
      expect((await verify()).ok).toBe(true);
    });

    it('answers with the e-way warning for a trip at ₹10 lakh, and needs a purity for loose pieces', async () => {
      await http.post(trips).set(auth).send({ centre: 'Test Assay Centre', pieces: 30, weight: '100.000' }).expect(400);
      const big = await http.post(trips).set(auth).send({ centre: 'Test Assay Centre', pieces: 30, weight: '100.000', metal: 'gold', purityPpt: 916 }).expect(201);
      expect(big.body.eway).toMatchObject({ level: 'required', warn: true });
      expect(big.body.eway.partA.fields.find((f: { code: string }) => f.code === 'A.9').value).toBe('0 Others: hallmarking');
      await http.post(`${trips}/${big.body.id}/received`).set(auth).send({ weight: '100.000' }).expect(201);
      // An earlier trip entered from its receipts: both weights at once, and never more back than sent.
      const sentAt = new Date(Date.now() - 50 * 3_600_000).toISOString();
      const receivedAt = new Date(Date.now() - 20 * 3_600_000).toISOString();
      await http.post(trips).set(auth).send({ centre: 'Test Assay Centre', pieces: 2, weight: '20.000', purityPpt: 916, sentAt, receivedAt }).expect(400);
      await http.post(trips).set(auth).send({ centre: 'Test Assay Centre', pieces: 2, weight: '20.000', purityPpt: 916, sentAt, receivedAt, weightBack: '20.100' }).expect(400);
      const old = await http.post(trips).set(auth).send({ centre: 'Test Assay Centre', pieces: 2, weight: '20.000', purityPpt: 916, sentAt, receivedAt, weightBack: '20.000' }).expect(201);
      expect(old.body).toMatchObject({ status: 'back', kept: '0.000' });
    });

    it('has one set of routes: the old papers route is gone', async () => {
      await http.post('/v1/papers/hallmarking').set(auth).send({ centre: 'X', pieces: 1, weight: '1.000' }).expect(404);
    });
  });

  describe('evidence PDF', () => {
    it('carries the same SHA-256 as the evidence file, and anyone can recompute it', async () => {
      const json = await http.get('/v1/lots/lot_demo_3/evidence').set(auth).expect(200);
      const hash = json.body.integrity.recordSha256;
      expect(createHash('sha256').update(canonicalJson(json.body.record)).digest('hex')).toBe(hash);
      const pdf = await http.get('/v1/lots/lot_demo_3/evidence/pdf').set(auth).buffer(true).parse(binary).expect(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.headers['x-otto-record-sha256']).toBe(hash);
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      await sample('evidence-L3.pdf', pdf.body as Buffer);
    });

    it('exports a karigar\'s whole account the same way', async () => {
      const json = await http.get('/v1/parties/pty_demo_manoj/evidence').set(auth).expect(200);
      expect(json.headers['content-disposition']).toMatch(/attachment; filename="otto-evidence-account-pty_demo_manoj\.json"/);
      expect(json.body.record.lots.map((l: { ref: string }) => l.ref)).toContain('L3');
      const hash = createHash('sha256').update(canonicalJson(json.body.record)).digest('hex');
      expect(hash).toBe(json.body.integrity.recordSha256);
      const pdf = await http.get('/v1/parties/pty_demo_manoj/evidence/pdf').set(auth).buffer(true).parse(binary).expect(200);
      expect(pdf.headers['x-otto-record-sha256']).toBe(hash);
      await sample('evidence-account-manoj.pdf', pdf.body as Buffer);
      await http.get('/v1/parties/pty_nobody/evidence').set(auth).expect(404);
    });
  });

  describe('outputs for the CA', () => {
    it('gives gold held, entrusted and in hand on a date', async () => {
      const res = await http.get('/v1/papers/holdings?openingGold=300.000').set(auth).expect(200);
      const gold = res.body.lines.find((l: { metal: string }) => l.metal === 'gold');
      // Locked issues still out: Biswajit 62.000 (L1), Ravi 50.120 (L2), Selvam 0.600 net (L5, a kundan
      // piece back without its 6.000 g of stones) plus 30.000 (L6). L4 is only pending.
      expect(gold.jobWorkers.map((w: { name: string; weight: string }) => [w.name, w.weight])).toEqual([
        ['Biswajit', '62.000'],
        ['Ravi', '50.120'],
        ['Selvam', '30.600'],
      ]);
      // Lost: L3's 0.362 g in making and 0.010 g at the centre; L1's 0.005 g at the centre.
      expect(gold).toMatchObject({ opening: '300.000', lost: '0.377', held: '299.623', entrustedJobWork: '142.720', entrustedHallmarking: '0.000', inHand: '156.903' });
      // Silver is its own line: Selvam's 250 g of 92.50 never adds into gold.
      const silver = res.body.lines.find((l: { metal: string }) => l.metal === 'silver');
      expect(silver).toMatchObject({ entrustedJobWork: '250.000', inHand: '-250.000' });
      expect(res.body.needsOpening).toBe(true);
      expect(res.body.needsCaCheck).toBe(true);
      const early = await http.get('/v1/papers/holdings?on=2020-01-01').set(auth).expect(200);
      expect(early.body.lines[0]).toMatchObject({ held: '0.000', entrustedJobWork: '0.000' });

      const csv = await http.get('/v1/papers/holdings?openingGold=300.000&format=csv').set(auth).expect(200);
      expect(csv.headers['content-disposition']).toMatch(/check-with-CA\.csv"/);
      expect(csv.text.split('\r\n')[0]).toBe('Metal,Line,Gross (g),Fine (g)');
      expect(csv.text).toContain('gold,Balance in hand,156.903,');
      await sample('gold-held-entrusted-in-hand.csv', csv.text);
      const pdf = await http.get('/v1/papers/holdings?openingGold=300.000&format=pdf').set(auth).buffer(true).parse(binary).expect(200);
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      await sample('gold-held-entrusted-in-hand.pdf', pdf.body as Buffer);
    });

    it('writes ITC-04 Table 4 and 5A rows in the offline tool\'s column order', async () => {
      const res = await http.get('/v1/papers/itc04?format=json').set(auth).expect(200);
      expect(res.body.needsCaCheck).toBe(true);
      const t4 = res.body.table4.rows as string[][];
      expect(t4.map((r) => [r[3], r[8], r[9]])).toEqual(
        expect.arrayContaining([
          ['JW/L1/1', '62.00', '697500.00'],
          ['JW/L2/1', '50.12', '563850.00'],
          ['JW/L3/1', '59.08', '664672.50'],
        ]),
      );
      expect(t4[0]!.slice(1, 3)).toEqual(['32-Kerala', 'Non SEZ']);
      expect(t4.find((r) => r[3] === 'JW/L7/1')!.slice(6, 10)).toEqual(['Silver 925 for Silver anklets', 'GMS', '250.00', '34722.22']);
      const t5 = res.body.table5a.rows as string[][];
      expect(t5).toHaveLength(3);
      expect(t5.filter((r) => r[2] === 'JW/L3/1').map((r) => [r[9], r[11]])).toEqual(
        expect.arrayContaining([
          ['57.30', expect.any(String)],
          ['1.42', expect.any(String)],
        ]),
      );
      // L3 is closed: its 0.362 g loss sits on one of its rows. L5 counts net of its stones.
      expect(t5.filter((r) => r[2] === 'JW/L3/1').map((r) => r[11]).sort()).toEqual(['', '0.36']);
      const kundan = t5.find((r) => r[2] === 'JW/L5/1')!;
      expect([kundan[7], kundan[9]]).toEqual(['22K 916 Kundan necklace, net of 6.000 g stones', '39.40']);
      const csv4 = await http.get('/v1/papers/itc04?table=4').set(auth).expect(200);
      expect(csv4.headers['content-disposition']).toMatch(/otto-itc04-table4-\d{4}-\d{2}-H[12]-check-with-CA\.csv/);
      expect(csv4.text.split('\r\n')[0]).toContain('GSTIN of Job Worker (JW),State (in case of unregistered JW)');
      await sample('itc04-table4.csv', csv4.text);
      await sample('itc04-table5a.csv', (await http.get('/v1/papers/itc04?table=5A').set(auth).expect(200)).text);
      await http.get('/v1/papers/itc04?from=2027-01-01&to=2026-01-01').set(auth).expect(400);
    });

    it('turns bills into Tally Prime vouchers that balance', async () => {
      const res = await http.get('/v1/papers/tally').set(auth).buffer(true).expect(200);
      expect(res.headers['content-type']).toMatch(/application\/xml/);
      expect(res.headers['x-otto-vouchers']).toBe('1');
      const xml = res.text;
      expect(xml).toMatch(/<VOUCHERNUMBER>SGW\/SB\/\d{4}-\d{2}\/0001<\/VOUCHERNUMBER>/);
      expect(xml).toContain('<PARTYLEDGERNAME>Ruby Jewellers</PARTYLEDGERNAME>');
      expect(xml).toContain('<LEDGERNAME>Hallmarking Charges Recovered</LEDGERNAME>');
      const amounts = [...xml.matchAll(/<AMOUNT>(-?)(\d+)\.(\d\d)<\/AMOUNT>/g)].map((m) => (m[1] ? -1 : 1) * (Number(m[2]) * 100 + Number(m[3])));
      expect(amounts.reduce((s, a) => s + a, 0)).toBe(0);
      await sample('tally-vouchers.xml', xml);
    });
  });
});
