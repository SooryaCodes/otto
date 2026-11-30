import { describe, expect, it } from 'vitest';
import { type CheckContext, type WeighingCandidate, checkWeighing } from '../src/checker.js';

const now = new Date('2026-12-08T10:15:00Z');

function candidate(over: Partial<WeighingCandidate> = {}): WeighingCandidate {
  return {
    direction: 'issue',
    phoneReading: '62.000',
    cloudReading: '62.000 g',
    photoHash: 'a'.repeat(64),
    capturedAt: new Date('2026-12-08T10:14:30Z'),
    ...over,
  };
}

function ctx(over: Partial<CheckContext> = {}): CheckContext {
  return { now, isPhotoSeen: () => false, ...over };
}

const codes = (r: ReturnType<typeof checkWeighing>) => r.findings.map((f) => f.code);

describe('checkWeighing', () => {
  it('accepts two agreeing readings of a fresh photo', () => {
    const r = checkWeighing(candidate(), ctx());
    expect(r).toEqual({ ok: true, weightMg: 62_000, findings: [] });
  });

  it('blocks when the two readings disagree by even one milligram', () => {
    const r = checkWeighing(candidate({ cloudReading: '62.001' }), ctx());
    expect(r.ok).toBe(false);
    expect(r.weightMg).toBeUndefined();
    expect(codes(r)).toEqual(['READINGS_DISAGREE']);
  });

  it('blocks a 6 read as an 8 (a classic seven-segment misread)', () => {
    const r = checkWeighing(candidate({ phoneReading: '68.000' }), ctx());
    expect(codes(r)).toContain('READINGS_DISAGREE');
  });

  it('blocks a reused photo', () => {
    const r = checkWeighing(candidate(), ctx({ isPhotoSeen: () => true }));
    expect(codes(r)).toContain('PHOTO_REUSED');
  });

  it('blocks a stale photo and a photo from the future', () => {
    expect(codes(checkWeighing(candidate({ capturedAt: new Date('2026-12-08T09:00:00Z') }), ctx()))).toContain('PHOTO_STALE');
    expect(codes(checkWeighing(candidate({ capturedAt: new Date('2026-12-08T10:30:00Z') }), ctx()))).toContain('PHOTO_FROM_FUTURE');
  });

  it('blocks a single reading by default', () => {
    const r = checkWeighing(candidate({ phoneReading: null }), ctx());
    expect(r.ok).toBe(false);
    expect(codes(r)).toEqual(['READING_MISSING']);
  });

  it('allows a single reading with a warning when the source has no phone reading', () => {
    const r = checkWeighing(candidate({ phoneReading: null }), ctx({ allowSingleReading: true }));
    expect(r.ok).toBe(true);
    expect(r.weightMg).toBe(62_000);
    expect(codes(r)).toEqual(['SINGLE_READING']);
  });

  it('blocks when both readings are missing', () => {
    const r = checkWeighing(candidate({ phoneReading: null, cloudReading: null }), ctx({ allowSingleReading: true }));
    expect(codes(r)).toEqual(['READING_MISSING']);
  });

  it('blocks unreadable text from either reader', () => {
    const r = checkWeighing(candidate({ phoneReading: 'Err', cloudReading: '62.00' }), ctx());
    expect(codes(r)).toEqual(['PHONE_READING_UNREADABLE', 'CLOUD_READING_UNREADABLE']);
  });

  it('blocks zero and over-capacity weights', () => {
    expect(codes(checkWeighing(candidate({ phoneReading: '0.000', cloudReading: '0.000' }), ctx()))).toContain('ZERO_WEIGHT');
    const big = checkWeighing(candidate({ phoneReading: '7000.000', cloudReading: '7000.000' }), ctx());
    expect(codes(big)).toContain('OVER_CAPACITY');
  });

  it('blocks a return heavier than what was issued plus tolerance', () => {
    const lot = { status: 'open' as const, issuedMg: 62_000, returnedMg: 0, returnToleranceMg: 50 };
    const ok = checkWeighing(candidate({ direction: 'return', phoneReading: '62.050', cloudReading: '62.050' }), ctx({ lot }));
    expect(ok.ok).toBe(true);
    const tooMuch = checkWeighing(candidate({ direction: 'return', phoneReading: '62.051', cloudReading: '62.051' }), ctx({ lot }));
    expect(codes(tooMuch)).toEqual(['RETURN_EXCEEDS_ISSUED']);
  });

  it('blocks a return on a lot with nothing issued, and any step on a closed lot', () => {
    const empty = { status: 'open' as const, issuedMg: 0, returnedMg: 0, returnToleranceMg: 0 };
    expect(codes(checkWeighing(candidate({ direction: 'return' }), ctx({ lot: empty })))).toContain('WRONG_STEP');
    const closed = { status: 'closed' as const, issuedMg: 62_000, returnedMg: 62_000, returnToleranceMg: 0 };
    expect(codes(checkWeighing(candidate(), ctx({ lot: closed })))).toContain('LOT_CLOSED');
  });

  it('warns, but does not block, when another scale differs by more than the usual gap', () => {
    const r = checkWeighing(
      candidate({ direction: 'deliver', phoneReading: '511.150', cloudReading: '511.150' }),
      ctx({ expected: { weightMg: 512_400, scaleGapMg: 300 } }),
    );
    expect(r.ok).toBe(true);
    expect(codes(r)).toEqual(['OUTSIDE_SCALE_GAP']);
  });

  it('reads a two-decimal pocket scale', () => {
    const r = checkWeighing(candidate({ phoneReading: '12.34', cloudReading: '12.34 g' }), ctx({ scale: { decimals: 2, capacityMg: 500_000 } }));
    expect(r).toEqual({ ok: true, weightMg: 12_340, findings: [] });
  });

  it('flags a return tested below the touch given out (warn, not block)', () => {
    const lot = { status: 'open' as const, issuedMg: 40_000, returnedMg: 0, returnToleranceMg: 50 };
    const r = checkWeighing(candidate({ direction: 'return', phoneReading: '39.700', cloudReading: '39.700' }), ctx({ lot, touch: { issueBp: 9170, returnBp: 9120, toleranceBp: 40 } }));
    expect(r.ok).toBe(true);
    expect(r.findings).toEqual([expect.objectContaining({ code: 'TOUCH_BELOW_ISSUE', severity: 'warn' })]);
    const within = checkWeighing(candidate({ direction: 'return', phoneReading: '39.700', cloudReading: '39.700' }), ctx({ lot, touch: { issueBp: 9170, returnBp: 9140, toleranceBp: 40 } }));
    expect(within.findings).toEqual([]);
  });

  it('measures a stone-set return by its net gold, not its gross', () => {
    const lot = { status: 'open' as const, issuedMg: 50_120, returnedMg: 0, returnToleranceMg: 50 };
    const gross = candidate({ direction: 'return', phoneReading: '51.100', cloudReading: '51.100' });
    expect(codes(checkWeighing(gross, ctx({ lot })))).toContain('RETURN_EXCEEDS_ISSUED');
    expect(checkWeighing({ ...gross, stoneMg: 1_500 }, ctx({ lot, stones: { issuedMg: 1_500, returnedMg: 0 } }))).toEqual({ ok: true, weightMg: 51_100, findings: [] });
  });

  it('blocks stones heavier than the piece and warns on more stones than were given', () => {
    const lot = { status: 'open' as const, issuedMg: 50_120, returnedMg: 0, returnToleranceMg: 50 };
    const gross = candidate({ direction: 'return', phoneReading: '2.000', cloudReading: '2.000' });
    expect(codes(checkWeighing({ ...gross, stoneMg: 2_000 }, ctx({ lot })))).toContain('STONES_EXCEED_GROSS');
    const more = checkWeighing({ ...gross, stoneMg: 1_000 }, ctx({ lot, stones: { issuedMg: 1_500, returnedMg: 800 } }));
    expect(more.ok).toBe(true);
    expect(codes(more)).toEqual(['STONES_EXCEED_ISSUED']);
  });
});
