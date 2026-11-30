import { type CheckFinding, averageTouch, fineFromTouch, formatCarats, formatTouch, formatWeight, judgeTouch } from '@otto/domain';
import type { DbOrTx } from '../db/db.module.js';
import { agentActions } from '../db/schema.js';
import { newId } from '../common/ids.js';
import type { EventsService } from '../events/events.service.js';

/** The fields of a weighing row that touch and stones need. */
export interface TouchRow {
  direction: 'issue' | 'return' | 'deliver' | 'metal_in';
  kind: 'piece' | 'scrap' | 'metal';
  weightMg: number | null;
  touchBp: number | null;
  stoneCount: number | null;
  stoneMg: number | null;
  slipKey: string | null;
}

/** Gold in a weighing: a returned piece without its stones, anything else as weighed. */
export function goldMg(w: Pick<TouchRow, 'direction' | 'kind' | 'weightMg' | 'stoneMg'>): number | null {
  if (w.weightMg == null) return null;
  return w.direction === 'return' && w.kind === 'piece' ? w.weightMg - (w.stoneMg ?? 0) : w.weightMg;
}

/**
 * Touch, stones, net and fine for one weighing, as the API shows them.
 * `touch.measured` is false when the weighing had no test and counts at the lot's touch.
 */
export function weighingExtras(w: TouchRow, lotTouchBp: number, slipUrl: string | null) {
  const touchBp = w.touchBp ?? lotTouchBp;
  const stones =
    w.stoneMg != null || w.stoneCount != null
      ? { count: w.stoneCount, weight: formatWeight(w.stoneMg ?? 0), carats: formatCarats(w.stoneMg ?? 0), mg: w.stoneMg ?? 0 }
      : null;
  const gold = goldMg(w);
  return {
    touch: { value: formatTouch(touchBp), bp: touchBp, measured: w.touchBp != null, slipUrl },
    stones,
    /** Gross weight of a returned piece with stones in it; for anything else, the weight. */
    gross: w.weightMg == null ? null : formatWeight(w.weightMg),
    net: gold == null ? null : formatWeight(gold),
    fine: gold == null ? null : formatWeight(fineFromTouch(gold, touchBp)),
  };
}

export type TouchCheck = { issued: string; returned: string | null; tolerance: string; verdict: ReturnType<typeof judgeTouch> | null };

/**
 * The lot's touch check: the touch given out (weight-weighted over issues) against the lowest
 * touch tested on a returned piece. Only weighings that passed the Checker count.
 */
export function touchCheck(rows: readonly (TouchRow & { status: string })[], lotTouchBp: number, toleranceBp: number): TouchCheck | null {
  const live = rows.filter((r) => r.status === 'pending' || r.status === 'locked' || r.status === 'disputed');
  const issueBp = averageTouch(live.filter((r) => r.direction === 'issue' && r.weightMg != null).map((r) => ({ weightMg: r.weightMg!, touchBp: r.touchBp ?? lotTouchBp })));
  if (issueBp == null) return null;
  const tested = live.filter((r) => r.direction === 'return' && r.kind === 'piece' && r.touchBp != null).map((r) => r.touchBp!);
  if (!tested.length) return { issued: formatTouch(issueBp), returned: null, tolerance: formatTouch(toleranceBp), verdict: null };
  const lowest = Math.min(...tested);
  return { issued: formatTouch(issueBp), returned: formatTouch(lowest), tolerance: formatTouch(toleranceBp), verdict: judgeTouch(issueBp, lowest, toleranceBp) };
}

/**
 * A return flagged for touch goes to the owner as a "needs you" item, in the same transaction as
 * the weighing, so the flag and the alert are never apart. Nothing is sent to anyone.
 */
export async function draftTouchAlert(
  tx: DbOrTx,
  events: EventsService,
  workshopId: string,
  a: { weighingId: string; lotId: string; lotRef: string; partyId: string; partyName: string; finding: CheckFinding; issued: string; returned: string; tolerance: string },
) {
  const id = newId('act');
  const title = `Touch short on ${a.lotRef}: ${a.returned} back against ${a.issued} given`;
  await tx.insert(agentActions).values({
    id,
    workshopId,
    kind: 'alert',
    lotId: a.lotId,
    partyId: a.partyId,
    title,
    body: `${a.partyName}'s return tested ${a.returned}, below the ${a.issued} given out by more than the agreed ${a.tolerance}. Ask for a second test, or send a sample for melt and fire assay at the centre you both named.`,
    reason: a.finding.message,
    data: { key: `touch:${a.weighingId}`, weighingId: a.weighingId, issued: a.issued, returned: a.returned, tolerance: a.tolerance },
    status: 'pending',
    source: 'rule',
  });
  await events.append(tx, workshopId, { type: 'agent.drafted', lotId: a.lotId, data: { actionId: id, kind: 'alert', title, source: 'rule', model: null } });
  return id;
}
