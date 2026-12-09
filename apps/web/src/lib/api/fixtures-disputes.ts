/**
 * Fixtures mode: disputes for the sample workshop, following the running API (apps/api disputes.ts).
 * The ladder and the actions come from @otto/domain, as the API's do. Closing never changes the
 * disputed weighing: what both agreed is a new weighing that waits for his OK.
 *
 * Every name and number is a placeholder.
 */
import { canAdvanceDispute, disputeActions, disputeLadder, formatTouch, formatWeight, parseTouch, parseWeight } from "@otto/domain";
import { ApiError } from "./client";
import type {
  BoardAlert,
  CorrectionOf,
  Dispute,
  DisputeDetail,
  DisputeKind,
  DisputeSaid,
  DisputeStage,
  DisputeStep,
  DisputeStepDone,
  KarigarDispute,
  Party,
  Weighing,
} from "./types";

export const AGREED_AFTER_DISPUTE = "AGREED_AFTER_DISPUTE";

/** One dispute as the sample store keeps it. */
export interface DisputeRecord {
  id: string;
  weighingId: string;
  kind: DisputeKind;
  stage: DisputeStage;
  reason: string;
  outcome: string | null;
  openedBy: "karigar" | "workshop";
  createdAt: string;
  closedAt: string | null;
  assayCentre: string | null;
  assay: { touch: string; note: string | null; at: string } | null;
  correctionId: string | null;
  steps: DisputeStepDone[];
}

/** What the dispute fake needs from the sample store. */
export interface DisputeCtx {
  disputes: DisputeRecord[];
  weighings: Weighing[];
  lots: { id: string; ref: string; item: string; karigarId: string; metal?: "gold" | "silver" }[];
  parties: Party[];
  confirmTokens: Record<string, string>;
  ownerName: string;
  workshopName: string;
  now(): string;
  event(lotId: string, type: string, at: string, data: Record<string, unknown>): void;
  purity(lotId: string): string;
  lotTouch(lotId: string): string;
}

/** The sample disputes: a weight at the third scale, a touch at the assay centre, one closed and waiting for his OK. */
export function seedDisputes(): DisputeRecord[] {
  return [
    {
      id: "d-w-151",
      weighingId: "w-151",
      kind: "weight",
      stage: "third_scale",
      reason: "My scale shows 11.940",
      outcome: null,
      openedBy: "karigar",
      createdAt: "2026-11-28T10:41:00+05:30",
      closedAt: null,
      assayCentre: null,
      assay: null,
      correctionId: null,
      steps: [
        { kind: "opened", stage: "scale_gap", note: "My scale shows 11.940", at: "2026-11-28T10:41:00+05:30", by: "Manoj" },
        {
          kind: "moved",
          stage: "third_scale",
          note: "The gap is 0.060 g, more than our usual 0.010 g. Both of us weigh it at Sample Hallmarking Centre.",
          at: "2026-11-28T12:05:00+05:30",
          by: "Owner",
        },
      ],
    },
    {
      id: "d-w-161",
      weighingId: "w-161",
      kind: "touch",
      stage: "assay",
      reason: "My touch stone shows 74.20",
      outcome: null,
      openedBy: "karigar",
      createdAt: "2026-11-21T16:10:00+05:30",
      closedAt: null,
      assayCentre: "Sample Assay Centre",
      assay: null,
      correctionId: null,
      steps: [
        { kind: "opened", stage: "scale_gap", note: "My touch stone shows 74.20", at: "2026-11-21T16:10:00+05:30", by: "Ramesh" },
        {
          kind: "moved",
          stage: "assay",
          note: "Touch 75.00 against his 74.20. Both send a sample for melt and fire assay.",
          centre: "Sample Assay Centre",
          at: "2026-11-22T10:30:00+05:30",
          by: "Owner",
        },
      ],
    },
    {
      id: "d-w-104",
      weighingId: "w-104",
      kind: "weight",
      stage: "closed",
      reason: "I got 12.450 on my scale",
      outcome: "The third scale read 12.480 g. Both accept it.",
      openedBy: "karigar",
      createdAt: "2026-11-26T11:20:00+05:30",
      closedAt: "2026-11-27T12:10:00+05:30",
      assayCentre: null,
      assay: null,
      correctionId: "w-105",
      steps: [
        { kind: "opened", stage: "scale_gap", note: "I got 12.450 on my scale", at: "2026-11-26T11:20:00+05:30", by: "Biswajit" },
        { kind: "moved", stage: "third_scale", note: "Both weigh it at Sample Hallmarking Centre.", at: "2026-11-26T15:00:00+05:30", by: "Owner" },
        { kind: "closed", stage: "closed", note: "The third scale read 12.480 g. Both accept it.", weight: "12.480", touch: null, at: "2026-11-27T12:10:00+05:30", by: "Owner" },
      ],
    },
  ];
}

function find(ctx: DisputeCtx, id: string): DisputeRecord {
  const d = ctx.disputes.find((x) => x.id === id);
  if (!d) throw new ApiError(404, "NOT_FOUND", "Dispute not found");
  return d;
}

function weighingOf(ctx: DisputeCtx, id: string): Weighing {
  const w = ctx.weighings.find((x) => x.id === id);
  if (!w) throw new ApiError(404, "NOT_FOUND", "Weighing not found");
  return w;
}

function lotOf(ctx: DisputeCtx, w: Weighing) {
  return ctx.lots.find((l) => l.id === w.lotId)!;
}

function partyOf(ctx: DisputeCtx, w: Weighing): Party {
  return ctx.parties.find((p) => p.id === lotOf(ctx, w).karigarId)!;
}

/** The touch a weighing carries, only when it was tested. */
function touchText(w: Weighing): string | null {
  return w.touch?.measured ? w.touch.value : null;
}

function confirmPath(ctx: DisputeCtx, weighingId: string): string | null {
  const token = Object.entries(ctx.confirmTokens).find(([, id]) => id === weighingId)?.[0];
  return token ? `/c/${token}` : null;
}

function correctionOfRecord(ctx: DisputeCtx, d: DisputeRecord) {
  if (!d.correctionId) return null;
  const c = weighingOf(ctx, d.correctionId);
  return { id: c.id, weight: c.weight, touch: touchText(c), status: c.status };
}

function listItem(ctx: DisputeCtx, d: DisputeRecord): Dispute {
  const w = weighingOf(ctx, d.weighingId);
  const lot = lotOf(ctx, w);
  const p = partyOf(ctx, w);
  return {
    id: d.id,
    kind: d.kind,
    stage: d.stage,
    reason: d.reason,
    outcome: d.outcome,
    assay: d.assayCentre ? { centre: d.assayCentre, touch: d.assay?.touch ?? null, note: d.assay?.note ?? null, at: d.assay?.at ?? null } : null,
    weighing: { id: w.id, weight: w.weight, touch: touchText(w), status: w.status, direction: w.direction },
    correction: correctionOfRecord(ctx, d),
    lot: { id: lot.id, ref: lot.ref, item: lot.item },
    party: { id: p.id, name: p.name },
    openedBy: d.openedBy,
    createdAt: d.createdAt,
    closedAt: d.closedAt,
  };
}

export function listDisputes(ctx: DisputeCtx, q: { status?: "open" | "closed"; lotId?: string; partyId?: string } = {}): Dispute[] {
  return ctx.disputes
    .filter((d) => (q.status === "open" ? d.stage !== "closed" : q.status === "closed" ? d.stage === "closed" : true))
    .map((d) => listItem(ctx, d))
    .filter((d) => (!q.lotId || d.lot.id === q.lotId) && (!q.partyId || d.party.id === q.partyId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function saidOf(w: Weighing): DisputeSaid[] {
  return (w.confirmations ?? []).map((c) => ({ side: c.side, name: c.name ?? null, decision: c.decision, via: c.via, note: c.note ?? null, at: c.at }));
}

export function disputeDetail(ctx: DisputeCtx, id: string): DisputeDetail {
  const d = find(ctx, id);
  const w = weighingOf(ctx, d.weighingId);
  const lot = lotOf(ctx, w);
  const p = partyOf(ctx, w);
  const item = listItem(ctx, d);
  const c = d.correctionId ? weighingOf(ctx, d.correctionId) : null;
  const said = saidOf(w);
  if (d.openedBy === "workshop") said.push({ side: "giver", name: ctx.ownerName, decision: "problem", via: "app", note: d.reason, at: d.createdAt });
  return {
    ...item,
    openedBy: d.openedBy,
    ladder: disputeLadder(d.kind, d.steps.map((s) => s.stage)),
    usualGap: d.kind === "weight" ? formatWeight(p.terms.scaleGapMg) : formatTouch(p.terms.touchToleranceBp ?? 40),
    weighing: {
      id: w.id,
      direction: w.direction,
      kind: w.kind,
      weight: w.weight,
      touch: touchText(w),
      status: w.status,
      photoUrl: w.photoUrl,
      slipUrl: w.touch?.slipUrl ?? null,
      phoneReading: w.phoneReading?.replace(/ g$/, "") ?? null,
      cloudReading: w.cloudReading?.replace(/ g$/, "") ?? null,
      stones: w.stones ?? null,
      findings: w.findings ?? [],
      capturedAt: w.createdAt,
      createdAt: w.createdAt,
      said,
    },
    correction: c ? { id: c.id, weight: c.weight, touch: touchText(c), status: c.status, createdAt: c.createdAt, lockedAt: c.lockedAt ?? null, said: saidOf(c) } : null,
    lot: { id: lot.id, ref: lot.ref, item: lot.item, metal: lot.metal ?? "gold", purity: ctx.purity(lot.id), touch: ctx.lotTouch(lot.id) },
    party: { id: p.id, name: p.name, language: p.language },
    steps: d.steps,
    actions: disputeActions({ stage: d.stage, kind: d.kind, assayRecorded: !!d.assay }),
  };
}

/** A problem on a weighing waiting for a confirmation: his Problem, or the owner raising one. */
export function openDispute(ctx: DisputeCtx, w: Weighing, by: "karigar" | "workshop", reason: string, at: string): DisputeRecord {
  const flagged = (w.findings ?? []).some((f) => f.code === "TOUCH_BELOW_ISSUE");
  const p = partyOf(ctx, w);
  const d: DisputeRecord = {
    id: `d-${w.id}`,
    weighingId: w.id,
    kind: flagged ? "touch" : "weight",
    stage: "scale_gap",
    reason,
    outcome: null,
    openedBy: by,
    createdAt: at,
    closedAt: null,
    assayCentre: null,
    assay: null,
    correctionId: null,
    steps: [{ kind: "opened", stage: "scale_gap", note: reason, at, by: by === "karigar" ? p.name : ctx.ownerName }],
  };
  ctx.disputes.push(d);
  ctx.event(w.lotId!, "weighing.disputed", at, { weighingId: w.id, disputeId: d.id, kind: d.kind, by: d.steps[0]!.by, note: reason });
  return d;
}

export function advanceDispute(ctx: DisputeCtx, id: string, body: { stage: DisputeStep; note: string; assayCentre?: string }) {
  const d = find(ctx, id);
  if (d.stage === "closed") throw new ApiError(409, "CLOSED", "This dispute is closed");
  if (!canAdvanceDispute(d.stage, body.stage)) throw new ApiError(409, "BAD_STAGE", "Disputes only move forward");
  const centre = body.assayCentre?.trim();
  if (body.stage === "assay" && (!centre || centre.length < 2)) throw new ApiError(400, "ASSAY_CENTRE", "Name the assay centre both sides agreed on");
  const at = ctx.now();
  d.stage = body.stage;
  if (body.stage === "assay") d.assayCentre = centre!;
  d.steps.push({ kind: "moved", stage: body.stage, note: body.note || null, centre: body.stage === "assay" ? centre! : null, at, by: ctx.ownerName });
  ctx.event(weighingOf(ctx, d.weighingId).lotId!, "dispute.advanced", at, { disputeId: d.id, stage: body.stage, note: body.note, assayCentre: body.stage === "assay" ? centre : undefined, by: ctx.ownerName });
  return listItem(ctx, d);
}

export function recordAssay(ctx: DisputeCtx, id: string, body: { touch: string; note?: string }) {
  const d = find(ctx, id);
  if (d.stage !== "assay") throw new ApiError(409, "NOT_AT_ASSAY", "Send the dispute to an assay centre first");
  const touch = formatTouch(parseTouch(body.touch));
  const at = ctx.now();
  d.assay = { touch, note: body.note ?? null, at };
  d.steps.push({ kind: "assayed", stage: "assay", note: body.note ?? null, centre: d.assayCentre, touch, at, by: ctx.ownerName });
  ctx.event(weighingOf(ctx, d.weighingId).lotId!, "dispute.assayed", at, { disputeId: d.id, centre: d.assayCentre, touch, note: body.note ?? null, by: ctx.ownerName });
  return listItem(ctx, d);
}

export function closeDispute(ctx: DisputeCtx, id: string, body: { outcome: string; agreedWeight?: string; agreedTouch?: string }) {
  const d = find(ctx, id);
  if (d.stage === "closed") throw new ApiError(409, "CLOSED", "This dispute is already closed");
  if (!body.outcome || body.outcome.trim().length < 3) throw new ApiError(400, "VALIDATION", "Say how it ended");
  const w = weighingOf(ctx, d.weighingId);
  const at = ctx.now();
  if (body.agreedWeight || body.agreedTouch) {
    const weightMg = body.agreedWeight ? parseWeight(body.agreedWeight) : w.weight ? parseWeight(w.weight) : 0;
    if (weightMg <= 0) throw new ApiError(400, "AGREED_WEIGHT_NEEDED", "Write the weight both sides agreed");
    const touchBp = body.agreedTouch ? parseTouch(body.agreedTouch) : null;
    const correction: Weighing = {
      ...w,
      id: `${w.id}-agreed`,
      weight: formatWeight(weightMg),
      phoneReading: null,
      cloudReading: null,
      status: "pending",
      check: { ok: true, findings: [] },
      findings: [{ code: AGREED_AFTER_DISPUTE, severity: "warn", message: `Agreed after dispute ${d.id} on weighing ${w.id}. It counts only after his OK.` }],
      confirmations: [{ side: "giver", via: "app", decision: "ok", at, name: ctx.workshopName }],
      createdAt: at,
      lockedAt: null,
      touch: touchBp == null ? w.touch : { value: formatTouch(touchBp), bp: touchBp, measured: true, slipUrl: w.touch?.slipUrl ?? null },
      gross: formatWeight(weightMg),
      net: formatWeight(weightMg),
    };
    ctx.weighings.push(correction);
    ctx.confirmTokens[`demo-${correction.id}`] = correction.id;
    d.correctionId = correction.id;
  }
  d.stage = "closed";
  d.outcome = body.outcome.trim();
  d.closedAt = at;
  d.steps.push({ kind: "closed", stage: "closed", note: d.outcome, weight: body.agreedWeight ?? null, touch: body.agreedTouch ? formatTouch(parseTouch(body.agreedTouch)) : null, at, by: ctx.ownerName });
  ctx.event(w.lotId!, "dispute.closed", at, { disputeId: d.id, outcome: d.outcome, readWeight: w.weight, agreedWeight: body.agreedWeight ?? null, correctionId: d.correctionId, by: ctx.ownerName });
  return listItem(ctx, d);
}

/** As the API's board: one alert per open dispute, linking to it. */
export function disputeAlerts(ctx: DisputeCtx): BoardAlert[] {
  return listDisputes(ctx, { status: "open" }).map((d) => {
    const text =
      d.kind === "touch" && d.weighing.touch
        ? `${d.party.name} and the workshop differ on touch ${d.weighing.touch}: ${d.lot.ref} ${d.lot.item}`
        : `${d.party.name} and the workshop differ on ${d.weighing.weight ?? "a weight"} g: ${d.lot.ref} ${d.lot.item}`;
    return { id: `al-${d.id}`, kind: "dispute", disputeId: d.id, lotId: d.lot.id, partyId: d.party.id, text };
  });
}

/** For his account and his confirm link: the dispute on a weighing, and what an agreed weighing stands in for. */
export function karigarDisputeFacts(ctx: DisputeCtx, weighingId: string): { dispute: KarigarDispute | null; correctionOf: CorrectionOf | null } {
  const d = [...ctx.disputes].reverse().find((x) => x.weighingId === weighingId);
  const of = ctx.disputes.find((x) => x.correctionId === weighingId);
  let dispute: KarigarDispute | null = null;
  if (d) {
    const c = d.correctionId ? weighingOf(ctx, d.correctionId) : null;
    dispute = {
      id: d.id,
      kind: d.kind,
      stage: d.stage,
      assayCentre: d.assayCentre,
      closedAt: d.closedAt,
      correction: c ? { id: c.id, weight: c.weight, touch: touchText(c), status: c.status, confirmUrl: c.status === "pending" ? confirmPath(ctx, c.id) : null } : null,
    };
  }
  let correctionOf: CorrectionOf | null = null;
  if (of) {
    const w = weighingOf(ctx, of.weighingId);
    correctionOf = { disputeId: of.id, weighingId: w.id, weight: w.weight, touch: touchText(w) };
  }
  return { dispute, correctionOf };
}
