/**
 * When the numbers differ: the ladder a dispute climbs, and what the workshop may do at each step.
 * The usual gap between the two scales (or two touch tests) first, then a third scale both named
 * (a weight), or a melt and fire assay at a centre both named (a touch), then a neutral person both
 * named. A dispute only moves forward. Closing is always a person's decision, and closing never
 * changes or locks the disputed weighing: what both agreed is a new weighing he confirms.
 */

/** Every stage in order. `closed` is not a step on the ladder; it ends it. */
export const DISPUTE_STAGES = ['scale_gap', 'third_scale', 'assay', 'neutral_person'] as const;

export type DisputeStep = (typeof DISPUTE_STAGES)[number];
export type DisputeStage = DisputeStep | 'closed';
export type DisputeKind = 'weight' | 'touch';

/** The steps that settle each kind. A weight goes to a third scale; a touch goes to an assay. */
const LADDER: Record<DisputeKind, readonly DisputeStep[]> = {
  weight: ['scale_gap', 'third_scale', 'neutral_person'],
  touch: ['scale_gap', 'assay', 'neutral_person'],
};

/**
 * The steps a screen shows for this dispute, in order. A dispute that was taken to a step outside
 * its kind's ladder (a weight sent for assay, say) shows that step too, where it falls.
 */
export function disputeLadder(kind: DisputeKind, reached: readonly DisputeStage[] = []): DisputeStep[] {
  return DISPUTE_STAGES.filter((s) => LADDER[kind].includes(s) || reached.includes(s));
}

/** Forward only, and never out of a closed dispute. */
export function canAdvanceDispute(from: DisputeStage, to: DisputeStep): boolean {
  if (from === 'closed') return false;
  return DISPUTE_STAGES.indexOf(to) > DISPUTE_STAGES.indexOf(from);
}

/** The usual next step for this kind, or null at the last one. */
export function nextDisputeStage(stage: DisputeStage, kind: DisputeKind): DisputeStep | null {
  if (stage === 'closed') return null;
  return LADDER[kind].find((s) => canAdvanceDispute(stage, s)) ?? DISPUTE_STAGES.find((s) => canAdvanceDispute(stage, s)) ?? null;
}

export interface DisputeActions {
  /** The step the workshop would usually move to next, or null. */
  next: DisputeStep | null;
  /** Every step it may move to from here, in order. Moving to `assay` needs the centre both named. */
  advance: DisputeStep[];
  /** The assay result can be written only at the assay step. */
  recordAssay: boolean;
  /** Close with an outcome, and with what both agreed (a weight, a touch, or both). */
  close: boolean;
  /** The one action a screen leads with. */
  primary: 'advance' | 'assay' | 'close' | null;
}

/**
 * What the workshop may do now. At the scale gap the usual move is up the ladder; at a third scale
 * or with the neutral person, what both now accept closes it; at an assay, the result comes first,
 * then the close at that touch.
 */
export function disputeActions(d: { stage: DisputeStage; kind: DisputeKind; assayRecorded: boolean }): DisputeActions {
  if (d.stage === 'closed') return { next: null, advance: [], recordAssay: false, close: false, primary: null };
  const next = nextDisputeStage(d.stage, d.kind);
  const advance = DISPUTE_STAGES.filter((s) => canAdvanceDispute(d.stage, s));
  const recordAssay = d.stage === 'assay';
  const primary = d.stage === 'scale_gap' && next ? 'advance' : recordAssay && !d.assayRecorded ? 'assay' : 'close';
  return { next, advance, recordAssay, close: true, primary };
}
