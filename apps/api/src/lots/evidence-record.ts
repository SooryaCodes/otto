import { createHash } from 'node:crypto';
import { canonicalJson } from '@otto/domain';
import type { EventsService, StoredEvent } from '../events/events.service.js';
import type { LotsService } from './lots.js';

/**
 * The evidence file for a lot, shared by the JSON download and the PDF, so both always carry
 * the same record and the same SHA-256.
 */

/** SHA-256 of a value written as RFC 8785 canonical JSON: what anyone can recompute. */
export function canonicalSha256(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex');
}

/** Round-trip through JSON so the hashed record is exactly what a file contains. */
function asJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const eventFacts = (events: StoredEvent[]) => events.map((e) => ({ seq: e.seq, prevHash: e.prevHash, hash: e.hash, payload: e.payload }));

export const EVIDENCE_HOW_TO = {
  howToCheck: 'SHA-256 of the "record" field written as RFC 8785 canonical JSON (sorted keys, no spaces) must equal recordSha256.',
  eventHashes: 'Each event hash is SHA-256 of canonical JSON {prevHash, seq, payload}; each event carries the hash of the event before it.',
  photos: 'Each weighing carries the SHA-256 of its scale photo as taken (photoSha256).',
};

export const EVIDENCE_PRODUCED_FROM = 'Otto: entries made in the Otto app or on WhatsApp, stored in a PostgreSQL database on the Otto server, exported by the server.';

export const EVIDENCE_CERTIFICATE_NOTE =
  'Bharatiya Sakshya Adhiniyam 2023, section 63(4): a certificate for electronic evidence must state the hash value and the algorithm. This file gives both. The certificate itself is signed by the person in charge of the system and an expert; a lawyer should prepare it.';

async function integrity(events: EventsService, workshopId: string, recordSha256: string) {
  const chain = await events.chain(workshopId);
  const head = chain.at(-1);
  const verify = await events.verify(workshopId);
  return {
    algorithm: 'SHA-256' as const,
    recordSha256,
    ...EVIDENCE_HOW_TO,
    workshopChain: { length: chain.length, headSeq: head?.seq ?? 0, headHash: head?.hash ?? null, verify },
  };
}

export async function lotEvidenceFile(lotsService: LotsService, events: EventsService, workshopId: string, lotId: string) {
  const lot = await lotsService.get(workshopId, lotId);
  const rows = await lotsService.weighingFacts(lotId);
  const { events: lotEvents } = await events.forLot(workshopId, lotId);
  const record = asJson({
    lot: { id: lot.id, ref: lot.ref, item: lot.item, karigar: lot.karigar, purityPpt: lot.purityPpt, status: lot.status, issued: lot.issued, returned: lot.returned, loss: lot.loss, metal: lot.metal, itemType: lot.itemType, touch: lot.touch, stones: lot.stones, fine: lot.fine },
    weighings: rows,
    events: eventFacts(lotEvents),
  }) as Record<string, unknown>;
  return {
    format: 'otto-evidence/1',
    generatedAt: new Date().toISOString(),
    record,
    integrity: await integrity(events, workshopId, canonicalSha256(record)),
    producedFrom: EVIDENCE_PRODUCED_FROM,
    certificate: EVIDENCE_CERTIFICATE_NOTE,
  };
}

/** A karigar's whole account with this workshop: every lot, its weighings and its events. */
export async function partyEvidenceFile(lotsService: LotsService, events: EventsService, workshopId: string, party: { id: string; name: string; type: string }) {
  const lots = await lotsService.list(workshopId, { karigarId: party.id });
  lots.sort((a, b) => a.ref.localeCompare(b.ref, 'en', { numeric: true }));
  const all = await events.chain(workshopId);
  const lotIds = new Set(lots.map((l) => l.id));
  const weighings = [];
  for (const l of lots) weighings.push(...(await lotsService.weighingFacts(l.id)).map((w) => ({ lotId: l.id, ...w })));
  const record = asJson({
    party: { id: party.id, name: party.name, type: party.type },
    lots: lots.map((l) => ({ id: l.id, ref: l.ref, item: l.item, metal: l.metal, itemType: l.itemType, purityPpt: l.purityPpt, status: l.status, issued: l.issued, returned: l.returned, loss: l.loss, touch: l.touch, stones: l.stones, fine: l.fine })),
    weighings,
    events: eventFacts(all.filter((e) => e.lotId != null && lotIds.has(e.lotId))),
  }) as Record<string, unknown>;
  return {
    format: 'otto-evidence/1',
    generatedAt: new Date().toISOString(),
    record,
    integrity: await integrity(events, workshopId, canonicalSha256(record)),
    producedFrom: EVIDENCE_PRODUCED_FROM,
    certificate: EVIDENCE_CERTIFICATE_NOTE,
  };
}

export type EvidenceFile = Awaited<ReturnType<typeof lotEvidenceFile>>;
