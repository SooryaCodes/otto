import { describe, expect, it } from 'vitest';
import { canAdvanceDispute, disputeActions, disputeLadder, nextDisputeStage } from '../src/disputes.js';

describe('dispute ladder', () => {
  it('takes a weight to a third scale and a touch to an assay', () => {
    expect(disputeLadder('weight')).toEqual(['scale_gap', 'third_scale', 'neutral_person']);
    expect(disputeLadder('touch')).toEqual(['scale_gap', 'assay', 'neutral_person']);
    expect(nextDisputeStage('scale_gap', 'weight')).toBe('third_scale');
    expect(nextDisputeStage('scale_gap', 'touch')).toBe('assay');
    expect(nextDisputeStage('third_scale', 'weight')).toBe('neutral_person');
    expect(nextDisputeStage('neutral_person', 'touch')).toBeNull();
    expect(nextDisputeStage('closed', 'weight')).toBeNull();
  });

  it('shows a step outside its kind once the dispute reached it', () => {
    expect(disputeLadder('weight', ['assay'])).toEqual(['scale_gap', 'third_scale', 'assay', 'neutral_person']);
  });

  it('only moves forward, and never out of a closed dispute', () => {
    expect(canAdvanceDispute('scale_gap', 'neutral_person')).toBe(true);
    expect(canAdvanceDispute('assay', 'third_scale')).toBe(false);
    expect(canAdvanceDispute('assay', 'assay')).toBe(false);
    expect(canAdvanceDispute('closed', 'neutral_person')).toBe(false);
  });
});

describe('dispute actions', () => {
  it('leads with moving up at the scale gap', () => {
    expect(disputeActions({ stage: 'scale_gap', kind: 'weight', assayRecorded: false })).toEqual({
      next: 'third_scale',
      advance: ['third_scale', 'assay', 'neutral_person'],
      recordAssay: false,
      close: true,
      primary: 'advance',
    });
  });

  it('asks for the assay result first, then the close', () => {
    expect(disputeActions({ stage: 'assay', kind: 'touch', assayRecorded: false })).toMatchObject({ primary: 'assay', recordAssay: true, next: 'neutral_person' });
    expect(disputeActions({ stage: 'assay', kind: 'touch', assayRecorded: true })).toMatchObject({ primary: 'close', recordAssay: true });
  });

  it('leads with the close at the third scale and with the neutral person', () => {
    expect(disputeActions({ stage: 'third_scale', kind: 'weight', assayRecorded: false })).toMatchObject({ primary: 'close', advance: ['assay', 'neutral_person'] });
    expect(disputeActions({ stage: 'neutral_person', kind: 'weight', assayRecorded: false })).toMatchObject({ primary: 'close', next: null, advance: [] });
  });

  it('allows nothing once closed', () => {
    expect(disputeActions({ stage: 'closed', kind: 'touch', assayRecorded: true })).toEqual({ next: null, advance: [], recordAssay: false, close: false, primary: null });
  });
});
