import { createHash, randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NOTICE_VERSION, guardianWords, privacyNotice } from '@otto/domain';
import { and, desc, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { DB, type Db } from '../src/db/db.module.js';
import { agentActions, events, messages, workshops } from '../src/db/schema.js';
import { EventsService } from '../src/events/events.service.js';
import { LinksService } from '../src/links/links.js';
import { todayIst } from '../src/lots/lots.js';
import { createApp, heard } from './app.js';

/** DPDP and WhatsApp readiness: the guardian gate, opt-in before templates, the complaint clock, voice evidence, retention. */
describe('trust: guardians, opt-in, complaints, voice evidence (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: { Authorization: string };
  let db: Db;
  let links: LinksService;
  let n = 0;

  const text = (from: string, body: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.trust.${++n}`, type: 'text', text: { body } }] } }] }] });
  const tap = (from: string, payload: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.trust.${++n}`, type: 'interactive', interactive: { button_reply: { id: payload } } }] } }] }] });
  const voice = (from: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, id: `wamid.trust.${++n}`, type: 'audio', audio: { id: `media.${n}`, mime_type: 'audio/ogg' } }] } }] }] });
  const weigh = async (lotId: string, reading: string) =>
    (
      await http
        .post('/v1/weighings')
        .set(auth)
        .field('data', JSON.stringify({ lotId, direction: 'issue', kind: 'piece', phoneReading: reading, capturedAt: new Date().toISOString(), clientId: `trust-e2e-${++n}` }))
        .attach('photo', randomBytes(1024), { filename: 's.jpg', contentType: 'image/jpeg' })
        .expect(201)
    ).body as { id: string; status: string };
  const outFor = (partyId: string) => db.select().from(messages).where(and(eq(messages.partyId, partyId), eq(messages.direction, 'out'))).orderBy(desc(messages.createdAt));
  const confirmToken = (partyId: string, weighingId: string) => links.sign({ kind: 'confirm', partyId, weighingId, workshopId: 'ws_demo' }, 7);

  beforeAll(async () => {
    app = await createApp({ voice: true });
    http = request(app.getHttpServer());
    db = app.get<Db>(DB);
    links = app.get(LinksService);
    await http.post('/v1/demo/reset').expect(201);
    auth = { Authorization: `Bearer ${(await http.post('/v1/demo/session').expect(201)).body.accessToken}` };
  });

  afterAll(async () => {
    await app.close();
  });

  it('needs a guardian with their own number before a helper under 18 is added', async () => {
    const base = { name: 'Young helper', type: 'karigar', language: 'bn', whatsapp: '+911000000031', under18: true };
    const none = await http.post('/v1/parties').set(auth).send(base).expect(400);
    expect(none.body.error.code).toBe('GUARDIAN_NEEDED');
    expect(none.body.error.details.problems).toEqual(['GUARDIAN_NAME_NEEDED', 'GUARDIAN_NUMBER_NEEDED']);
    const same = await http.post('/v1/parties').set(auth).send({ ...base, guardian: { name: 'Parent', whatsapp: '+911000000031' } }).expect(400);
    expect(same.body.error.details.problems).toEqual(['GUARDIAN_SAME_NUMBER']);
  });

  it("blocks gold and every confirmation for a minor until the guardian taps OK from the guardian's own number", async () => {
    const minor = (await http.post('/v1/parties').set(auth).send({ name: 'Young helper', type: 'karigar', language: 'bn', whatsapp: '+911000000032', under18: true, guardian: { name: 'Parent', whatsapp: '+911000000042' } }).expect(201)).body;
    expect(minor.under18).toBe(true);
    expect(minor.guardian).toMatchObject({ name: 'Parent', status: 'pending', optIn: 'none' });
    // The guardian has not agreed to WhatsApp, so the request is withheld and the owner gets the link.
    const asked = (await outFor(minor.id)).find((m) => m.purpose === 'guardian_consent')!;
    expect(asked).toMatchObject({ recipient: 'guardian', status: 'withheld', category: null });
    const alerts = await db.select().from(agentActions).where(and(eq(agentActions.partyId, minor.id), eq(agentActions.kind, 'alert')));
    expect(alerts.some((a) => a.body.includes('/g/'))).toBe(true);

    const blocked = await http.post('/v1/lots').set(auth).send({ karigarId: minor.id, item: 'Minor ring', purityPpt: 916 }).expect(403);
    expect(blocked.body.error.code).toBe('GUARDIAN_PENDING');

    // A tap from the minor's own number does not count as the guardian's.
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000032', `guardian:ok:${minor.id}`)).expect(200);
    expect((await http.get(`/v1/parties/${minor.id}`).set(auth)).body.guardian.status).toBe('pending');
    await http.post('/v1/webhooks/whatsapp').send(tap('911000000042', `guardian:ok:${minor.id}`)).expect(200);
    expect((await http.get(`/v1/parties/${minor.id}`).set(auth)).body.guardian.status).toBe('confirmed');

    // Gold can be issued now; his own first OK still needs the notice read.
    const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: minor.id, item: 'Minor ring', purityPpt: 916 }).expect(201)).body;
    const w = await weigh(lot.id, '3.210');
    const token = confirmToken(minor.id, w.id);
    expect((await http.get(`/v1/confirm/${token}`).expect(200)).body.gate).toEqual({ notice: 'needed', guardian: 'confirmed', ok: false });
    expect((await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(403)).body.error.code).toBe('NOTICE_NEEDED');

    // A new guardian number must agree again; until then nothing he confirms counts.
    await http.patch(`/v1/parties/${minor.id}`).set(auth).send({ guardian: { name: 'Parent', whatsapp: '+911000000043' } }).expect(200);
    const n = privacyNotice('bn');
    await http.post(`/v1/confirm/${token}/notice`).send({ version: n.version, sha256: n.sha256, lang: 'bn' }).expect(201);
    expect((await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(403)).body.error.code).toBe('GUARDIAN_PENDING');

    // The guardian agrees by the signed link, to the exact words shown; a wrong hash is refused.
    const g = links.sign({ kind: 'guardian', partyId: minor.id, workshopId: 'ws_demo' }, 30);
    const view = (await http.get(`/v1/guardian/${g}`).expect(200)).body;
    const words = guardianWords('bn', 'Young helper', 'Sample Gold Works');
    expect(view.words.sha256).toBe(words.sha256);
    await http.post(`/v1/guardian/${g}`).send({ decision: 'agree', version: words.version, sha256: privacyNotice('en').sha256, lang: 'bn' }).expect(409);
    await http.post(`/v1/guardian/${g}`).send({ decision: 'agree', version: words.version, sha256: words.sha256, lang: 'bn' }).expect(201);
    expect((await http.post(`/v1/confirm/${token}`).send({ decision: 'ok' }).expect(201)).body.status).toBe('locked');

    const kinds = (await db.select({ type: events.type }).from(events).where(eq(events.workshopId, 'ws_demo'))).map((e) => e.type);
    expect(kinds).toEqual(expect.arrayContaining(['guardian.requested', 'guardian.confirmed', 'notice.read']));
    expect((await http.get('/v1/events/verify').set(auth).expect(200)).body.ok).toBe(true);
  });

  it('sends no template to someone who has not opted in, and follows the 24-hour window', async () => {
    const p = (await http.post('/v1/parties').set(auth).send({ name: 'New karigar', type: 'karigar', language: 'ml', whatsapp: '+911000000033', noticeShown: { channel: 'in_person' } }).expect(201)).body;
    expect(p.whatsappOptIn.status).toBe('none');
    expect(p.notice.version).toBe(NOTICE_VERSION);
    const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: p.id, item: 'Opt-in ring', purityPpt: 916 }).expect(201)).body;

    const w1 = await weigh(lot.id, '5.000');
    const [first] = await outFor(p.id);
    expect(first).toMatchObject({ purpose: 'confirm_weighing', status: 'withheld', category: null, template: null, weighingId: w1.id });
    const alert = (await db.select().from(agentActions).where(and(eq(agentActions.partyId, p.id), eq(agentActions.kind, 'alert')))).find((a) => (a.data as { purpose?: string }).purpose === 'confirm_weighing');
    expect(alert?.body).toContain('/c/');

    // Agreed in person, to the words in his language: now a utility template may start the conversation.
    const opted = (await http.post(`/v1/parties/${p.id}/opt-in`).set(auth).send({ subject: 'self', channel: 'in_person' }).expect(201)).body;
    expect(opted.whatsappOptIn).toMatchObject({ status: 'in', channel: 'in_person' });
    await weigh(lot.id, '6.000');
    const [second] = await outFor(p.id);
    expect(second).toMatchObject({ purpose: 'confirm_weighing', category: 'utility', template: 'otto_confirm_weighing' });

    // He writes first: inside the window the next one is a free-form service message.
    await http.post('/v1/webhooks/whatsapp').send(text('911000000033', 'hello')).expect(200);
    await weigh(lot.id, '7.000');
    const [third] = await outFor(p.id);
    expect(third).toMatchObject({ purpose: 'confirm_weighing', category: 'service', template: null });

    // STOP ends it; the opt-in is gone and nothing business-started goes out again.
    await http.post('/v1/webhooks/whatsapp').send(text('911000000033', 'STOP')).expect(200);
    expect((await http.get(`/v1/parties/${p.id}`).set(auth)).body.whatsappOptIn.status).toBe('out');
  });

  it('gives every complaint a 90-day clock, puts it before the owner and chains the answer', async () => {
    const t = links.sign({ kind: 'account', partyId: 'pty_demo_manoj', workshopId: 'ws_demo' }, 30);
    const g = (await http.post(`/v1/account/grievances?t=${t}`).send({ text: 'My settlement is missing one lot.' }).expect(201)).body;
    const today = todayIst();
    expect(g).toMatchObject({ status: 'open', state: 'open', via: 'link', daysLeft: 90, overdue: false });
    expect(Date.parse(g.dueDate) - Date.parse(today)).toBe(90 * 86_400_000);

    const open = (await http.get('/v1/grievances?status=open').set(auth).expect(200)).body as { id: string; party: { name: string } }[];
    expect(open.find((x) => x.id === g.id)?.party.name).toBe('Manoj');
    const needsYou = (await http.get('/v1/agent/actions?status=pending').set(auth)).body as { title: string }[];
    expect(needsYou.some((a) => a.title === 'Manoj raised a complaint')).toBe(true);

    const answered = (await http.post(`/v1/grievances/${g.id}/answer`).set(auth).send({ answer: 'Added it. Please check the new settlement.' }).expect(201)).body;
    expect(answered).toMatchObject({ status: 'answered', state: 'answered', answeredLate: false });
    await http.post(`/v1/grievances/${g.id}/answer`).set(auth).send({ answer: 'Again' }).expect(400);
    expect((await outFor('pty_demo_manoj'))[0]!.purpose).toBe('grievance_answer');
    expect((await http.get(`/v1/account/grievances?t=${t}`).expect(200)).body[0].answer).toContain('Added it');

    // A complaint by WhatsApp becomes one too, and never confirms anything.
    await http.post('/v1/webhooks/whatsapp').send(text('911000000001', 'complaint: my receipt is wrong')).expect(200);
    const ravi = (await http.get('/v1/grievances?status=open').set(auth)).body as { party: { id: string }; via: string }[];
    expect(ravi.some((x) => x.party.id === 'pty_demo_ravi' && x.via === 'whatsapp')).toBe(true);
    expect((await http.get('/v1/events/verify').set(auth).expect(200)).body.ok).toBe(true);
  });

  it('keeps each voice note in the file store, with its SHA-256 on the message and in the chain', async () => {
    // Ravi has exactly one weighing waiting.
    const waiting = (await http.get('/v1/bench/ws_demo/waiting').expect(200)).body.filter((w: { party: { id: string } }) => w.party.id === 'pty_demo_ravi');
    for (const x of waiting) await http.post('/v1/demo/simulate-reply').send({ weighingId: x.weighingId, decision: 'ok' });
    const lot = (await http.post('/v1/lots').set(auth).send({ karigarId: 'pty_demo_ravi', item: 'Voice evidence ring', purityPpt: 916 }).expect(201)).body;
    const w = await weigh(lot.id, '9.000');

    heard.next = 'ശരി';
    await http.post('/v1/webhooks/whatsapp').send(voice('911000000001')).expect(200);
    const expected = createHash('sha256').update(Buffer.from('voice')).digest('hex');
    const [inbound] = await db.select().from(messages).where(and(eq(messages.partyId, 'pty_demo_ravi'), eq(messages.direction, 'in'), eq(messages.lotId, lot.id)));
    expect(inbound).toMatchObject({ mediaSha256: expected, mediaBytes: 5, weighingId: w.id, body: 'ശരി' });
    expect(inbound!.mediaKey).toMatch(/^ws_demo\/voice\//);
    const [ev] = await db.select().from(events).where(and(eq(events.type, 'voice.received'), eq(events.lotId, lot.id)));
    expect((ev!.payload as { data: { sha256: string } }).data.sha256).toBe(expected);

    const lotMessages = (await http.get(`/v1/lots/${lot.id}/messages`).set(auth).expect(200)).body;
    expect(lotMessages.voiceNotes).toHaveLength(1);
    expect(lotMessages.voiceNotes[0]).toMatchObject({ sha256: expected, transcript: 'ശരി', intent: 'ok', weighingId: w.id });
    expect(lotMessages.voiceNotes[0].readBack.body).toContain('9.000 g');
    expect(lotMessages.voiceNotes[0].audioUrl).toContain('/v1/files/ws_demo/voice/');
    // Only the tap locks: the weighing is still waiting.
    expect((await http.get(`/v1/weighings/${w.id}`).set(auth)).body.status).toBe('pending');

    // The cost meter prices in integer paise.
    expect(lotMessages.meter.service.count).toBeGreaterThan(0);
    const month = (await http.get('/v1/messages/meter').set(auth).expect(200)).body;
    expect(Number.isInteger(month.totalPaise) && Number.isInteger(month.totalWithGstPaise)).toBe(true);
    expect(month.rates.utilityPaisePer1000).toBe(11_500);
  });

  it('never deletes events, and keeps message logs at least a year, outside the sample workshop', async () => {
    const eventsService = app.get(EventsService);
    await db.insert(workshops).values({ id: 'ws_keep_test', name: 'Retention test' }).onConflictDoNothing();
    await db.transaction((tx) => eventsService.append(tx, 'ws_keep_test', { type: 'test.kept', data: {} }));
    await expect(db.execute(sql`delete from events where workshop_id = 'ws_keep_test'`)).rejects.toThrow();
    await expect(db.execute(sql`update events set type = 'x' where workshop_id = 'ws_keep_test'`)).rejects.toThrow();
    await db.insert(messages).values({ id: `msg_keep_${Date.now()}`, workshopId: 'ws_keep_test', direction: 'out', channel: 'simulated', body: 'kept', status: 'simulated' });
    await expect(db.execute(sql`delete from messages where workshop_id = 'ws_keep_test'`)).rejects.toThrow();
  });
});
