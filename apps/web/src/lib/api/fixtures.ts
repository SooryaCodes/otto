/**
 * Fixtures mode (OTTO_FAKE_API=1): a stand-in for the Otto API with a sample
 * workshop, so every page renders before the API is live.
 *
 * Every name, phone and number here is a placeholder. Phones use the
 * +9110000000xx pattern. Nothing is real.
 *
 * This module plays the API's part, so it may use @otto/domain rules
 * (ledger, loss, hash chain) to keep the sample numbers consistent.
 * The pages never do this: they only show what the client returns.
 */
import {
  averageTouch,
  fineFromTouch,
  formatCarats,
  formatTouch,
  judgeTouch,
  parseCarats,
  parseTouch,
  appendEvent,
  balancesByParty,
  canonicalJson,
  formatRupees,
  settle,
  formatWeight,
  judgeLoss,
  lotLoss,
  parseWeight,
  verifyChain,
  type ChainedEvent,
  type LockedWeighing,
} from "@otto/domain";
import { ApiError, type OttoApi } from "./client";
import { createPlannerFake, fakeLotAway, fakePlan, fakeVoiceReceipts, resetPlannerFixtures } from "./fixtures-planner";
import * as money from "./fixtures-money";
import * as disputes from "./fixtures-disputes";
import type {
  Account,
  AccountEntry,
  AgentAction,
  BenchWaiting,
  Board,
  BoardAlert,
  BoardRow,
  Confirmation,
  ConfirmView,
  Consent,
  Decision,
  DecisionResult,
  Finding,
  ItemType,
  Language,
  Lot,
  LotDetail,
  LossVerdict,
  Party,
  Plan,
  RecordView,
  Risk,
  Settlement,
  User,
  Weighing,
} from "./types";
import {
  assertCanConfirm,
  assertGuardianOk,
  assertShareWords,
  benchFlags,
  confirmTrustFields,
  createFakeTrustApi,
  resetTrust,
  trustExport,
  trustPartyFields,
  type TrustBase,
} from "./fixtures-trust";

export const FAKE_OWNER_TOKEN = "fake-owner-token";
export const SAMPLE_PIN = "1234";

export const FAKE_WORKSHOP_ID = "ws-sample";
const WORKSHOP = { id: FAKE_WORKSHOP_ID, name: "Sample workshop" };

const OWNER: User = {
  id: "u-owner",
  name: "Owner",
  role: "owner",
  workshopId: WORKSHOP.id,
  language: "en",
  workshop: { ...WORKSHOP, isDemo: true },
};

interface LotSeed {
  id: string;
  ref: string;
  karigarId: string;
  item: string;
  purityPpt: number;
  dueDate: string | null;
  status: "open" | "closed";
  risk: Risk;
  plan: Plan | null;
  orderRef?: string;
  itemType?: ItemType;
  /** The touch given out at, "91.70". Absent: the purity. */
  touch?: string;
  metal?: "gold" | "silver";
}

interface Store {
  parties: Party[];
  lots: LotSeed[];
  weighings: Weighing[];
  chains: Record<string, ChainedEvent[]>;
  confirmTokens: Record<string, string>;
  accountTokens: Record<string, string>;
  recordTokens: Record<string, { partyId: string; viewer: string; until: string; ended?: boolean; grantedAt?: string; revokedAt?: string }>;
  settlements: Record<string, Settlement[]>;
  owedPaise: Record<string, number>;
  lossVerdictByParty: Record<string, LossVerdict | null>;
  actions: AgentAction[];
  alerts: BoardAlert[];
  disputes: disputes.DisputeRecord[];
  clock: number;
}

// Parties

function karigar(
  id: string,
  name: string,
  language: Language,
  n: number,
  wastageBp: number,
  labourRupeesPerGram: number,
): Party {
  return {
    id,
    name,
    type: "karigar",
    language,
    whatsapp: `+9110000000${String(n).padStart(2, "0")}`,
    terms: {
      wastageBp,
      labourPaisePerGram: labourRupeesPerGram * 100,
      paymentDays: 7,
      whoHallmarks: "shop",
      scaleGapMg: 10,
      purityPpt: 916,
      silverLabourPaisePerGram: null,
    },
  };
}

function seedParties(): Party[] {
  return [
    karigar("k-biswajit", "Biswajit", "bn", 2, 450, 250),
    karigar("k-manoj", "Manoj", "ml", 3, 250, 200),
    karigar("k-shafeeq", "Shafeeq", "ml", 4, 100, 450),
    karigar("k-ravi", "Ravi", "ml", 1, 150, 120),
    karigar("k-selvam", "Selvam", "ta", 5, 200, 180),
    // Ramesh has the silver anklets: silver at its own rate, ₹15 a gram.
    { ...karigar("k-ramesh", "Ramesh", "hi", 6, 150, 220), terms: { ...karigar("k-ramesh", "Ramesh", "hi", 6, 150, 220).terms, silverLabourPaisePerGram: 1_500 } },
    {
      id: "s-ruby",
      name: "Ruby Jewellers",
      type: "shop",
      language: "en",
      whatsapp: "+911000000010",
      terms: {
        wastageBp: 0,
        labourPaisePerGram: 35000,
        paymentDays: 15,
        whoHallmarks: "shop",
        scaleGapMg: 10,
        purityPpt: 916,
      },
    },
    // Under 18: his guardian Tapan has not said OK yet (fixtures-trust.ts).
    karigar("k-rahul", "Rahul", "bn", 8, 300, 150),
  ];
}

// Lots

function seedLots(): LotSeed[] {
  return [
    {
      id: "lot-17",
      ref: "L-0017",
      karigarId: "k-biswajit",
      item: "22K bridal necklace",
      purityPpt: 916,
      dueDate: "2026-12-10",
      status: "open",
      risk: "watch",
      orderRef: "RJ-118",
      plan: { occasion: "2026-12-28", fitting: "2026-12-17", hallmarkFrom: "2026-12-14", dueFromKarigar: "2026-12-10" },
    },
    {
      id: "lot-12",
      ref: "L-0012",
      karigarId: "k-manoj",
      item: "22K bangles, set of 4",
      purityPpt: 916,
      dueDate: "2026-11-20",
      status: "closed",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-24",
      ref: "L-0024",
      karigarId: "k-manoj",
      item: "22K bangles, set of 2",
      purityPpt: 916,
      dueDate: "2026-12-18",
      status: "open",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-19",
      ref: "L-0019",
      karigarId: "k-shafeeq",
      item: "Stone setting, 12 pairs of studs",
      purityPpt: 916,
      dueDate: "2026-12-04",
      status: "open",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-21",
      ref: "L-0021",
      karigarId: "k-ravi",
      item: "22K stone-set bangles",
      itemType: "stone_set",
      purityPpt: 916,
      dueDate: "2026-12-12",
      status: "open",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-22",
      ref: "L-0022",
      karigarId: "k-selvam",
      item: "22K temple chain",
      touch: "91.70",
      purityPpt: 916,
      dueDate: "2026-12-20",
      status: "open",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-23",
      ref: "L-0023",
      karigarId: "k-ramesh",
      item: "18K rings, 6 pieces",
      purityPpt: 750,
      dueDate: "2026-11-28",
      status: "open",
      risk: "late",
      plan: null,
    },
    {
      // Weighed before the owner learned Rahul is 17; his OK now waits for his guardian.
      id: "lot-25",
      ref: "L-0025",
      karigarId: "k-rahul",
      item: "22K ear studs, 4 pairs",
      purityPpt: 916,
      dueDate: "2026-12-14",
      status: "open",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-26",
      ref: "L-0026",
      karigarId: "k-manoj",
      item: "Kundan necklace",
      itemType: "kundan",
      touch: "91.60",
      purityPpt: 916,
      dueDate: "2026-12-08",
      status: "open",
      risk: "on_track",
      plan: null,
    },
    {
      id: "lot-27",
      ref: "L-0027",
      karigarId: "k-ramesh",
      item: "Silver anklets",
      metal: "silver",
      purityPpt: 925,
      dueDate: "2026-12-14",
      status: "open",
      risk: "on_track",
      plan: null,
    },
  ];
}

// Weighings

function photo(reading: string): string {
  return `/sample-photo?reading=${encodeURIComponent(reading)}`;
}

function at(date: string, time: string): string {
  return `${date}T${time}:00+05:30`;
}

interface WeighingSeed {
  id: string;
  lotId: string;
  direction: Weighing["direction"];
  kind: Weighing["kind"];
  phone: string;
  cloud: string;
  status: Weighing["status"];
  createdAt: string;
  confirmedAt?: string;
  findings?: Finding[];
  touch?: string;
  stoneCount?: number;
  stoneCarats?: string;
  /** He said Problem: when, and what he said. */
  problem?: { at: string; note: string };
}

function seedWeighings(parties: Party[], lots: LotSeed[]): Weighing[] {
  const seeds: WeighingSeed[] = [
    // Biswajit, bridal necklace
    { id: "w-101", lotId: "lot-17", direction: "issue", kind: "metal", phone: "62.000", cloud: "62.000", status: "locked", createdAt: at("2026-11-10", "10:15"), confirmedAt: at("2026-11-10", "10:22") },
    {
      id: "w-102",
      lotId: "lot-17",
      direction: "return",
      kind: "piece",
      phone: "38.200",
      cloud: "36.200",
      status: "blocked",
      createdAt: at("2026-11-27", "16:40"),
      findings: [
        {
          code: "READINGS_DISAGREE",
          severity: "block",
          message: "The phone read 38.200 g and the cloud read 36.200 g. They must agree to the last digit. Retake the photo.",
        },
      ],
    },
    { id: "w-103", lotId: "lot-17", direction: "return", kind: "piece", phone: "38.200", cloud: "38.200", status: "locked", createdAt: at("2026-11-27", "16:43"), confirmedAt: at("2026-11-27", "16:50") },
    // Manoj, closed bangles lot
    { id: "w-091", lotId: "lot-12", direction: "issue", kind: "metal", phone: "64.500", cloud: "64.500", status: "locked", createdAt: at("2026-10-28", "11:05"), confirmedAt: at("2026-10-28", "11:09") },
    { id: "w-095", lotId: "lot-12", direction: "return", kind: "piece", phone: "61.470", cloud: "61.470", status: "locked", createdAt: at("2026-11-18", "17:30"), confirmedAt: at("2026-11-18", "17:34") },
    { id: "w-096", lotId: "lot-12", direction: "return", kind: "scrap", phone: "0.840", cloud: "0.840", status: "locked", createdAt: at("2026-11-18", "17:36"), confirmedAt: at("2026-11-18", "17:37") },
    // Manoj, new lot
    { id: "w-150", lotId: "lot-24", direction: "issue", kind: "metal", phone: "32.000", cloud: "32.000", status: "locked", createdAt: at("2026-11-25", "09:40"), confirmedAt: at("2026-11-25", "09:52") },
    // Shafeeq, waiting for his OK on WhatsApp
    { id: "w-120", lotId: "lot-19", direction: "issue", kind: "piece", phone: "35.000", cloud: "35.000", status: "pending", createdAt: at("2026-11-30", "09:12") },
    // Ravi, waiting at the bench
    { id: "w-130", lotId: "lot-21", direction: "issue", kind: "metal", phone: "50.120", cloud: "50.120", status: "pending", createdAt: at("2026-11-30", "10:15"), stoneCount: 24, stoneCarats: "7.50" },
    // Selvam
    { id: "w-140", lotId: "lot-22", direction: "issue", kind: "metal", phone: "41.300", cloud: "41.300", status: "locked", createdAt: at("2026-11-16", "12:20"), confirmedAt: at("2026-11-16", "12:31"), touch: "91.70" },
    {
      id: "w-141",
      lotId: "lot-22",
      direction: "return",
      kind: "piece",
      phone: "40.900",
      cloud: "40.900",
      status: "pending",
      createdAt: at("2026-11-30", "10:40"),
      touch: "91.20",
      findings: [
        {
          code: "TOUCH_BELOW_ISSUE",
          severity: "warn",
          message: "Touch 91.20 is below the 91.70 given out, by more than the agreed 0.40. Fine gold is short. A melt and fire assay settles it.",
        },
      ],
    },
    // Manoj, kundan necklace: 36 stones (30.00 ct) given with the gold, back set in the piece.
    { id: "w-170", lotId: "lot-26", direction: "issue", kind: "metal", phone: "40.000", cloud: "40.000", status: "locked", createdAt: at("2026-11-20", "10:00"), confirmedAt: at("2026-11-20", "10:06"), touch: "91.60", stoneCount: 36, stoneCarats: "30.00" },
    { id: "w-171", lotId: "lot-26", direction: "return", kind: "piece", phone: "45.400", cloud: "45.400", status: "locked", createdAt: at("2026-11-29", "17:10"), confirmedAt: at("2026-11-29", "17:18"), touch: "91.60", stoneCount: 36, stoneCarats: "30.00" },
    // Ramesh, silver anklets: its own account, never added into gold.
    { id: "w-180", lotId: "lot-27", direction: "issue", kind: "metal", phone: "250.000", cloud: "250.000", status: "locked", createdAt: at("2026-11-26", "11:00"), confirmedAt: at("2026-11-26", "11:12") },
    // Ramesh
    { id: "w-160", lotId: "lot-23", direction: "issue", kind: "metal", phone: "18.400", cloud: "18.400", status: "locked", createdAt: at("2026-11-12", "15:02"), confirmedAt: at("2026-11-12", "15:20") },
    // Rahul, under 18, waiting for his guardian's OK
    { id: "w-170", lotId: "lot-25", direction: "issue", kind: "metal", phone: "8.400", cloud: "8.400", status: "pending", createdAt: at("2026-11-29", "15:10") },
    // Disputes (fixtures-disputes.ts). Manoj's scale read less: at the third scale.
    { id: "w-151", lotId: "lot-24", direction: "issue", kind: "metal", phone: "12.000", cloud: "12.000", status: "disputed", createdAt: at("2026-11-28", "10:30"), problem: { at: at("2026-11-28", "10:41"), note: "My scale shows 11.940" } },
    // Ramesh's touch stone read lower: at the assay centre, no result yet.
    { id: "w-161", lotId: "lot-23", direction: "issue", kind: "metal", phone: "6.000", cloud: "6.000", status: "disputed", createdAt: at("2026-11-21", "15:55"), touch: "75.00", problem: { at: at("2026-11-21", "16:10"), note: "My touch stone shows 74.20" } },
    // Biswajit: closed at 12.480 after the third scale. The agreed weighing waits for his OK.
    { id: "w-104", lotId: "lot-17", direction: "issue", kind: "metal", phone: "12.500", cloud: "12.500", status: "disputed", createdAt: at("2026-11-26", "11:05"), problem: { at: at("2026-11-26", "11:20"), note: "I got 12.450 on my scale" } },
    {
      id: "w-105",
      lotId: "lot-17",
      direction: "issue",
      kind: "metal",
      phone: "12.480",
      cloud: "12.480",
      status: "pending",
      createdAt: at("2026-11-27", "12:10"),
      findings: [{ code: disputes.AGREED_AFTER_DISPUTE, severity: "warn", message: "Agreed after dispute d-w-104 on weighing w-104. It counts only after his OK." }],
    },
  ];

  return seeds.map((s) => {
    const lot = lots.find((l) => l.id === s.lotId)!;
    const party = parties.find((p) => p.id === lot.karigarId)!;
    const blocked = s.status === "blocked";
    const confirmations: Confirmation[] = [];
    if (!blocked) {
      confirmations.push({ side: "giver", via: "app", decision: "ok", at: s.createdAt, name: WORKSHOP.name });
    }
    if (s.status === "locked" && s.confirmedAt) {
      confirmations.push({
        side: "receiver",
        via: party.id === "k-ravi" || party.id === "k-selvam" ? "bench" : "whatsapp",
        decision: "ok",
        at: s.confirmedAt,
        name: party.name,
      });
    }
    if (s.status === "disputed" && s.problem) {
      confirmations.push({ side: "receiver", via: "whatsapp", decision: "problem", at: s.problem.at, name: party.name, note: s.problem.note });
    }
    return {
      id: s.id,
      lotId: s.lotId,
      direction: s.direction,
      kind: s.kind,
      weight: blocked ? null : s.phone,
      phoneReading: `${s.phone} g`,
      cloudReading: `${s.cloud} g`,
      photoUrl: photo(s.phone),
      status: s.status,
      cloud: { model: "sample-vision-model", simulated: true, confidence: 98 },
      check: { ok: !blocked, findings: s.findings ?? [] },
      findings: s.findings ?? [],
      confirmations,
      createdAt: s.createdAt,
      lockedAt: s.status === "locked" ? (s.confirmedAt ?? null) : null,
      ...extrasFor(s, lot),
    } satisfies Weighing;
  });
}

// Hash chains: one per lot, built with @otto/domain so Replay verifies.

function buildChains(lots: LotSeed[], weighings: Weighing[], parties: Party[]): Record<string, ChainedEvent[]> {
  const chains: Record<string, ChainedEvent[]> = {};
  for (const lot of lots) {
    const party = parties.find((p) => p.id === lot.karigarId)!;
    const chain: ChainedEvent[] = [];
    const push = (type: string, at: string, data: Record<string, unknown>) => addEvent(chain, lot.id, type, at, data);
    const firstAt = weighings.find((w) => w.lotId === lot.id)?.createdAt ?? at("2026-11-01", "09:00");

    push("lot.opened", shift(firstAt, -75), { ref: lot.ref, item: lot.item, karigar: party.name, purityPpt: lot.purityPpt, dueDate: lot.dueDate, order: lot.orderRef ?? null, by: "owner" });
    if (lot.plan) push("plan.set", shift(firstAt, -74), { ...lot.plan });

    for (const w of weighings.filter((x) => x.lotId === lot.id)) {
      push("weighing.captured", w.createdAt, {
        weighingId: w.id,
        direction: w.direction,
        kind: w.kind,
        weight: w.weight,
        phoneReading: w.phoneReading,
        cloudReading: w.cloudReading,
        cloudSimulated: true,
        findings: (w.findings ?? []).map((f) => f.code),
        by: "owner",
      });
      if (w.status === "blocked") continue;
      push("confirmation.requested", shift(w.createdAt, 1), { weighingId: w.id, to: party.name, via: "whatsapp", language: party.language });
      const theirs = (w.confirmations ?? []).find((c) => c.side === "receiver");
      if (theirs?.decision === "ok") {
        push("weighing.locked", theirs.at, { weighingId: w.id, weight: w.weight, via: theirs.via, by: party.name });
      } else if (theirs) {
        push("weighing.disputed", theirs.at, { weighingId: w.id, disputeId: `d-${w.id}`, via: theirs.via, by: party.name, note: theirs.note ?? null });
      }
      if (lot.id === "lot-17" && w.id === "w-101") {
        push("agent.drafted", at("2026-11-24", "08:00"), { kind: "reminder", text: "How is the bridal necklace going? Tell me by voice." });
        push("agent.approved", at("2026-11-24", "08:05"), { kind: "reminder", by: "owner" });
      }
    }
    if (lot.status === "closed") push("lot.closed", at("2026-11-20", "18:00"), { by: "owner" });
    chains[lot.id] = chain;
  }
  return chains;
}

/** Same event shape as the running API: payload { type, lotId, data, at }, with type, lotId and createdAt copied out. */
function addEvent(chain: ChainedEvent[], lotId: string, type: string, when: string, data: Record<string, unknown>): void {
  const base = appendEvent(chain, { type, lotId, data, at: when });
  chain.push({ ...base, type, lotId, createdAt: when } as ChainedEvent);
}

function shift(iso: string, minutes: number): string {
  const d = new Date(new Date(iso).getTime() + minutes * 60_000);
  // Keep the +05:30 offset in the text.
  const ist = new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16);
  return `${ist}:00+05:30`;
}

// Settlements, actions, alerts

function seedSettlements(): Record<string, Settlement[]> {
  return {
    "k-manoj": [
      {
        id: "st-manoj-nov",
        period: "November 2026",
        counterparty: { id: WORKSHOP.id, name: WORKSHOP.name },
        lines: [
          { label: "Labour, 61.470 g at ₹200 a gram", amountPaise: 1229400, amountText: "₹12,294.00" },
          // Taken from the advance he signed for (fixtures-money.ts), not typed in.
          money.settlementLineOf("m-manoj-1"),
          { label: "TDS, 1%", amountPaise: -12294, amountText: "-₹122.94" },
          { label: "Gold over the agreed wastage, carried to December", weight: "0.577" },
        ],
        totalPaise: 717106,
        totalText: "₹7,171.06",
        status: "pending",
      },
    ],
    "k-biswajit": [
      {
        id: "st-biswajit-oct",
        period: "October 2026",
        counterparty: { id: WORKSHOP.id, name: WORKSHOP.name },
        // Approved: paid in parts against it (fixtures-money.ts), TDS taken off the bank transfer as written.
        lines: [{ label: "Labour, 44.100 g at ₹250 a gram", amountPaise: 1102500, amountText: "₹11,025.00" }],
        totalPaise: 1102500,
        totalText: "₹11,025.00",
        status: "approved",
      },
    ],
  };
}

function seedActions(): AgentAction[] {
  const base = { status: "pending" as const, model: "otto-ai (sample)", source: "simulated" as const };
  return [
    {
      ...base,
      id: "act-1",
      kind: "replan",
      lotId: "lot-17",
      partyId: "k-biswajit",
      title: "New plan for the bridal necklace",
      body: "Shafeeq sets the pendant stones from Wed 2 Dec. Biswajit keeps the chain and starts the pendant frame today. The due date, Thu 10 Dec, stays.",
      data: { newDueDate: "2026-12-10", helpers: ["Shafeeq"] },
      createdAt: at("2026-11-30", "08:01"),
      confidence: 82,
    },
    {
      ...base,
      id: "act-2",
      kind: "reminder",
      lotId: "lot-23",
      partyId: "k-ramesh",
      title: "Remind Ramesh about the 18K rings",
      body: "रमेश जी, 6 अंगूठियाँ 28 नवंबर तक देनी थीं। कब तक ला पाएँगे? वॉइस नोट में बताइए।\n\nRamesh, the 6 rings were due on 28 Nov. When can you bring them? Reply with a voice note.",
      data: { language: "hi", channel: "whatsapp", note: "Hindi text is a draft for native-speaker review." },
      createdAt: at("2026-11-30", "08:03"),
      confidence: 91,
    },
    {
      ...base,
      id: "act-3",
      kind: "settlement",
      lotId: "lot-12",
      partyId: "k-manoj",
      title: "Manoj's November settlement",
      body: "Labour on 61.470 g at ₹200 a gram, less the ₹5,000.00 advance and 1% TDS: ₹7,171.06 to Manoj. Loss was 2.190 g against 1.613 g allowed, so 0.577 g is carried to December. Both sides approve before anything is paid.",
      data: { settlementId: "st-manoj-nov", totalPaise: 717106 },
      createdAt: at("2026-11-30", "08:05"),
      confidence: 88,
    },
    {
      ...base,
      id: "act-4",
      kind: "challan",
      lotId: "lot-19",
      partyId: "k-shafeeq",
      title: "Job-work challan for Shafeeq's studs",
      body: "Challan SW/DC/0193: 35.000 g of 22K studs sent to Shafeeq for stone setting. A draft only. Nothing is filed until you approve.",
      data: { challanNo: "SW/DC/0193", weight: "35.000" },
      createdAt: at("2026-11-30", "09:20"),
      confidence: 95,
    },
    {
      ...base,
      id: "act-5",
      kind: "payment_match",
      partyId: "k-shafeeq",
      title: "Match a payment of ₹5,400.00 to Shafeeq",
      body: "A pasted bank SMS shows ₹5,400.00 sent to Shafeeq on 29 Nov. It matches labour bill LB-0042 after TDS. Simulated bank feed.",
      data: { simulated: true, billNo: "LB-0042", amountPaise: 540000 },
      createdAt: at("2026-11-30", "09:45"),
      confidence: 79,
    },
    {
      ...base,
      id: "act-6",
      kind: "replan",
      lotId: "lot-22",
      partyId: "k-selvam",
      title: "Re-plan L-0022 22K temple chain: Selvam by 27 Dec",
      body: "நீங்கள் 2026-12-08 முதல் 2026-12-14 வரை வெளியே இருக்கிறீர்கள். 22K temple chain புதிய திட்டம்: 2026-12-27 க்குள் முடிக்கவும். முடியாவிட்டால் பதில் அனுப்பவும்.\n\nYou are away from 8 Dec to 14 Dec. New plan for the temple chain: please finish by 27 Dec.",
      reason: "Selvam is away 2026-12-08 to 2026-12-14, so the work now finishes about 2026-12-27, 7 days after 2026-12-20.",
      data: { oldDueDate: "2026-12-20", newDueDate: "2026-12-27", away: { from: "2026-12-08", to: "2026-12-14" }, projected: "2026-12-27", shortByDays: 0, language: "ta", note: "Tamil text is a draft for native-speaker review." },
      createdAt: at("2026-11-30", "09:50"),
      confidence: null,
    },
    // Decided elsewhere, so they left Needs you on their own (status resolved, with the reason).
    {
      ...base,
      status: "resolved",
      id: "act-7",
      kind: "alert",
      lotId: "lot-19",
      partyId: "k-shafeeq",
      title: "Shafeeq cannot be reached on WhatsApp",
      body: "Otto did not send the weight to confirm. Give Shafeeq this link in person or on a call.",
      reason: "Shafeeq has not agreed to WhatsApp messages from the workshop",
      data: { key: "withheld:w-19-1:self:confirm_weighing", purpose: "confirm_weighing", recipient: "self" },
      createdAt: at("2026-11-29", "16:10"),
      decidedAt: at("2026-11-29", "17:02"),
      resolvedWhy: "Confirmed by both sides. The weight is locked.",
      model: null,
      source: "rule",
      confidence: null,
    },
    {
      ...base,
      status: "resolved",
      id: "act-8",
      kind: "alert",
      partyId: "k-rahul",
      title: "Rahul's guardian cannot be reached on WhatsApp",
      body: "Otto did not send the guardian's consent request. Tell Rahul's guardian in person.",
      reason: "The guardian has not agreed to WhatsApp messages from the workshop",
      data: { key: "withheld:k-rahul:guardian:guardian_consent", purpose: "guardian_consent", recipient: "guardian" },
      createdAt: at("2026-11-27", "11:00"),
      decidedAt: at("2026-11-28", "09:15"),
      resolvedWhy: "The guardian agreed.",
      model: null,
      source: "rule",
      confidence: null,
    },
  ];
}

function seedAlerts(): BoardAlert[] {
  return [
    {
      id: "al-1",
      kind: "risk",
      title: "The bridal necklace is behind",
      body: "Biswajit returned the chain (38.200 g). The pendant has not started. Due Thu 10 Dec, wedding Mon 28 Dec.",
      lotId: "lot-17",
      partyId: "k-biswajit",
    },
    {
      id: "al-2",
      kind: "late",
      title: "Ramesh is 2 days late",
      body: "18K rings were due Sat 28 Nov. Otto AI drafted a reminder in Hindi for you to approve.",
      lotId: "lot-23",
      partyId: "k-ramesh",
    },
    {
      id: "al-3",
      kind: "settlement",
      title: "Manoj's November settlement",
      body: "Loss 2.190 g against 1.613 g allowed. Drafted for both of you to approve.",
      lotId: "lot-12",
      partyId: "k-manoj",
    },
    {
      id: "al-4",
      kind: "payment",
      title: "A payment to match",
      body: "₹5,400.00 seen in a pasted bank SMS. It looks like Shafeeq's bill.",
      partyId: "k-shafeeq",
      simulated: true,
    },
  ];
}

function seed(): Store {
  const parties = seedParties();
  const lots = seedLots();
  const weighings = seedWeighings(parties, lots);
  // The agreed weighing carries the disputed one's photo; it was not read off a scale.
  const agreed = weighings.find((w) => w.id === "w-105")!;
  Object.assign(agreed, { photoUrl: weighings.find((w) => w.id === "w-104")!.photoUrl, phoneReading: null, cloudReading: null });
  return {
    parties,
    lots,
    weighings,
    chains: buildChains(lots, weighings, parties),
    confirmTokens: {
      "demo-w120": "w-120",
      "demo-w130": "w-130",
      "demo-w141": "w-141",
      "demo-w170": "w-170",
      "demo-w151": "w-151",
      "demo-w161": "w-161",
      "demo-w104": "w-104",
      "demo-w105": "w-105",
    },
    accountTokens: {
      "demo-biswajit": "k-biswajit",
      "demo-manoj": "k-manoj",
      "demo-shafeeq": "k-shafeeq",
      "demo-ravi": "k-ravi",
      "demo-selvam": "k-selvam",
      "demo-ramesh": "k-ramesh",
      "demo-rahul": "k-rahul",
    },
    recordTokens: {
      "demo-record-biswajit": { partyId: "k-biswajit", viewer: "Sample Co-operative Bank", until: "2027-02-28" },
      "demo-record-ended": { partyId: "k-manoj", viewer: "Sample Finance", until: "2026-10-31", ended: true },
    },
    settlements: seedSettlements(),
    owedPaise: { "k-manoj": 717106, "k-shafeeq": 540000 },
    lossVerdictByParty: {
      "k-biswajit": null,
      "k-manoj": "over_terms",
      "k-shafeeq": "within_terms",
      "k-ravi": "within_terms",
      "k-selvam": null,
      "k-ramesh": "near_limit",
      "k-rahul": null,
    },
    actions: [touchAction(), ...seedActions()],
    alerts: seedAlerts(),
    disputes: disputes.seedDisputes(),
    clock: 0,
  };
}

// The store survives hot reloads in dev. In production it lives as long as
// the server process does; a reset brings back the sample workshop.
const globalStore = globalThis as unknown as { __ottoFakeStore?: Store };

function store(): Store {
  globalStore.__ottoFakeStore ??= seed();
  return globalStore.__ottoFakeStore;
}

function reset(): void {
  globalStore.__ottoFakeStore = seed();
  resetTrust();
  resetPlannerFixtures();
}

// Derived views (the fake API's own sums, using @otto/domain)

/** The sample store as fixtures-disputes.ts sees it. */
function disputeCtx(s: Store): disputes.DisputeCtx {
  return {
    disputes: s.disputes,
    weighings: s.weighings,
    lots: s.lots,
    parties: s.parties,
    confirmTokens: s.confirmTokens,
    ownerName: OWNER.name,
    workshopName: WORKSHOP.name,
    now: () => nowIso(s),
    event: (lotId, type, when, data) => {
      const chain = s.chains[lotId] ?? [];
      addEvent(chain, lotId, type, when, data);
      s.chains[lotId] = chain;
    },
    purity: (lotId) => purityText(s.lots.find((l) => l.id === lotId)!),
    lotTouch: (lotId) => formatTouch(lotTouchBp(s.lots.find((l) => l.id === lotId)!)),
  };
}

function party(s: Store, id: string): Party {
  const p = s.parties.find((x) => x.id === id);
  if (!p) throw new ApiError(404, "NOT_FOUND", "No such party");
  return p;
}

function lockedFor(s: Store): LockedWeighing[] {
  const out: LockedWeighing[] = [];
  for (const w of s.weighings) {
    if (w.status !== "locked" || !w.weight) continue;
    if (w.direction !== "issue" && w.direction !== "return") continue;
    const lot = s.lots.find((l) => l.id === w.lotId)!;
    const mg = parseWeight(w.weight);
    const scrap = w.direction === "return" && w.kind === "scrap";
    out.push({
      partyId: lot.karigarId,
      lotId: lot.id,
      direction: w.direction,
      grossMg: scrap ? 0 : mg,
      scrapMg: scrap ? mg : 0,
      purityPpt: lot.purityPpt,
      touchBp: w.touch?.bp ?? lotTouchBp(lot),
      stoneMg: w.direction === "return" && w.stones ? parseWeight(w.stones.weight) : 0,
      metal: lot.metal ?? "gold",
      // As the API does: a closed lot's loss is lost, not gold still held.
      lotClosed: lot.status === "closed",
    });
  }
  return out;
}

function balanceOf(s: Store, partyId: string, metal: "gold" | "silver" = "gold") {
  const b = balancesByParty(lockedFor(s), metal).get(partyId);
  return {
    heldFine: formatWeight(b?.heldFineMg ?? 0),
    issuedFine: formatWeight(b?.issuedFineMg ?? 0),
    returnedFine: formatWeight(b?.returnedFineMg ?? 0),
    lostFine: formatWeight(b?.lostFineMg ?? 0),
  };
}

function toLot(s: Store, seedLot: LotSeed): Lot {
  const p = party(s, seedLot.karigarId);
  const away = fakeLotAway({ status: seedLot.status, dueDate: seedLot.dueDate, karigar: { id: p.id, name: p.name } });
  const loss = lotLoss(lockedFor(s).filter((w) => w.lotId === seedLot.id));
  return {
    id: seedLot.id,
    ref: seedLot.ref,
    karigar: { id: p.id, name: p.name },
    item: seedLot.item,
    metal: seedLot.metal ?? "gold",
    purityPpt: seedLot.purityPpt,
    itemType: seedLot.itemType ?? "plain",
    touch: formatTouch(lotTouchBp(seedLot)),
    creditTouch: null,
    stones: loss.stoneMg === 0 && (seedLot.itemType ?? "plain") === "plain" ? null : { gross: formatWeight(loss.grossMg), stones: formatWeight(loss.stoneMg), net: formatWeight(loss.pieceMg) },
    fine: { issued: formatWeight(loss.issuedFineMg), returned: formatWeight(loss.returnedFineMg), out: formatWeight(loss.lossFineMg) },
    occasionDate: seedLot.plan?.occasion ?? null,
    dueDate: seedLot.dueDate,
    status: seedLot.status,
    issued: formatWeight(loss.issuedMg),
    returned: formatWeight(loss.pieceMg + loss.scrapMg),
    // As in the running API: the loss is final, and shown, only once the lot is closed with a piece back.
    loss:
      seedLot.status !== "closed" || loss.pieceMg === 0
        ? null
        : {
            issued: formatWeight(loss.issuedMg),
            piece: formatWeight(loss.pieceMg),
            scrap: formatWeight(loss.scrapMg),
            loss: formatWeight(loss.lossMg),
            lossBp: loss.lossBp,
            verdict: judgeLoss(loss, p.terms.wastageBp),
          },
    returnedSoFar: seedLot.status === "closed" ? null : { piece: formatWeight(loss.pieceMg), scrap: formatWeight(loss.scrapMg) },
    // Away days that push the work past its due date make it late before the date comes.
    risk: away ? "late" : seedLot.risk,
    away,
  };
}

function toLotDetail(s: Store, seedLot: LotSeed): LotDetail {
  return {
    ...toLot(s, seedLot),
    weighings: s.weighings.filter((w) => w.lotId === seedLot.id),
    plan: fakePlan(seedLot.id, seedLot.plan),
    touchCheck: touchCheckOf(s, seedLot),
  };
}

function consentOf(token: string, r: Store["recordTokens"][string]): Consent {
  const today = new Date().toISOString().slice(0, 10);
  const status = r.revokedAt ? "revoked" : r.ended || r.until < today ? "ended" : "active";
  return {
    id: token,
    viewer: r.viewer,
    until: r.until,
    grantedAt: r.grantedAt ?? "2026-11-01T10:00:00.000Z",
    revokedAt: r.revokedAt ?? null,
    status,
    link: status === "active" ? `/records/${token}` : null,
  };
}

function entriesFor(s: Store, partyId: string): AccountEntry[] {
  return s.weighings
    .filter((w) => w.status !== "blocked")
    .filter((w) => s.lots.find((l) => l.id === w.lotId)?.karigarId === partyId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((w) => {
      const lot = s.lots.find((l) => l.id === w.lotId)!;
      return {
        id: w.id,
        lot: { id: lot.id, ref: lot.ref, item: lot.item, purity: purityText(lot), metal: lot.metal ?? "gold", itemType: lot.itemType ?? "plain" },
        direction: w.direction,
        kind: w.kind,
        weight: w.weight,
        status: w.status,
        photoUrl: w.photoUrl,
        confirmations: w.confirmations ?? [],
        createdAt: w.createdAt,
        touch: w.touch,
        stones: w.stones,
        gross: w.gross,
        net: w.net,
        confirmUrl: w.status === "pending" ? confirmPathFor(s, w.id) : null,
        ...disputes.karigarDisputeFacts(disputeCtx(s), w.id),
      };
    });
}

/** The sample's confirm link for a weighing, as the running API signs one for each weight waiting for his OK. */
function confirmPathFor(s: Store, weighingId: string): string | null {
  const token = Object.entries(s.confirmTokens).find(([, id]) => id === weighingId)?.[0];
  return token ? `/c/${token}` : null;
}

const RISK_ORDER: Risk[] = ["on_track", "watch", "late"];

function board(s: Store): Board {
  const rows: BoardRow[] = s.parties
    .filter((p) => p.type === "karigar")
    .map((p) => {
      const open = s.lots.filter((l) => l.karigarId === p.id && l.status === "open");
      const dues = open.map((l) => l.dueDate).filter((d): d is string => !!d).sort();
      const risk = open.reduce<Risk>((worst, l) => (RISK_ORDER.indexOf(l.risk) > RISK_ORDER.indexOf(worst) ? l.risk : worst), "on_track");
      const balance = balanceOf(s, p.id);
      const silver = hasSilver(s, p.id) ? balanceOf(s, p.id, "silver") : null;
      return {
        party: { ...p, balance, silver },
        heldFine: balance.heldFine,
        heldFineSilver: silver?.heldFine ?? null,
        openLots: open.length,
        nextDue: dues[0] ?? null,
        risk,
        owedPaise: s.owedPaise[p.id] ?? 0,
        lossVerdict: s.lossVerdictByParty[p.id] ?? null,
      };
    });
  const heldMg = rows.reduce((sum, r) => sum + parseWeight(r.heldFine), 0);
  const silverRows = rows.filter((r) => r.heldFineSilver != null);
  const openLots = s.lots.filter((l) => l.status === "open");
  return {
    totals: {
      heldFine: formatWeight(heldMg),
      heldFineSilver: silverRows.length ? formatWeight(silverRows.reduce((sum, r) => sum + parseWeight(r.heldFineSilver!), 0)) : null,
      openLots: openLots.length,
      atRisk: openLots.filter((l) => l.risk !== "on_track").length,
      owedPaise: rows.reduce((sum, r) => sum + r.owedPaise, 0),
      needsYou: s.actions.filter((a) => a.status === "pending").length,
    },
    karigars: rows,
    alerts: [...disputes.disputeAlerts(disputeCtx(s)), ...s.alerts],
    lots: openLots.map((l) => toLot(s, l)).sort((a, b) => RISK_ORDER.indexOf(b.risk) - RISK_ORDER.indexOf(a.risk)),
  };
}

function nowIso(s: Store): string {
  s.clock += 1;
  return shift(at("2026-11-30", "11:00"), s.clock);
}

function decide(s: Store, weighingId: string, decision: Decision, via: string, note?: string): DecisionResult {
  const w = s.weighings.find((x) => x.id === weighingId);
  if (!w) throw new ApiError(404, "NOT_FOUND", "No such weighing");
  if (w.status !== "pending") throw new ApiError(409, "NOT_PENDING", "This weighing is not waiting for a confirmation");
  const lot = s.lots.find((l) => l.id === w.lotId)!;
  const p = party(s, lot.karigarId);
  const when = nowIso(s);
  w.confirmations = [...(w.confirmations ?? []), { side: "receiver", via, decision, at: when, name: p.name, note: note ?? null }];
  const chain = (s.chains[lot.id] ??= []);
  if (decision === "ok") {
    w.status = "locked";
    w.lockedAt = when;
    addEvent(chain, lot.id, "weighing.locked", when, { weighingId: w.id, weight: w.weight, via, by: p.name });
  } else {
    // As the running API: his Problem opens a dispute at the usual scale gap.
    w.status = "disputed";
    disputes.openDispute(disputeCtx(s), w, "karigar", note ?? "Marked as a problem", when);
  }
  return { id: w.id, status: w.status, simulated: via === "demo" || undefined };
}

function requireOwner(token: string | null | undefined): void {
  if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Sign in first");
}

export function createFakeApi(options: { token?: string | null } = {}): OttoApi {
  const token = options.token ?? null;
  const planner = createPlannerFake({
    token,
    accountParty: (t) => store().accountTokens[t] ?? null,
    openLots: (partyId) => store().lots.filter((l) => l.karigarId === partyId && l.status === "open").map((l) => ({ id: l.id, ref: l.ref, item: l.item, dueDate: l.dueDate })),
    lot: (id) => {
      const l = store().lots.find((x) => x.id === id);
      return l ? { id: l.id, ref: l.ref, item: l.item } : null;
    },
  });

  return {
    ...planner,
    async login(phone, password) {
      if (!phone.trim() || !password.trim()) throw new ApiError(400, "BAD_REQUEST", "Phone and password are needed");
      return { accessToken: FAKE_OWNER_TOKEN, user: OWNER };
    },
    async me() {
      requireOwner(token);
      return OWNER;
    },

    async listParties(type) {
      return store()
        .parties.filter((p) => !type || p.type === type)
        .map((p) => ({ ...p, ...trustPartyFields(trustBase(), p), balance: balanceOf(store(), p.id), voiceReceipts: fakeVoiceReceipts(p.id) }));
    },
    async getParty(id) {
      const s = store();
      const p = party(s, id);
      return {
        ...p,
        ...trustPartyFields(trustBase(), p),
        voiceReceipts: fakeVoiceReceipts(id),
        balance: balanceOf(s, id),
        openLots: s.lots.filter((l) => l.karigarId === id && l.status === "open").map((l) => toLot(s, l)),
        recent: s.weighings.filter((w) => s.lots.find((l) => l.id === w.lotId)?.karigarId === id),
        numberChange: money.pendingNumber(id),
      };
    },

    async listLots(query) {
      const s = store();
      return s.lots
        .filter((l) => !query?.status || l.status === query.status)
        .filter((l) => !query?.karigarId || l.karigarId === query.karigarId)
        .map((l) => toLot(s, l));
    },
    async getLot(id) {
      requireOwner(token);
      const s = store();
      const l = s.lots.find((x) => x.id === id);
      if (!l) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      return toLotDetail(s, l);
    },
    async getLotEvents(id) {
      requireOwner(token);
      const events = store().chains[id];
      if (!events) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      const v = verifyChain(events);
      // The sample keeps one chain per lot; the workshop's record is all of them together, as the API's verify counts it.
      const workshopLength = Object.values(store().chains).reduce((n, chain) => n + chain.length, 0);
      return { events, verify: v.ok ? { ok: true, length: workshopLength } : { ok: false, brokenAtSeq: v.brokenAtSeq, reason: v.reason } };
    },
    async getLotEvidence(id) {
      const lot = await this.getLot(id);
      const chain = await this.getLotEvents(id);
      const record = JSON.parse(
        JSON.stringify({
          lot: { id: lot.id, ref: lot.ref, item: lot.item, karigar: lot.karigar, purityPpt: lot.purityPpt, status: lot.status, issued: lot.issued, returned: lot.returned, loss: lot.loss },
          weighings: lot.weighings.map((w) => ({ id: w.id, direction: w.direction, kind: w.kind, weight: w.weight, status: w.status, confirmations: w.confirmations })),
          events: chain.events.map((e) => ({ seq: e.seq, prevHash: e.prevHash, hash: e.hash, payload: e.payload })),
        }),
      ) as unknown;
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(record)));
      const recordSha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      return {
        format: "otto-evidence/1",
        generatedAt: new Date().toISOString(),
        record,
        integrity: { algorithm: "SHA-256", recordSha256, workshopChain: { verify: chain.verify } },
        producedFrom: "Sample data in the web's fixtures mode.",
      };
    },

    async getWeighing(id) {
      const w = store().weighings.find((x) => x.id === id);
      if (!w) throw new ApiError(404, "NOT_FOUND", "Weighing not found");
      return w;
    },

    async getConfirm(t) {
      const s = store();
      const given = money.moneyForToken(t);
      if (given) {
        const p = party(s, given.partyId);
        const accountToken = Object.entries(s.accountTokens).find(([, id]) => id === p.id)?.[0];
        return {
          subject: "money",
          party: { id: p.id, name: p.name, language: p.language },
          money: { id: given.id, kind: given.kind, amountPaise: given.amountPaise, amountText: given.amountText, date: given.date, note: given.note, status: given.status, createdAt: given.createdAt, mode: given.mode ?? null, reference: given.reference ?? null, tdsText: given.tdsText ?? null },
          workshop: { name: WORKSHOP.name },
          accountUrl: accountToken ? `/a?t=${accountToken}` : undefined,
        };
      }
      const weighingId = s.confirmTokens[t];
      if (!weighingId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      const w = s.weighings.find((x) => x.id === weighingId)!;
      const lot = s.lots.find((l) => l.id === w.lotId)!;
      const p = party(s, lot.karigarId);
      const accountToken = Object.entries(s.accountTokens).find(([, id]) => id === p.id)?.[0];
      const view: ConfirmView = {
        party: { id: p.id, name: p.name, language: p.language },
        weighing: { id: w.id, direction: w.direction, kind: w.kind, weight: w.weight, status: w.status, photoUrl: w.photoUrl, createdAt: w.createdAt, touch: w.touch, stones: w.stones, gross: w.gross, net: w.net, fine: w.fine },
        lot: { id: lot.id, ref: lot.ref, item: lot.item, purity: purityText(lot), dueDate: lot.dueDate, metal: lot.metal ?? "gold", itemType: lot.itemType ?? "plain" },
        accountUrl: accountToken ? `/a?t=${accountToken}` : undefined,
        from: { name: WORKSHOP.name },
        ...confirmTrustFields(trustBase(), p.id),
        ...disputes.karigarDisputeFacts(disputeCtx(s), w.id),
      };
      return view;
    },
    async postConfirm(t, body) {
      const s = store();
      const given = money.moneyForToken(t);
      if (given) return money.decideMoney(given.id, body.decision, "link", body.note) as DecisionResult;
      const weighingId = s.confirmTokens[t];
      if (!weighingId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      const lot = s.lots.find((l) => l.id === s.weighings.find((w) => w.id === weighingId)?.lotId);
      if (lot) assertCanConfirm(trustBase(), lot.karigarId);
      return decide(s, weighingId, body.decision, "link", body.note);
    },
    async benchConfirm(body) {
      const s = store();
      if (body.moneyId) {
        const e = money.listMoney().find((x) => x.id === body.moneyId);
        if (!e) throw new ApiError(404, "NOT_FOUND", "Money entry not found");
        if (e.partyId !== body.partyId) throw new ApiError(400, "WRONG_PERSON", "This entry is for someone else");
        if (body.pin !== SAMPLE_PIN) throw new ApiError(401, "BAD_PIN", "Wrong PIN");
        return money.decideMoney(e.id, body.decision ?? "ok", "bench");
      }
      if (body.numberChangeId) {
        const c = money.benchNumber(party(s, body.partyId), body.numberChangeId, body.decision ?? "ok", body.pin === SAMPLE_PIN);
        return { id: c.id, status: c.status };
      }
      const w = s.weighings.find((x) => x.id === body.weighingId);
      const lot = w && s.lots.find((l) => l.id === w.lotId);
      if (!w || !lot) throw new ApiError(404, "NOT_FOUND", "Weighing not found");
      if (lot.karigarId !== body.partyId) throw new ApiError(400, "WRONG_PERSON", "This weighing is for someone else");
      if (body.pin !== SAMPLE_PIN) throw new ApiError(401, "BAD_PIN", "Wrong PIN");
      assertCanConfirm(trustBase(), lot.karigarId);
      return decide(s, w.id, body.decision ?? "ok", "bench");
    },
    async benchWaiting(workshopId) {
      const s = store();
      if (workshopId !== FAKE_WORKSHOP_ID) return [];
      const rows: BenchWaiting[] = [];
      for (const w of s.weighings.filter((x) => x.status === "pending")) {
        const lot = s.lots.find((l) => l.id === w.lotId)!;
        const p = party(s, lot.karigarId);
        rows.push({
          weighingId: w.id,
          party: { id: p.id, name: p.name, hasPin: true },
          direction: w.direction,
          kind: w.kind,
          weight: w.weight,
          lot: { ref: lot.ref, item: lot.item },
          ...benchFlags(trustBase(), p.id),
        });
      }
      return rows;
    },

    async getAccount(t) {
      const s = store();
      const partyId = s.accountTokens[t];
      if (!partyId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      const p = party(s, partyId);
      const balance = balanceOf(s, partyId);
      const silver = hasSilver(s, partyId) ? balanceOf(s, partyId, "silver") : null;
      const account: Account = {
        party: { ...p, ...trustPartyFields(trustBase(), p), balance, silver, voiceReceipts: fakeVoiceReceipts(partyId) },
        balance,
        silver,
        lots: s.lots.filter((l) => l.karigarId === partyId).map((l) => toLot(s, l)),
        entries: entriesFor(s, partyId),
        // Paid and left on a settlement he approved, as the API sends it.
        settlements: (s.settlements[partyId] ?? []).map((st) => {
          const owner = money.listSettlements(partyId).find((x) => x.id === st.id);
          return owner?.payment ? { ...st, payment: owner.payment } : st;
        }),
        // Money still waiting for his OK carries its own answer link.
        money: money.listMoney({ partyId }).map((e) => {
          const t = Object.entries(money.moneyStore().tokens).find(([, id]) => id === e.id)?.[0];
          return { ...e, confirmUrl: e.status === "pending" && t ? `/c/${t}` : null };
        }),
      };
      return account;
    },
    async listConsents(t) {
      const s = store();
      const partyId = s.accountTokens[t];
      if (!partyId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      return Object.entries(s.recordTokens)
        .filter(([, r]) => r.partyId === partyId)
        .map(([token, r]) => consentOf(token, r))
        .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));
    },
    async grantConsent(t, body) {
      const s = store();
      const partyId = s.accountTokens[t];
      if (!partyId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      if (body.until <= new Date().toISOString().slice(0, 10)) throw new ApiError(400, "BAD_DATE", "The end date must be after today");
      assertGuardianOk(trustBase(), partyId);
      assertShareWords(body);
      const token = `demo-record-${Math.random().toString(36).slice(2, 10)}`;
      s.recordTokens[token] = { partyId, viewer: body.viewer, until: body.until, grantedAt: new Date().toISOString() };
      return { consentId: token, viewer: body.viewer, until: body.until, link: `/records/${token}` };
    },
    async revokeConsent(t, id) {
      const s = store();
      const partyId = s.accountTokens[t];
      const r = s.recordTokens[id];
      if (!partyId || !r || r.partyId !== partyId) throw new ApiError(404, "NOT_FOUND", "Consent not found");
      r.ended = true;
      r.revokedAt ??= new Date().toISOString();
      return consentOf(id, r);
    },
    async exportAccount(t) {
      const s = store();
      const partyId = s.accountTokens[t];
      if (!partyId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      const p = party(s, partyId);
      return {
        exportedAt: new Date().toISOString(),
        party: { name: p.name, type: p.type, language: p.language, whatsapp: p.whatsapp, terms: p.terms },
        lots: s.lots.filter((l) => l.karigarId === partyId).map((l) => toLot(s, l)),
        weighings: entriesFor(s, partyId),
        settlements: s.settlements[partyId] ?? [],
        consents: Object.entries(s.recordTokens)
          .filter(([, r]) => r.partyId === partyId)
          .map(([token, r]) => ({ ...consentOf(token, r), link: undefined })),
        ...trustExport(trustBase(), partyId),
        note: "Sample data.",
      };
    },
    async decideSettlement(t, id, body) {
      const s = store();
      const partyId = s.accountTokens[t];
      if (!partyId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      const st = (s.settlements[partyId] ?? []).find((x) => x.id === id);
      if (!st) throw new ApiError(404, "NOT_FOUND", "Settlement not found");
      assertGuardianOk(trustBase(), partyId);
      st.status = body.decision === "approve" ? "approved" : "questioned";
      st.note = body.note;
      return st;
    },

    async getBoard() {
      requireOwner(token);
      return board(store());
    },

    async listAgentActions(status) {
      requireOwner(token);
      // As the API: resolved items only when asked for.
      return store().actions.filter((a) => (status ? a.status === status : a.status !== "resolved"));
    },
    async approveAgentAction(id, body) {
      requireOwner(token);
      const a = store().actions.find((x) => x.id === id);
      if (!a) throw new ApiError(404, "NOT_FOUND", "Draft not found");
      if (body?.editedText) a.body = body.editedText;
      a.status = "approved";
      return a;
    },
    async rejectAgentAction(id) {
      requireOwner(token);
      const a = store().actions.find((x) => x.id === id);
      if (!a) throw new ApiError(404, "NOT_FOUND", "Draft not found");
      a.status = "rejected";
      return a;
    },
    async runAgent() {
      requireOwner(token);
      return { started: true, simulated: true };
    },

    async createDispute(body) {
      requireOwner(token);
      const s = store();
      const w = s.weighings.find((x) => x.id === body.weighingId);
      if (!w) throw new ApiError(404, "NOT_FOUND", "Weighing not found");
      if (w.status !== "pending") throw new ApiError(409, "NOT_PENDING", "Only a weighing waiting for a confirmation can be disputed. A locked one is corrected by a new entry.");
      w.status = "disputed";
      const ctx = disputeCtx(s);
      const d = disputes.openDispute(ctx, w, "workshop", body.reason, nowIso(s));
      return disputes.listDisputes(ctx).find((x) => x.id === d.id)!;
    },
    async listDisputes(query) {
      requireOwner(token);
      return disputes.listDisputes(disputeCtx(store()), query);
    },
    async getDispute(id) {
      requireOwner(token);
      return disputes.disputeDetail(disputeCtx(store()), id);
    },
    async advanceDispute(id, body) {
      requireOwner(token);
      return disputes.advanceDispute(disputeCtx(store()), id, body);
    },
    async recordAssay(id, body) {
      requireOwner(token);
      return disputes.recordAssay(disputeCtx(store()), id, body);
    },
    async closeDispute(id, body) {
      requireOwner(token);
      return disputes.closeDispute(disputeCtx(store()), id, body);
    },
    async getRecord(t) {
      const s = store();
      const rec = s.recordTokens[t];
      if (!rec) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      if (rec.ended) throw new ApiError(403, "CONSENT_ENDED", "This record is no longer shared");
      // The same summary the running API sends (apps/api records.ts), from the sample store.
      const p = party(s, rec.partyId);
      const locked = lockedFor(s).filter((w) => w.partyId === rec.partyId);
      const lots = s.lots.filter((l) => l.karigarId === rec.partyId);
      const returns = s.weighings.filter((w) => w.status === "locked" && w.direction === "return" && w.kind === "piece");
      let delivered = 0;
      let onTime = 0;
      for (const l of lots) {
        const first = returns.filter((w) => w.lotId === l.id).map((w) => w.createdAt.slice(0, 10)).sort()[0];
        if (!first) continue;
        delivered += 1;
        if (!l.dueDate || first <= l.dueDate) onTime += 1;
      }
      // As the running API does: wastage is judged only on closed lots, where the loss is final. A lot with
      // only part of the work back (Biswajit's chain without the pendant) would otherwise read as 38% lost.
      const closed = new Set(lots.filter((l) => l.status === "closed").map((l) => l.id));
      const loss = lotLoss(locked.filter((w) => closed.has(w.lotId)));
      const disputed = entriesFor(s, rec.partyId).filter((e) => e.status === "disputed").length;
      const view: RecordView = {
        party: { name: p.name, type: p.type },
        goldHandled: formatWeight(locked.filter((w) => w.direction === "issue" && (w.metal ?? "gold") === "gold").reduce((sum, w) => sum + w.grossMg, 0)),
        lotsDelivered: delivered,
        onTimePercent: delivered ? Math.round((onTime * 100) / delivered) : null,
        wastage: loss.issuedMg ? { lossBp: loss.lossBp, agreedBp: p.terms.wastageBp } : null,
        disputes: { total: disputed, open: disputed },
        since: "2026-10-01",
        everyEntrySignedByBothSides: true,
        consent: { viewer: rec.viewer, until: rec.until },
        lenderConnection: { simulated: true },
      };
      return view;
    },

    async demoReset() {
      reset();
      money.resetMoney();
      return { workshopId: FAKE_WORKSHOP_ID, simulated: true };
    },
    async demoSession() {
      return { accessToken: FAKE_OWNER_TOKEN, user: OWNER, simulated: true };
    },
    async simulateReply(body) {
      const note = body.decision === "problem" ? "Simulated: the karigar tapped Problem" : undefined;
      if (body.moneyId) return money.decideMoney(body.moneyId, body.decision, "demo", note);
      const s = store();
      const lot = s.lots.find((l) => l.id === s.weighings.find((w) => w.id === body.weighingId)?.lotId);
      if (lot) assertCanConfirm(trustBase(), lot.karigarId);
      return decide(s, body.weighingId ?? "", body.decision, "demo", note);
    },

    async recordMoney(body) {
      requireOwner(token);
      return money.recordMoney(party(store(), body.partyId), body, "2026-11-30");
    },
    async listMoney(query) {
      requireOwner(token);
      return money.listMoney(query);
    },
    async listSettlements(partyId) {
      requireOwner(token);
      return money.listSettlements(partyId);
    },
    async getSettlement(id) {
      requireOwner(token);
      return money.getSettlement(id);
    },
    async recordPayment(settlementId, body) {
      requireOwner(token);
      const st = money.getSettlement(settlementId);
      return money.recordPayment(party(store(), st.partyId), settlementId, body, "2026-11-30");
    },
    async updatePartyTerms(id, terms) {
      requireOwner(token);
      const p = party(store(), id);
      p.terms = { ...p.terms, ...terms };
      return p;
    },
    async settlementPreview(partyId) {
      requireOwner(token);
      const s = store();
      const p = party(s, partyId);
      // Labour on confirmed returns not settled yet, on his terms; then money he signed for, line by line.
      const locked = lockedFor(s).filter((w) => w.partyId === partyId && !money.moneyStore().settledLots.includes(w.lotId));
      const lotIds = [...new Set(locked.filter((w) => w.direction === "return" && w.grossMg > 0).map((w) => w.lotId))];
      const result = settle(
        lotIds.map((lotId) => {
          const lot = s.lots.find((l) => l.id === lotId)!;
          const ws = locked.filter((w) => w.lotId === lotId);
          return {
            lotId,
            ref: lot.ref,
            item: lot.item,
            metal: lot.metal ?? "gold",
            issuedMg: ws.filter((w) => w.direction === "issue").reduce((sum, w) => sum + w.grossMg, 0),
            pieceMg: ws.filter((w) => w.direction === "return").reduce((sum, w) => sum + w.grossMg, 0),
            scrapMg: ws.filter((w) => w.direction === "return").reduce((sum, w) => sum + w.scrapMg, 0),
          };
        }),
        { labourPaisePerGram: p.terms.labourPaisePerGram, silverLabourPaisePerGram: p.terms.silverLabourPaisePerGram ?? null, wastageBp: p.terms.wastageBp, wastageIsWage: false },
      );
      const net = money.netFor(partyId, result.labourTotal);
      const line = (l: { id: string }) => money.moneyLineOf(money.listMoney().find((e) => e.id === l.id)!);
      return {
        party: { id: p.id, name: p.name },
        lines: result.lines.map((l) => ({
          ref: l.ref,
          item: l.item,
          metal: l.metal,
          issued: formatWeight(l.issuedMg),
          piece: formatWeight(l.pieceMg),
          scrap: formatWeight(l.scrapMg),
          labour: formatRupees(l.labour),
          rate: l.labourRatePaise == null ? null : `${formatRupees(l.labourRatePaise)}/g`,
          labourMissing: l.labourMissing,
        })),
        silverLabourMissing: result.silverLabourMissing,
        labour: formatRupees(result.labourTotal),
        labourPaise: result.labourTotal,
        money: { lines: net.lines.map(line), deductedPaise: net.deductedPaise, deducted: formatRupees(net.deductedPaise), waiting: net.waiting.map(line), disputed: net.disputed.map(line) },
        netPaise: net.netPaise,
        net: formatRupees(net.netPaise),
        saved: formatWeight(result.savedMg),
        over: formatWeight(result.overMg),
        wastageIsWage: false,
      };
    },
    async benchMoney(workshopId) {
      return workshopId === FAKE_WORKSHOP_ID ? money.benchMoney(store().parties) : [];
    },
    async proposeNumber(partyId, whatsapp) {
      requireOwner(token);
      return money.proposeNumber(party(store(), partyId), whatsapp);
    },
    async forceNumber(partyId, reason) {
      requireOwner(token);
      return money.forceNumber(party(store(), partyId), reason);
    },
    async benchNumbers(workshopId) {
      return workshopId === FAKE_WORKSHOP_ID ? money.benchNumbers(store().parties) : [];
    },

    ...createFakeTrustApi(token, trustBase()),
  };
}

/** The sample store as fixtures-trust.ts sees it. */
function trustBase(): TrustBase {
  return {
    workshopName: WORKSHOP.name,
    party: (id) => party(store(), id),
    parties: () => store().parties,
    accountParty: (t) => store().accountTokens[t] ?? null,
    confirmParty: (t) => {
      const s = store();
      const w = s.weighings.find((x) => x.id === s.confirmTokens[t]);
      return s.lots.find((l) => l.id === w?.lotId)?.karigarId ?? null;
    },
    lot: (id) => {
      const l = store().lots.find((x) => x.id === id);
      return l ? { id: l.id, ref: l.ref, karigarId: l.karigarId } : null;
    },
    weighings: () => store().weighings,
    pinOk: (_partyId, pin) => pin === SAMPLE_PIN,
    now: () => nowIso(store()),
  };
}

// Touch, stones and silver (appended so the sample workshop shows them in fixtures mode)

function lotTouchBp(lot: LotSeed): number {
  return lot.touch ? parseTouch(lot.touch) : lot.purityPpt * 10;
}

function purityText(lot: LotSeed): string {
  if (lot.metal === "silver") return `silver ${lot.purityPpt}`;
  return lot.purityPpt === 750 ? "18K" : "22K";
}

/** Touch, stones, gross, net and fine for a seeded weighing, as the running API sends them. */
function extrasFor(seedW: WeighingSeed, lot: LotSeed): Pick<Weighing, "touch" | "stones" | "gross" | "net" | "fine"> {
  const blocked = seedW.status === "blocked";
  const touchBp = seedW.touch ? parseTouch(seedW.touch) : lotTouchBp(lot);
  const stoneMg = seedW.stoneCarats ? parseCarats(seedW.stoneCarats) : null;
  const gross = blocked ? null : parseWeight(seedW.phone);
  const net = gross == null ? null : seedW.direction === "return" && seedW.kind === "piece" ? gross - (stoneMg ?? 0) : gross;
  return {
    touch: { value: formatTouch(touchBp), bp: touchBp, measured: !!seedW.touch, slipUrl: seedW.touch ? `/sample-slip?touch=${encodeURIComponent(formatTouch(touchBp))}` : null },
    stones: stoneMg == null ? null : { count: seedW.stoneCount ?? null, weight: formatWeight(stoneMg), carats: formatCarats(stoneMg) },
    gross: gross == null ? null : formatWeight(gross),
    net: net == null ? null : formatWeight(net),
    fine: net == null ? null : formatWeight(fineFromTouch(net, touchBp)),
  };
}

function hasSilver(s: Store, partyId: string): boolean {
  return s.lots.some((l) => l.karigarId === partyId && l.metal === "silver");
}

/** The touch given out on a lot against the lowest touch tested on a returned piece. */
function touchCheckOf(s: Store, lot: LotSeed): LotDetail["touchCheck"] {
  const ws = s.weighings.filter((w) => w.lotId === lot.id && w.status !== "blocked" && w.weight);
  const issued = averageTouch(ws.filter((w) => w.direction === "issue").map((w) => ({ weightMg: parseWeight(w.weight!), touchBp: w.touch?.bp ?? lotTouchBp(lot) })));
  if (issued == null) return null;
  const tested = ws.filter((w) => w.direction === "return" && w.kind === "piece" && w.touch?.measured).map((w) => w.touch!.bp);
  const tolerance = 40;
  if (!tested.length) return { issued: formatTouch(issued), returned: null, tolerance: formatTouch(tolerance), verdict: null };
  const lowest = Math.min(...tested);
  return { issued: formatTouch(issued), returned: formatTouch(lowest), tolerance: formatTouch(tolerance), verdict: judgeTouch(issued, lowest, tolerance) };
}

function touchAction(): AgentAction {
  return {
    id: "act-touch",
    kind: "alert",
    lotId: "lot-22",
    partyId: "k-selvam",
    title: "Touch short on L-0022: 91.20 back against 91.70 given",
    body: "Selvam's return tested 91.20, below the 91.70 given out by more than the agreed 0.40. Ask for a second test, or send a sample for melt and fire assay at the centre you both named.",
    data: { key: "touch:w-141", weighingId: "w-141", issued: "91.70", returned: "91.20", tolerance: "0.40" },
    status: "pending",
    model: null,
    confidence: null,
    source: "rule",
    reason: "Touch 91.20 is below the 91.70 given out, by more than the agreed 0.40.",
    createdAt: at("2026-11-30", "10:41"),
  };
}

// Papers (appended): a read-only view of the sample workshop for fixtures-papers.ts.

/** Lots, people, weighings and the locked ledger of the sample store, for the fake papers API. */
export function papersFixtureView() {
  const s = store();
  return {
    workshopName: WORKSHOP.name,
    parties: s.parties,
    lots: s.lots.map((l) => ({ id: l.id, ref: l.ref, item: l.item, karigarId: l.karigarId, metal: l.metal ?? ("gold" as const), purityPpt: l.purityPpt, status: l.status, touchBp: lotTouchBp(l) })),
    weighings: s.weighings,
    locked: lockedFor(s),
  };
}
