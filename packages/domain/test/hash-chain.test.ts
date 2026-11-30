import { describe, expect, it } from 'vitest';
import { type ChainedEvent, GENESIS_HASH, appendEvent, canonicalJson, verifyChain } from '../src/hash-chain.js';

function build(payloads: unknown[]): ChainedEvent[] {
  const chain: ChainedEvent[] = [];
  for (const p of payloads) chain.push(appendEvent(chain, p));
  return chain;
}

describe('hash chain', () => {
  const payloads = [
    { type: 'weighing.captured', lotId: 'L17', weight: '62.000' },
    { type: 'weighing.confirmed', lotId: 'L17', by: 'karigar', via: 'whatsapp' },
    { type: 'weighing.locked', lotId: 'L17' },
  ];

  it('starts from the genesis hash and links each event to the one before', () => {
    const chain = build(payloads);
    expect(chain[0]?.prevHash).toBe(GENESIS_HASH);
    expect(chain[1]?.prevHash).toBe(chain[0]?.hash);
    expect(chain[2]?.seq).toBe(3);
    expect(verifyChain(chain)).toEqual({ ok: true, length: 3 });
  });

  it('detects a changed payload and says where', () => {
    const chain = build(payloads);
    const tampered = chain.map((e) => (e.seq === 2 ? { ...e, payload: { ...(e.payload as object), by: 'owner' } } : e));
    expect(verifyChain(tampered)).toEqual({ ok: false, brokenAtSeq: 2, reason: 'payload was changed' });
  });

  it('detects a deleted event', () => {
    const chain = build(payloads);
    const gap = [chain[0]!, chain[2]!];
    expect(verifyChain(gap)).toMatchObject({ ok: false, brokenAtSeq: 3 });
  });

  it('hashes the same payload the same way whatever the key order', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
    const one = appendEvent([], { a: 1, b: 2 });
    const two = appendEvent([], { b: 2, a: 1 });
    expect(one.hash).toBe(two.hash);
  });

  it('verifies an empty chain', () => {
    expect(verifyChain([])).toEqual({ ok: true, length: 0 });
  });
});
