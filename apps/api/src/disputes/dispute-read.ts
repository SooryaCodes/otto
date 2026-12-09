import { formatTouch, formatWeight } from '@otto/domain';
import { inArray, or } from 'drizzle-orm';
import type { DbOrTx } from '../db/db.module.js';
import { disputes, weighings } from '../db/schema.js';

type DisputeRow = typeof disputes.$inferSelect;
type WeighingRow = typeof weighings.$inferSelect;

/** A disputed weighing as the karigar sees it: the step it is at, and the agreed entry if one waits. */
export interface KarigarDispute {
  id: string;
  kind: DisputeRow['kind'];
  stage: DisputeRow['stage'];
  assayCentre: string | null;
  closedAt: Date | null;
  correction: null | { id: string; weight: string | null; touch: string | null; status: WeighingRow['status']; confirmUrl: string | null };
}

/** On an agreed entry: the dispute it closed and the reading it stands in for. */
export interface CorrectionOf {
  disputeId: string;
  weighingId: string;
  weight: string | null;
  touch: string | null;
}

/**
 * For a set of weighings: the dispute on each disputed one (with its agreed entry), and for each
 * agreed entry the reading it replaced. `confirmUrl` signs a link for an agreed entry still waiting.
 */
export async function disputeFacts(db: DbOrTx, weighingIds: string[], confirmUrl: (weighingId: string) => string) {
  const onDisputed = new Map<string, KarigarDispute>();
  const onCorrection = new Map<string, CorrectionOf>();
  if (!weighingIds.length) return { onDisputed, onCorrection };
  const rows = await db
    .select()
    .from(disputes)
    .where(or(inArray(disputes.weighingId, weighingIds), inArray(disputes.correctionWeighingId, weighingIds)));
  const ids = [...new Set(rows.flatMap((d) => [d.weighingId, d.correctionWeighingId]).filter((x): x is string => !!x))];
  const ws = new Map((ids.length ? await db.select().from(weighings).where(inArray(weighings.id, ids)) : []).map((w) => [w.id, w]));
  for (const d of rows) {
    const c = d.correctionWeighingId ? ws.get(d.correctionWeighingId) : undefined;
    onDisputed.set(d.weighingId, {
      id: d.id,
      kind: d.kind,
      stage: d.stage,
      assayCentre: d.assayCentre,
      closedAt: d.closedAt,
      correction: c ? { id: c.id, weight: weightText(c), touch: touchText(c), status: c.status, confirmUrl: c.status === 'pending' ? confirmUrl(c.id) : null } : null,
    });
    const original = ws.get(d.weighingId);
    if (d.correctionWeighingId && original) {
      onCorrection.set(d.correctionWeighingId, { disputeId: d.id, weighingId: original.id, weight: weightText(original), touch: touchText(original) });
    }
  }
  return { onDisputed, onCorrection };
}

const weightText = (w: WeighingRow) => (w.weightMg == null ? null : formatWeight(w.weightMg));
const touchText = (w: WeighingRow) => (w.touchBp == null ? null : formatTouch(w.touchBp));
