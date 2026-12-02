/**
 * Fixtures mode for the Planner: away days and hallmarking trips in the sample workshop.
 * Plays the API's part, so it uses the same @otto/domain rules (away maths, turnaround).
 * Every name and number is a placeholder.
 */
import {
  DEFAULT_PLAN,
  TURNAROUND_LAST_TRIPS,
  TURNAROUND_MIN_TRIPS,
  awayImpact,
  awayProblem,
  centreKey,
  centreName,
  daysBetween,
  formatWeight,
  hallmarkAllowance,
  parseWeight,
  planBack,
  purityMark,
  tripMinutes,
  turnaround,
  type AwayPeriod as DomainAway,
} from "@otto/domain";
import { ApiError, type OttoApi } from "./client";
import type { AwayPeriod, AwayResult, CentreTurnaround, HallmarkPlan, HallmarkTrip, IsoDate, Lot, LotAway, Plan } from "./types";

/** What the planner fake needs from the main fixtures store. */
export interface PlannerDeps {
  token: string | null;
  /** The party behind a signed account link, or null. */
  accountParty(t: string): string | null;
  /** Open lots of a person: id, ref, item, due date. */
  openLots(partyId: string): { id: string; ref: string; item: string; dueDate: string | null }[];
  lot(id: string): { id: string; ref: string; item: string } | null;
}

interface TripRecord {
  id: string;
  centre: string;
  lotId: string | null;
  pieces: number | null;
  sentAt: string;
  receivedAt: string | null;
  receipt: boolean;
  /** Grams sent and back, with the purity (one trip record carries times and grams). */
  metal?: "gold" | "silver";
  purityPpt?: number | null;
  sentMg?: number | null;
  backMg?: number | null;
}

interface PlannerStore {
  away: AwayPeriod[];
  trips: TripRecord[];
  voiceReceipts: Record<string, boolean>;
  n: number;
}

/** In the sample workshop every lot was issued on 20 Nov. */
const ISSUED = "2026-11-20";

function today(): IsoDate {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

function trip(id: string, centre: string, sent: string, hours: number | null, pieces: number | null, lotId: string | null = null): TripRecord {
  const sentAt = new Date(`${sent}T10:30:00+05:30`).toISOString();
  const receivedAt = hours == null ? null : new Date(Date.parse(sentAt) + hours * 3_600_000).toISOString();
  return { id, centre, lotId, pieces, sentAt, receivedAt, receipt: true };
}

function seedPlanner(): PlannerStore {
  return {
    away: [
      // Selvam's trip home, set by him: it pushes his temple chain past its due date.
      { id: "awy-selvam", partyId: "k-selvam", from: "2026-12-08", to: "2026-12-14", days: 7, status: "confirmed", setBy: "karigar", createdAt: "2026-11-28T09:00:00.000Z", confirmedAt: "2026-11-28T09:00:00.000Z" },
      // The owner noted Ravi's dates; they wait for his tap.
      { id: "awy-ravi", partyId: "k-ravi", from: "2026-12-21", to: "2026-12-23", days: 3, status: "proposed", setBy: "owner", createdAt: "2026-11-29T16:00:00.000Z", confirmedAt: null },
    ],
    trips: [
      trip("hmt-1", "Sample Hallmarking Centre", "2026-10-27", 26, 12),
      trip("hmt-2", "Sample Hallmarking Centre", "2026-11-03", 30, 8),
      { ...trip("hmt-3", "Sample Hallmarking Centre", "2026-11-19", 22, 4, "lot-12"), metal: "gold", purityPpt: 916, sentMg: 61_470, backMg: 61_470 },
      trip("hmt-4", "Sample Hallmarking Centre", "2026-11-17", 28, 10),
      trip("hmt-5", "Town Assay Centre", "2026-10-31", 99, 20),
      trip("hmt-6", "Town Assay Centre", "2026-11-14", 120, 18),
      trip("hmt-7", "Town Assay Centre", "2026-11-29", null, 6),
    ],
    voiceReceipts: { "k-biswajit": true },
    n: 0,
  };
}

const globalPlanner = globalThis as unknown as { __ottoFakePlanner?: PlannerStore };

function ps(): PlannerStore {
  globalPlanner.__ottoFakePlanner ??= seedPlanner();
  return globalPlanner.__ottoFakePlanner;
}

export function resetPlannerFixtures(): void {
  globalPlanner.__ottoFakePlanner = seedPlanner();
}

export function fakeVoiceReceipts(partyId: string): boolean {
  return ps().voiceReceipts[partyId] ?? false;
}

function confirmedAway(partyId: string): DomainAway[] {
  return ps()
    .away.filter((a) => a.partyId === partyId && a.status === "confirmed")
    .map((a) => ({ from: a.from, to: a.to }));
}

/** The lot fields the Planner adds: the away flag, and risk late when it applies. */
export function fakeLotAway(lot: Pick<Lot, "status" | "dueDate" | "karigar">): LotAway | null {
  if (lot.status !== "open" || !lot.dueDate) return null;
  const impact = awayImpact({ start: ISSUED, workDays: Math.max(0, daysBetween(ISSUED, lot.dueDate)), due: lot.dueDate }, today(), confirmedAway(lot.karigar.id));
  return impact ? { from: impact.away.from, to: impact.away.to, projected: impact.projected, lateByDays: impact.lateByDays } : null;
}

function centres(): CentreTurnaround[] {
  const groups = new Map<string, TripRecord[]>();
  for (const t of ps().trips) groups.set(centreKey(t.centre), [...(groups.get(centreKey(t.centre)) ?? []), t]);
  const out: CentreTurnaround[] = [];
  for (const rows of groups.values()) {
    const latest = [...rows].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const ta = turnaround(rows);
    out.push({ centre: latest[0]!.centre, trips: ta.trips, medianMinutes: ta.medianMinutes, days: ta.days, measured: ta.measured, atCentre: rows.filter((r) => !r.receivedAt).length, lastSentAt: latest[0]!.sentAt, usedByPlanner: false });
  }
  return out.sort((a, b) => b.trips - a.trips || (b.lastSentAt ?? "").localeCompare(a.lastSentAt ?? ""));
}

function hallmarkPlan(lotId?: string): HallmarkPlan {
  const all = centres();
  const own = lotId ? ps().trips.filter((t) => t.lotId === lotId).sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0] : undefined;
  const chosen = own ? all.find((c) => centreKey(c.centre) === centreKey(own.centre)) : all.find((c) => c.trips > 0);
  const allowance = hallmarkAllowance(chosen ? { trips: chosen.trips, medianMinutes: chosen.medianMinutes, days: chosen.days, measured: chosen.measured } : null);
  return { centre: chosen?.centre ?? null, days: allowance.days, source: allowance.source, trips: chosen?.trips ?? 0, medianMinutes: chosen?.medianMinutes ?? null };
}

/** A lot's plan as the API sends it: hallmarking days from the measured turnaround once a centre has three trips. */
export function fakePlan(lotId: string, plan: Plan | null): Plan | null {
  if (!plan) return null;
  const hallmark = hallmarkPlan(lotId);
  return { ...planBack(plan.occasion, { ...DEFAULT_PLAN, hallmarkDays: hallmark.days }), hallmark };
}

function owner(token: string | null): void {
  if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Sign in first");
}

/** Multipart `data` JSON, as the API reads it. */
function formData(form: FormData): Record<string, unknown> {
  const raw = form.get("data");
  try {
    return typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    throw new ApiError(400, "BAD_DATA", 'The "data" field must be JSON');
  }
}

type PlannerApi = Pick<
  OttoApi,
  | "listAway"
  | "setAway"
  | "confirmAway"
  | "cancelAway"
  | "updateAccountSettings"
  | "listPartyAway"
  | "proposeAway"
  | "cancelPartyAway"
  | "listHallmarkTrips"
  | "sendHallmarkTrip"
  | "receiveHallmarkTrip"
  | "hallmarkCentres"
>;

export function createPlannerFake(deps: PlannerDeps): PlannerApi {
  const partyOf = (t: string) => {
    const id = deps.accountParty(t);
    if (!id) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
    return id;
  };
  const mine = (partyId: string) => ps().away.filter((a) => a.partyId === partyId && a.status !== "cancelled").sort((a, b) => b.from.localeCompare(a.from));
  const check = (partyId: string, body: { from: string; to: string }) => {
    const problem = awayProblem(body, today());
    if (problem) throw new ApiError(400, "BAD_AWAY_DATES", "These dates do not work", { problem });
    const clash = mine(partyId).find((o) => o.from <= body.to && body.from <= o.to);
    if (clash) throw new ApiError(409, "AWAY_OVERLAPS", `These dates overlap days already noted: ${clash.from} to ${clash.to}`);
  };
  const add = (partyId: string, body: { from: string; to: string }, by: "karigar" | "owner"): AwayPeriod => {
    const s = ps();
    s.n += 1;
    const now = new Date().toISOString();
    const a: AwayPeriod = { id: `awy-new-${s.n}`, partyId, from: body.from, to: body.to, days: daysBetween(body.from, body.to) + 1, status: by === "karigar" ? "confirmed" : "proposed", setBy: by, createdAt: now, confirmedAt: by === "karigar" ? now : null };
    s.away.push(a);
    return a;
  };
  const consequences = (partyId: string): Omit<AwayResult, "away"> => {
    const affected = deps
      .openLots(partyId)
      .map((l) => ({ l, away: fakeLotAway({ status: "open", dueDate: l.dueDate, karigar: { id: partyId, name: "" } }) }))
      .filter((x) => x.away)
      .map(({ l, away }) => ({ lotId: l.id, ref: l.ref, item: l.item, dueDate: l.dueDate, projected: away!.projected, lateByDays: away!.lateByDays }));
    // The sample workshop does not draft here; the replan for Selvam's chain is already in Otto AI's queue.
    return { affected, drafted: 0 };
  };
  const one = (partyId: string, id: string) => {
    const a = ps().away.find((x) => x.id === id && x.partyId === partyId);
    if (!a) throw new ApiError(404, "NOT_FOUND", "Away days not found");
    return a;
  };
  const view = (t: TripRecord): HallmarkTrip => ({
    id: t.id,
    centre: t.centre,
    lot: t.lotId ? deps.lot(t.lotId) : null,
    pieces: t.pieces,
    sentAt: t.sentAt,
    receivedAt: t.receivedAt,
    turnaroundMinutes: t.receivedAt ? tripMinutes(t.sentAt, t.receivedAt) : null,
    receiptPhotoUrl: t.receipt ? "/sample-receipt" : null,
    receiptPhotoSha256: t.receipt ? "0".repeat(64) : null,
    status: t.receivedAt ? "back" : "sent",
    metal: t.metal ?? "gold",
    purity: t.purityPpt ? purityMark(t.metal ?? "gold", t.purityPpt) : null,
    sent: t.sentMg == null ? null : formatWeight(t.sentMg),
    back: t.backMg == null ? null : formatWeight(t.backMg),
    kept: t.sentMg == null || t.backMg == null ? null : formatWeight(t.sentMg - t.backMg),
  });

  return {
    async listAway(t) {
      return mine(partyOf(t));
    },
    async setAway(t, body) {
      const partyId = partyOf(t);
      check(partyId, body);
      return { away: add(partyId, body, "karigar"), ...consequences(partyId) };
    },
    async confirmAway(t, id) {
      const partyId = partyOf(t);
      const a = one(partyId, id);
      if (a.status === "cancelled") throw new ApiError(400, "NOT_PROPOSED", "These dates were taken off");
      a.status = "confirmed";
      a.confirmedAt ??= new Date().toISOString();
      return { away: a, ...consequences(partyId) };
    },
    async cancelAway(t, id) {
      const a = one(partyOf(t), id);
      a.status = "cancelled";
      return { away: a };
    },
    async updateAccountSettings(t, body) {
      const partyId = partyOf(t);
      if (body.voiceReceipts !== undefined) ps().voiceReceipts[partyId] = body.voiceReceipts;
      return { voiceReceipts: fakeVoiceReceipts(partyId) };
    },
    async listPartyAway(partyId) {
      owner(deps.token);
      return mine(partyId);
    },
    async proposeAway(partyId, body) {
      owner(deps.token);
      check(partyId, body);
      return { away: add(partyId, body, "owner"), affected: [], drafted: 0 };
    },
    async cancelPartyAway(partyId, awayId) {
      owner(deps.token);
      const a = one(partyId, awayId);
      if (a.setBy !== "owner") throw new ApiError(403, "HIS_DATES", "He set these dates himself; only he can take them off");
      a.status = "cancelled";
      return { away: a };
    },
    async listHallmarkTrips(query) {
      owner(deps.token);
      return [...ps().trips]
        .filter((t) => !query?.lotId || t.lotId === query.lotId)
        .filter((t) => !query?.centre || centreKey(t.centre) === centreKey(query.centre))
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
        .map(view);
    },
    async sendHallmarkTrip(form) {
      owner(deps.token);
      const d = formData(form);
      const centre = typeof d.centre === "string" ? centreName(d.centre) : "";
      const lotId = typeof d.lotId === "string" && d.lotId ? d.lotId : null;
      const pieces = typeof d.pieces === "number" ? d.pieces : null;
      if (centre.length < 2) throw new ApiError(400, "BAD_DATA", "Name the centre");
      if (!lotId && !pieces) throw new ApiError(400, "BAD_DATA", "Give the lot or the number of pieces");
      if (lotId && !deps.lot(lotId)) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      const s = ps();
      s.n += 1;
      const photo = form.get("photo");
      const sentMg = typeof d.weight === "string" && /^\d{1,5}\.\d{3}$/.test(d.weight) ? parseWeight(d.weight) : null;
      const purityPpt = lotId ? 916 : typeof d.purityPpt === "number" ? d.purityPpt : null;
      if (sentMg != null && purityPpt == null) throw new ApiError(400, "BAD_DATA", "Give the purity of pieces sent without a lot");
      const metal = d.metal === "silver" ? "silver" : "gold";
      const t: TripRecord = { id: `hmt-new-${s.n}`, centre, lotId, pieces, sentAt: typeof d.sentAt === "string" ? d.sentAt : new Date().toISOString(), receivedAt: null, receipt: photo instanceof Blob && photo.size > 0, metal, purityPpt, sentMg, backMg: null };
      s.trips.push(t);
      return view(t);
    },
    async receiveHallmarkTrip(id, form) {
      owner(deps.token);
      const t = ps().trips.find((x) => x.id === id);
      if (!t) throw new ApiError(404, "NOT_FOUND", "Hallmarking trip not found");
      if (t.receivedAt) throw new ApiError(400, "ALREADY_BACK", "This trip is already marked as back");
      const d = formData(form);
      if (t.sentMg != null) {
        if (typeof d.weight !== "string" || !/^\d{1,5}\.\d{3}$/.test(d.weight)) throw new ApiError(400, "WEIGHT_BACK_NEEDED", "Weigh what came back from the centre");
        const backMg = parseWeight(d.weight);
        if (backMg > t.sentMg) throw new ApiError(400, "BACK_EXCEEDS_SENT", "More came back than was sent. Weigh again.");
        t.backMg = backMg;
      }
      t.receivedAt = typeof d.receivedAt === "string" ? d.receivedAt : new Date().toISOString();
      const photo = form.get("photo");
      if (photo instanceof Blob && photo.size > 0) t.receipt = true;
      return view(t);
    },
    async hallmarkCentres() {
      owner(deps.token);
      const planner = hallmarkPlan();
      return {
        centres: centres().map((c) => ({ ...c, usedByPlanner: planner.centre != null && centreKey(c.centre) === centreKey(planner.centre) })),
        planner,
        fallbackDays: DEFAULT_PLAN.hallmarkDays,
        minTrips: TURNAROUND_MIN_TRIPS,
        lastTrips: TURNAROUND_LAST_TRIPS,
      };
    },
  };
}

/** The sample trips with grams, for the fake papers API (the Trade Circular record). */
export function plannerTripsWithGrams(): { centre: string; metal: "gold" | "silver"; purityPpt: number; sentMg: number; backMg: number | null; sentAt: string; receivedAt: string | null }[] {
  return ps()
    .trips.filter((t) => t.sentMg != null && t.purityPpt != null)
    .map((t) => ({ centre: t.centre, metal: t.metal ?? "gold", purityPpt: t.purityPpt!, sentMg: t.sentMg!, backMg: t.backMg ?? null, sentAt: t.sentAt, receivedAt: t.receivedAt }));
}
