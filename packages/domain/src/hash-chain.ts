/**
 * Every state change in Otto is an event. Each event's hash covers its payload and the
 * hash of the event before it, so changing any past event breaks every hash after it.
 */
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import canonicalize from 'canonicalize';

export const GENESIS_HASH = '0'.repeat(64);

export interface ChainedEvent {
  seq: number;
  prevHash: string;
  hash: string;
  payload: unknown;
}

/** Canonical JSON (RFC 8785): sorted keys, no whitespace, so the same payload always hashes the same. */
export function canonicalJson(value: unknown): string {
  const text = canonicalize(value);
  if (text === undefined) throw new TypeError('Value cannot be serialised to canonical JSON');
  return text;
}

export function eventHash(prevHash: string, seq: number, payload: unknown): string {
  return bytesToHex(sha256(utf8ToBytes(canonicalJson({ prevHash, seq, payload }))));
}

export function appendEvent(chain: readonly ChainedEvent[], payload: unknown): ChainedEvent {
  const last = chain.at(-1);
  const seq = last ? last.seq + 1 : 1;
  const prevHash = last ? last.hash : GENESIS_HASH;
  return { seq, prevHash, hash: eventHash(prevHash, seq, payload), payload };
}

export type VerifyResult = { ok: true; length: number } | { ok: false; brokenAtSeq: number; reason: string };

export function verifyChain(chain: readonly ChainedEvent[]): VerifyResult {
  let expectedPrev = GENESIS_HASH;
  let expectedSeq = 1;
  for (const event of chain) {
    if (event.seq !== expectedSeq) return { ok: false, brokenAtSeq: event.seq, reason: 'sequence gap' };
    if (event.prevHash !== expectedPrev) return { ok: false, brokenAtSeq: event.seq, reason: 'previous hash does not match' };
    if (eventHash(event.prevHash, event.seq, event.payload) !== event.hash) {
      return { ok: false, brokenAtSeq: event.seq, reason: 'payload was changed' };
    }
    expectedPrev = event.hash;
    expectedSeq += 1;
  }
  return { ok: true, length: chain.length };
}
