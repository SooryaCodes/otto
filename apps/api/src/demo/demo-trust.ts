import { createHash } from 'node:crypto';
import { NOTICE_VERSION, addDays, grievanceDueDate, guardianWords, optInWords, privacyNotice, type TextLang } from '@otto/domain';
import { eq, inArray } from 'drizzle-orm';
import { newId } from '../common/ids.js';
import type { Tx } from '../db/db.module.js';
import * as s from '../db/schema.js';
import type { EventsService } from '../events/events.service.js';
import type { LinksService } from '../links/links.js';
import { complaintAckText, guardianRequestText, readBackText } from '../messaging/texts.js';
import type { FileStore } from '../storage/storage.js';
import { trustId } from '../trust/ids.js';

/** A short two-note tone as a WAV file, standing in for a voice note in the sample workshop. Labelled a sample. */
export function sampleVoice(): Buffer {
  const rate = 8000;
  const samples = rate; // one second
  const data = Buffer.alloc(samples);
  for (let i = 0; i < samples; i += 1) {
    const hz = i < samples / 2 ? 440 : 523;
    data[i] = 128 + Math.round(60 * Math.sin((2 * Math.PI * hz * i) / rate));
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Rows that the trust batch adds to the sample workshop; removed before the people are. */
export async function wipeTrust(tx: Tx, workshopId: string) {
  await tx.delete(s.privacyAcks).where(eq(s.privacyAcks.workshopId, workshopId));
  await tx.delete(s.grievances).where(eq(s.grievances.workshopId, workshopId));
}

interface Deps {
  events: EventsService;
  links: LinksService;
  files: FileStore;
}

/**
 * The sample workshop's trust data: the notice read by every adult, WhatsApp opt-ins (Shafeeq has
 * none, so his messages go as a link only), Rahul under 18 with his guardian still to agree, an open
 * complaint from Biswajit, message rows for the cost meter, and one voice note kept as evidence.
 * Every name and number is a placeholder.
 */
export async function seedTrust(tx: Tx, d: Deps, w: string, workshopName: string) {
  const now = Date.now();
  const ago = (days: number) => new Date(now - days * 86_400_000);
  const people = await tx.select().from(s.parties).where(eq(s.parties.workshopId, w));

  // The notice, read when each was added (shown on the owner's phone).
  for (const p of people) {
    const n = privacyNotice(p.language as TextLang);
    await tx.insert(s.privacyAcks).values({ id: trustId('ack'), workshopId: w, partyId: p.id, kind: 'notice', subject: 'self', decision: 'read', version: n.version, lang: n.lang, text: n.text, textSha256: n.sha256, channel: 'in_person', createdAt: ago(30) });
    await tx.update(s.parties).set({ noticeVersion: NOTICE_VERSION, noticeAt: ago(30) }).where(eq(s.parties.id, p.id));
  }

  // WhatsApp opt-ins with the words shown, for the number each has now. Shafeeq has not agreed.
  const optIns: Record<string, 'in_person' | 'paper'> = { pty_demo_ravi: 'in_person', pty_demo_biswajit: 'paper', pty_demo_manoj: 'in_person', pty_demo_selvam: 'in_person', pty_demo_ruby: 'paper' };
  for (const p of people.filter((x) => optIns[x.id])) {
    const words = optInWords(p.language as TextLang, workshopName);
    const channel = optIns[p.id]!;
    await tx.insert(s.privacyAcks).values({ id: trustId('ack'), workshopId: w, partyId: p.id, kind: 'whatsapp', subject: 'self', decision: 'agreed', version: words.version, lang: words.lang, text: words.text, textSha256: words.sha256, channel, phone: p.whatsapp, createdAt: ago(30) });
    await tx.update(s.parties).set({ optInStatus: 'in', optInPhone: p.whatsapp, optInAt: ago(30), optInChannel: channel, optInVersion: words.version }).where(eq(s.parties.id, p.id));
    await d.events.append(tx, w, { type: 'whatsapp.opted_in', data: { partyId: p.id, subject: 'self', number: `****${(p.whatsapp ?? '').slice(-4)}`, version: words.version, sha256: words.sha256, channel } });
  }

  // Rahul is 17: nothing can be issued to him or confirmed by him until Tapan, his father, agrees.
  const rahul = 'pty_demo_rahul';
  await tx.insert(s.parties).values({
    id: rahul,
    workshopId: w,
    name: 'Rahul',
    type: 'karigar',
    language: 'bn',
    whatsapp: '+911000000008',
    wastageBp: 50,
    labourPaisePerGram: 0,
    under18: true,
    guardianName: 'Tapan',
    guardianWhatsapp: '+911000000007',
    guardianStatus: 'pending',
  });
  await d.events.append(tx, w, { type: 'party.added', data: { partyId: rahul, name: 'Rahul', type: 'karigar', whatsapp: '+911000000008', under18: true, guardian: { name: 'Tapan', whatsapp: '+911000000007' }, by: 'usr_demo_owner' } });
  const gWords = guardianWords('bn', 'Rahul', workshopName);
  const gLink = d.links.guardianUrl(d.links.sign({ kind: 'guardian', partyId: rahul, workshopId: w }, 30));
  await tx.insert(s.messages).values({ id: newId('msg'), workshopId: w, partyId: rahul, direction: 'out', channel: 'whatsapp', body: guardianRequestText('bn', gWords.text, gLink), status: 'withheld', purpose: 'guardian_consent', recipient: 'guardian' });
  await d.events.append(tx, w, { type: 'guardian.requested', data: { partyId: rahul, guardian: 'Tapan', number: '****0007', route: 'link_only', version: gWords.version, sha256: gWords.sha256 } });
  const alertId = newId('act');
  await tx.insert(s.agentActions).values({
    id: alertId,
    workshopId: w,
    kind: 'alert',
    partyId: rahul,
    title: "Rahul's guardian cannot be reached on WhatsApp",
    body: `Otto did not send the guardian's consent request. Give Tapan this link in person or on a call: ${gLink}`,
    reason: 'Tapan has not agreed to WhatsApp messages from the workshop',
    data: { key: `withheld:${rahul}:guardian:guardian_consent`, purpose: 'guardian_consent', link: gLink, recipient: 'guardian' },
    source: 'rule',
  });
  await d.events.append(tx, w, { type: 'agent.drafted', data: { actionId: alertId, kind: 'alert', title: 'Guardian not reachable on WhatsApp', source: 'rule', model: null } });

  // Messages for the cost meter: each weighing's confirm request (a template, or withheld for Shafeeq), a receipt after each lock.
  const ws = await tx.select({ w: s.weighings, lot: s.lots }).from(s.weighings).innerJoin(s.lots, eq(s.lots.id, s.weighings.lotId)).where(eq(s.weighings.workshopId, w));
  for (const { w: wg, lot } of ws) {
    const party = people.find((p) => p.id === lot.karigarId);
    if (!party) continue;
    const opted = !!optIns[party.id];
    await tx.insert(s.messages).values({ id: newId('msg'), workshopId: w, partyId: party.id, weighingId: wg.id, lotId: lot.id, direction: 'out', channel: opted ? 'simulated' : 'whatsapp', body: `Confirm request for ${lot.item}`, status: opted ? 'simulated' : 'withheld', category: opted ? 'utility' : null, purpose: 'confirm_weighing', template: opted ? 'otto_confirm_weighing' : null });
    if (wg.status === 'locked' && party.type === 'karigar') {
      await tx.insert(s.messages).values({ id: newId('msg'), workshopId: w, partyId: party.id, weighingId: wg.id, lotId: lot.id, direction: 'out', channel: 'simulated', body: `Receipt for ${lot.item}`, status: 'simulated', category: 'service', purpose: 'receipt' });
    }
    if (!opted && wg.status === 'pending') {
      const link = d.links.confirmUrl(d.links.sign({ kind: 'confirm', partyId: party.id, weighingId: wg.id, workshopId: w }, 7));
      const id = newId('act');
      await tx.insert(s.agentActions).values({
        id,
        workshopId: w,
        kind: 'alert',
        lotId: lot.id,
        partyId: party.id,
        title: `${party.name} cannot be reached on WhatsApp`,
        body: `Otto did not send the weight to confirm. Give ${party.name} this link in person or on a call: ${link}`,
        reason: `${party.name} has not agreed to WhatsApp messages from the workshop`,
        data: { key: `withheld:${wg.id}:self:confirm_weighing`, purpose: 'confirm_weighing', link, recipient: 'self' },
        source: 'rule',
      });
      await d.events.append(tx, w, { type: 'agent.drafted', lotId: lot.id, data: { actionId: id, kind: 'alert', title: 'Not reachable on WhatsApp', source: 'rule', model: null } });
    }
  }

  // A voice note from Ravi on lot L2, kept as evidence, read back with buttons; his tap locked it.
  const voice = sampleVoice();
  const sha256 = createHash('sha256').update(voice).digest('hex');
  const key = `${w}/voice/sample-ravi-l2.wav`;
  await d.files.put(key, voice, 'audio/wav', { replace: true });
  const heard = 'ശരി, 50.120 ശരിയാണ്';
  const inId = newId('msg');
  await tx.insert(s.messages).values({ id: inId, workshopId: w, partyId: 'pty_demo_ravi', weighingId: 'wgh_demo_2', lotId: 'lot_demo_2', direction: 'in', channel: 'simulated', body: heard, status: 'received', mediaKey: key, mediaSha256: sha256, mediaMime: 'audio/wav', mediaBytes: voice.length });
  await d.events.append(tx, w, { type: 'voice.received', lotId: 'lot_demo_2', data: { messageId: inId, partyId: 'pty_demo_ravi', weighingId: 'wgh_demo_2', sha256, bytes: voice.length, mime: 'audio/wav', transcript: heard, model: 'simulated', simulated: true } });
  await tx.insert(s.messages).values({ id: newId('msg'), workshopId: w, partyId: 'pty_demo_ravi', weighingId: 'wgh_demo_2', lotId: 'lot_demo_2', direction: 'out', channel: 'simulated', body: readBackText('ml', heard, 'ok', '50.120', 'Stone-set bangles'), status: 'simulated', category: 'service', purpose: 'read_back', inReplyTo: inId });
  await tx.update(s.parties).set({ lastInboundAt: new Date() }).where(eq(s.parties.id, 'pty_demo_ravi'));

  // Biswajit's complaint, raised by WhatsApp ten days ago; the workshop must answer within 90 days.
  const raisedOn = addDays(new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10), -10);
  const gid = trustId('grv');
  const text = 'complaint: my scrap from the last lot is not in my account';
  const dueDate = grievanceDueDate(raisedOn);
  await tx.insert(s.grievances).values({ id: gid, workshopId: w, partyId: 'pty_demo_biswajit', lotId: 'lot_demo_1', text, via: 'whatsapp', dueDate, createdAt: ago(10) });
  await d.events.append(tx, w, { type: 'grievance.raised', lotId: 'lot_demo_1', data: { grievanceId: gid, partyId: 'pty_demo_biswajit', via: 'whatsapp', dueDate, text } });
  await tx.insert(s.messages).values({ id: newId('msg'), workshopId: w, partyId: 'pty_demo_biswajit', lotId: 'lot_demo_1', direction: 'out', channel: 'simulated', body: complaintAckText('bn', workshopName, dueDate), status: 'simulated', category: 'service', purpose: 'complaint_ack' });
  const gAlert = newId('act');
  await tx.insert(s.agentActions).values({ id: gAlert, workshopId: w, kind: 'alert', lotId: 'lot_demo_1', partyId: 'pty_demo_biswajit', title: 'Biswajit raised a complaint', body: `"${text}" Answer by ${dueDate}.`, reason: 'A complaint must be answered within 90 days', data: { key: `grievance:${gid}`, grievanceId: gid }, source: 'rule' });
  await d.events.append(tx, w, { type: 'agent.drafted', lotId: 'lot_demo_1', data: { actionId: gAlert, kind: 'alert', title: 'Biswajit raised a complaint', source: 'rule', model: null } });
}

/** The guardian page for the sample minor, for GET /demo/links. */
export async function sampleGuardianLink(tx: Pick<Tx, 'select'>, links: LinksService, w: string): Promise<string | null> {
  const [p] = await tx.select({ id: s.parties.id }).from(s.parties).where(inArray(s.parties.id, ['pty_demo_rahul']));
  return p ? links.guardianUrl(links.sign({ kind: 'guardian', partyId: p.id, workshopId: w }, 30)) : null;
}
