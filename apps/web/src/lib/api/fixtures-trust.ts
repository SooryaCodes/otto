/**
 * Fixtures mode, trust batch: the privacy notice, WhatsApp opt-ins, a guardian's OK for a person
 * under 18, complaints with their 90-day clock, and what WhatsApp messages cost.
 *
 * Like fixtures.ts, this plays the API's part, so it uses @otto/domain for the legal texts (their
 * hashes are real), the gates, the complaint clock and message prices. Placeholder names and
 * numbers only. State lives beside the sample store and is reset with it.
 */
import {
  NOTICE_VERSION,
  SERVICE_WINDOW_HOURS,
  billingMonth,
  chooseRoute,
  confirmGate,
  formatRupees,
  grievanceClock,
  grievanceDueDate,
  guardianWords,
  isTextLang,
  matchesShown,
  meterOf,
  optInStatus,
  optInWords,
  priceMessages,
  privacyNotice,
  shareWords,
  windowOpenUntil,
  type MessageCategory,
  type MessageRates,
  type PersonState,
  type ShownText as DomainShownText,
} from "@otto/domain";
import { SAMPLE_VOICE_MIME, SAMPLE_VOICE_PATH, sampleVoiceWav } from "@/lib/sample-voice";
import { ApiError, type OttoApi } from "./client";
import type {
  AccountPrivacy,
  ConfirmGate,
  Grievance,
  GrievanceVia,
  GuardianStatus,
  Language,
  MessageMeterView,
  OptInChannel,
  OwnerGrievance,
  Party,
  TextAck,
  VoiceIntent,
  VoiceNote,
  Weighing,
} from "./types";

/** What this module needs from the sample store in fixtures.ts. */
export interface TrustBase {
  workshopName: string;
  /** Throws 404 when there is no such party. */
  party(id: string): Party;
  parties(): Party[];
  accountParty(t: string): string | null;
  confirmParty(token: string): string | null;
  lot(id: string): { id: string; ref: string; karigarId: string } | null;
  weighings(): Weighing[];
  pinOk(partyId: string, pin: string): boolean;
  /** The sample clock: 30 Nov 2026, a minute later on each call. */
  now(): string;
}

/** The sample workshop's day and time, as in fixtures.ts. */
const TODAY = "2026-11-30";
const NOW = "2026-11-30T11:00:00+05:30";

const RATES: MessageRates & { source: string } = {
  utilityPaisePer1000: 11500,
  servicePaisePer1000: 11500,
  serviceFreePerMonth: 1000,
  gstBp: 1800,
  source: "Sample rates in fixtures mode: utility templates and service messages at ₹0.115 each, the first 1,000 service messages a month free, 18% GST.",
};

interface GuardianRow {
  name: string;
  whatsapp: string;
  status: GuardianStatus;
  decidedAt: string | null;
  optIn: "in" | "out" | "none";
  token: string;
}

interface OptInRow {
  status: "in" | "out";
  at: string;
  channel: OptInChannel;
  version: string;
  phone: string;
}

interface GrievanceRow {
  id: string;
  partyId: string;
  lotId: string | null;
  text: string;
  via: GrievanceVia;
  raisedAt: string;
  answer: string | null;
  answeredAt: string | null;
  audioUrl: string | null;
}

interface VoiceRow {
  id: string;
  partyId: string;
  lotId: string;
  weighingId: string | null;
  at: string;
  transcript: string;
  intent: VoiceIntent;
  readBack: { body: string; at: string; status: string } | null;
}

interface TrustState {
  under18: Record<string, boolean>;
  guardians: Record<string, GuardianRow>;
  noticeRead: Record<string, { version: string; at: string; lang: Language }>;
  optIn: Record<string, OptInRow>;
  grievances: GrievanceRow[];
  voiceNotes: VoiceRow[];
  seq: number;
}

function ist(date: string, time: string): string {
  return `${date}T${time}:00+05:30`;
}

function seedTrust(base: TrustBase): TrustState {
  const adults = base.parties().filter((p) => p.type === "karigar" && p.id !== "k-rahul");
  const noticeRead: TrustState["noticeRead"] = {};
  for (const p of adults) noticeRead[p.id] = { version: NOTICE_VERSION, at: ist("2026-11-28", "09:30"), lang: p.language };

  // Every adult karigar agreed to WhatsApp messages except Shafeeq, so his messages go link only.
  const optIn: TrustState["optIn"] = {};
  const agreed: Array<[string, OptInChannel, string]> = [
    ["k-ravi", "in_person", ist("2026-11-28", "10:05")],
    ["k-biswajit", "whatsapp", ist("2026-11-28", "10:40")],
    ["k-manoj", "paper", ist("2026-11-28", "11:15")],
    ["k-selvam", "in_person", ist("2026-11-28", "12:00")],
    ["k-ramesh", "link", ist("2026-11-28", "18:20")],
  ];
  for (const [id, channel, at] of agreed) {
    const p = adults.find((x) => x.id === id);
    if (!p) continue;
    optIn[id] = { status: "in", at, channel, version: optInWords(p.language, base.workshopName).version, phone: p.whatsapp };
  }

  return {
    under18: { "k-rahul": true },
    guardians: {
      "k-rahul": { name: "Tapan", whatsapp: "+911000000007", status: "pending", decidedAt: null, optIn: "none", token: "demo-guardian-rahul" },
    },
    noticeRead,
    optIn,
    grievances: [
      {
        id: "gr-1",
        partyId: "k-biswajit",
        lotId: "lot-17",
        text: "Complaint: the October settlement counted wastage on the gross weight, not on the pure gold. Please check it.",
        via: "whatsapp",
        raisedAt: ist("2026-11-20", "19:40"),
        answer: null,
        answeredAt: null,
        audioUrl: null,
      },
      {
        id: "gr-2",
        partyId: "k-manoj",
        lotId: "lot-12",
        text: "The scrap photo for the bangles was not clear. Please weigh it again in front of me.",
        via: "voice",
        raisedAt: ist("2026-11-19", "08:10"),
        answer: "Weighed again with you on 21 Nov: the same 0.840 g. The new photo is on lot L-0012.",
        answeredAt: ist("2026-11-21", "17:05"),
        audioUrl: SAMPLE_VOICE_PATH,
      },
    ],
    voiceNotes: [
      {
        id: "vn-1",
        partyId: "k-ravi",
        lotId: "lot-21",
        weighingId: "w-130",
        at: ist("2026-11-30", "10:20"),
        transcript: "ശരി, 50.120 ഗ്രാം കിട്ടി.",
        intent: "ok",
        readBack: {
          body: "നിങ്ങൾ പറഞ്ഞത്: ശരി, 50.120 g, ലോട്ട് L-0021. ഉറപ്പിക്കാൻ ലിങ്കിലോ ബെഞ്ചിലോ OK അമർത്തുക.",
          at: ist("2026-11-30", "10:21"),
          status: "delivered",
        },
      },
      {
        id: "vn-2",
        partyId: "k-manoj",
        lotId: "lot-12",
        weighingId: "w-096",
        at: ist("2026-11-19", "08:10"),
        transcript: "പരാതി: സ്ക്രാപ്പിന്റെ ഫോട്ടോ വ്യക്തമല്ല. എന്റെ മുന്നിൽ വീണ്ടും തൂക്കണം.",
        intent: "complaint",
        readBack: {
          body: "നിങ്ങളുടെ പരാതി കിട്ടി. 90 ദിവസത്തിനുള്ളിൽ വർക്ക്ഷോപ്പ് മറുപടി നൽകും.",
          at: ist("2026-11-19", "08:11"),
          status: "read",
        },
      },
    ],
    seq: 0,
  };
}

const globalTrust = globalThis as unknown as { __ottoFakeTrust?: TrustState };

function state(base: TrustBase): TrustState {
  globalTrust.__ottoFakeTrust ??= seedTrust(base);
  return globalTrust.__ottoFakeTrust;
}

/** Called by the sample store's reset, so the next read seeds again. */
export function resetTrust(): void {
  globalTrust.__ottoFakeTrust = undefined;
}

// Gates

function personState(st: TrustState, partyId: string): PersonState {
  const under18 = st.under18[partyId] ?? false;
  return {
    under18,
    guardianStatus: under18 ? (st.guardians[partyId]?.status ?? "pending") : null,
    noticeVersion: st.noticeRead[partyId]?.version ?? null,
  };
}

/** What GET /confirm/:token adds: may this person confirm now? */
export function trustGate(base: TrustBase, partyId: string): ConfirmGate {
  const person = personState(state(base), partyId);
  return {
    notice: person.noticeVersion === NOTICE_VERSION ? "ok" : "needed",
    guardian: person.under18 ? (person.guardianStatus ?? "pending") : "not_needed",
    ok: confirmGate(person).ok,
  };
}

/** The fields GET /confirm/:token adds. */
export function confirmTrustFields(base: TrustBase, partyId: string): { gate: ConfirmGate; noticeVersion: string } {
  return { gate: trustGate(base, partyId), noticeVersion: NOTICE_VERSION };
}

/** A weight OK or Problem: the guardian's OK first, then the notice. 403 when shut. */
export function assertCanConfirm(base: TrustBase, partyId: string): void {
  const gate = confirmGate(personState(state(base), partyId));
  if (!gate.ok) throw new ApiError(403, gate.code, gate.message);
}

/** A settlement or a record share by a person under 18 needs the guardian's OK. */
export function assertGuardianOk(base: TrustBase, partyId: string): void {
  const person = personState(state(base), partyId);
  if (!person.under18 || person.guardianStatus === "confirmed") return;
  const refused = person.guardianStatus === "refused";
  throw new ApiError(403, refused ? "GUARDIAN_REFUSED" : "GUARDIAN_PENDING", refused ? "The guardian said no." : "The guardian's OK is needed first.");
}

/** What GET /bench/:workshopId/waiting adds to each row. */
export function benchFlags(base: TrustBase, partyId: string): { noticeNeeded: boolean; guardianPending: boolean } {
  const person = personState(state(base), partyId);
  return {
    noticeNeeded: person.noticeVersion !== NOTICE_VERSION,
    guardianPending: person.under18 && person.guardianStatus !== "confirmed",
  };
}

/** The share words a karigar saw next to "Share my record", checked when the page sends them. */
export function assertShareWords(body: { lang?: string; textVersion?: string; textSha256?: string }): void {
  if (!body.textVersion && !body.textSha256) return;
  if (!isTextLang(body.lang)) throw new ApiError(400, "BAD_REQUEST", "Which language were the words in?");
  if (!matchesShown(shareWords(body.lang), { version: body.textVersion ?? "", sha256: body.textSha256 ?? "" })) {
    throw new ApiError(409, "TEXT_CHANGED", "The words changed. Show them again.");
  }
}

/** The fields Party gains in this batch. */
export function trustPartyFields(base: TrustBase, p: Party): Pick<Party, "under18" | "guardian" | "whatsappOptIn" | "notice" | "windowOpenUntil"> {
  const st = state(base);
  const g = st.guardians[p.id];
  const o = st.optIn[p.id];
  const read = st.noticeRead[p.id];
  const status = optInStatus({ status: o?.status ?? null, phone: o?.phone ?? null }, p.whatsapp);
  const open = windowOpenUntil(lastInbound(base, st, p.id), NOW);
  return {
    under18: st.under18[p.id] ?? false,
    guardian: g ? { name: g.name, whatsapp: g.whatsapp, status: g.status, decidedAt: g.decidedAt, optIn: g.optIn } : null,
    whatsappOptIn: { status, at: o?.at ?? null, channel: o?.channel ?? null, version: o?.version ?? null },
    notice: { version: read?.version ?? null, at: read?.at ?? null, current: NOTICE_VERSION },
    windowOpenUntil: open ? open.toISOString() : null,
  };
}

/** Added to his data download: what he read, what he agreed to, and his complaints. */
export function trustExport(base: TrustBase, partyId: string): Record<string, unknown> {
  const st = state(base);
  return {
    privacy: {
      noticeRead: st.noticeRead[partyId] ?? null,
      whatsappOptIn: st.optIn[partyId] ?? null,
      under18: st.under18[partyId] ?? false,
      guardian: st.guardians[partyId] ? { name: st.guardians[partyId].name, status: st.guardians[partyId].status } : null,
    },
    grievances: st.grievances.filter((g) => g.partyId === partyId).map((g) => toGrievance(g)),
  };
}

// Texts

function langOf(value: unknown): Language {
  if (!isTextLang(value)) throw new ApiError(400, "BAD_REQUEST", "Unknown language");
  return value;
}

function assertShown(expected: DomainShownText, body: TextAck): void {
  if (!matchesShown(expected, body)) throw new ApiError(409, "TEXT_CHANGED", "The words changed. Show them again.");
}

// Complaints

function toGrievance(g: GrievanceRow): Grievance {
  const dueDate = grievanceDueDate(g.raisedAt.slice(0, 10));
  const clock = grievanceClock({ dueDate, answeredOn: g.answeredAt ? g.answeredAt.slice(0, 10) : null, today: TODAY });
  return {
    id: g.id,
    partyId: g.partyId,
    lotId: g.lotId,
    text: g.text,
    via: g.via,
    status: g.answeredAt ? "answered" : "open",
    state: clock.state,
    raisedAt: g.raisedAt,
    dueDate,
    daysLeft: clock.daysLeft,
    overdue: clock.overdue,
    answer: g.answer,
    answeredAt: g.answeredAt,
    answeredLate: clock.answeredLate,
    audioUrl: g.audioUrl,
  };
}

function toOwnerGrievance(base: TrustBase, g: GrievanceRow): OwnerGrievance {
  const p = base.party(g.partyId);
  return { ...toGrievance(g), party: { id: p.id, name: p.name, language: p.language } };
}

const newestFirst = (a: { raisedAt: string }, b: { raisedAt: string }) => Date.parse(b.raisedAt) - Date.parse(a.raisedAt);

// Messages and what they cost

interface Msg {
  id: string;
  partyId: string;
  lotId: string | null;
  at: string;
  /** null: not sent on WhatsApp (no opt-in, or a minor without the guardian's OK). */
  category: MessageCategory | null;
}

const MINUTE = 60_000;
const WINDOW_MS = SERVICE_WINDOW_HOURS * 60 * MINUTE;

function later(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * MINUTE).toISOString();
}

/** Every message this person sent us (replies on WhatsApp, voice notes, complaints), as times. */
function inbound(base: TrustBase, st: TrustState, partyId: string): number[] {
  const times: number[] = [];
  for (const w of base.weighings()) {
    const lot = w.lotId ? base.lot(w.lotId) : null;
    if (lot?.karigarId !== partyId) continue;
    for (const c of w.confirmations ?? []) if (c.side === "receiver" && c.via === "whatsapp") times.push(Date.parse(c.at));
  }
  for (const v of st.voiceNotes) if (v.partyId === partyId) times.push(Date.parse(v.at));
  for (const g of st.grievances) if (g.partyId === partyId && (g.via === "whatsapp" || g.via === "voice")) times.push(Date.parse(g.raisedAt));
  return times;
}

function lastInbound(base: TrustBase, st: TrustState, partyId: string): string | null {
  const times = inbound(base, st, partyId).filter((t) => t <= Date.parse(NOW));
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}

/**
 * The sample's WhatsApp traffic, worked out from what happened: a request for each weighing, a
 * receipt for each OK, the approved reminder, each voice note's read-back and each complaint's
 * answer. Each goes as a service message inside the 24-hour window, as a utility template to
 * someone who opted in, or not at all (the workshop hands over the link).
 */
function messages(base: TrustBase, st: TrustState): Msg[] {
  const out: Msg[] = [];
  const windows = new Map<string, number[]>();
  const inWindow = (partyId: string, at: string) => {
    if (!windows.has(partyId)) windows.set(partyId, inbound(base, st, partyId));
    const t = Date.parse(at);
    return windows.get(partyId)!.some((x) => x <= t && t - x < WINDOW_MS);
  };
  const add = (id: string, partyId: string, lotId: string | null, at: string, hasTemplate = true) => {
    const person = personState(st, partyId);
    const p = base.party(partyId);
    const blocked = person.under18 && person.guardianStatus !== "confirmed";
    const decision = chooseRoute({
      hasNumber: !!p.whatsapp && !blocked,
      inWindow: inWindow(partyId, at),
      optedIn: optInStatus({ status: st.optIn[partyId]?.status ?? null, phone: st.optIn[partyId]?.phone ?? null }, p.whatsapp) === "in",
      hasTemplate,
    });
    if (decision.route === "skip") return;
    out.push({ id, partyId, lotId, at, category: decision.category });
  };

  for (const w of base.weighings()) {
    if (w.status === "blocked" || !w.lotId) continue;
    const lot = base.lot(w.lotId);
    if (!lot) continue;
    add(`m-req-${w.id}`, lot.karigarId, lot.id, later(w.createdAt, 1));
    for (const c of w.confirmations ?? []) {
      if (c.side !== "receiver") continue;
      add(`m-rcpt-${w.id}`, lot.karigarId, lot.id, later(c.at, 1));
    }
  }
  add("m-remind-lot-17", "k-biswajit", "lot-17", ist("2026-11-24", "08:06"));
  for (const v of st.voiceNotes) if (v.readBack) add(`m-rb-${v.id}`, v.partyId, v.lotId, v.readBack.at, false);
  for (const g of st.grievances) if (g.answeredAt) add(`m-ans-${g.id}`, g.partyId, g.lotId, g.answeredAt);
  return out;
}

function meterView(all: Msg[], pick: (m: Msg) => boolean): MessageMeterView {
  const priced = priceMessages(
    all.filter((m) => m.category).map((m) => ({ id: m.id, category: m.category!, at: m.at })),
    RATES,
  );
  const ids = new Set(all.filter(pick).map((m) => m.id));
  const meter = meterOf(priced.filter((m) => ids.has(m.id)), RATES.gstBp);
  return {
    ...meter,
    withheld: all.filter((m) => pick(m) && !m.category).length,
    totalText: formatRupees(meter.totalPaise),
    totalWithGstText: formatRupees(meter.totalWithGstPaise),
    simulated: true,
    rates: { ...RATES },
  };
}

let voiceFile: Promise<{ sha256: string; bytes: number }> | null = null;

/** The sample voice file's size and SHA-256, the same bytes /sample-voice serves. */
function sampleVoiceFile(): Promise<{ sha256: string; bytes: number }> {
  voiceFile ??= (async () => {
    const buffer = sampleVoiceWav();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    return { sha256, bytes: buffer.byteLength };
  })();
  return voiceFile;
}

// The fake endpoints

type TrustApi = Pick<
  OttoApi,
  | "getNotice"
  | "getAccountPrivacy"
  | "ackAccountNotice"
  | "setAccountWhatsApp"
  | "listAccountGrievances"
  | "raiseGrievance"
  | "ackConfirmNotice"
  | "getGuardian"
  | "decideGuardian"
  | "benchNotice"
  | "listGrievances"
  | "answerGrievance"
  | "getLotMessages"
  | "getMessageMeter"
>;

export function createFakeTrustApi(token: string | null, base: TrustBase): TrustApi {
  const requireOwner = () => {
    if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Sign in first");
  };
  const accountParty = (t: string) => {
    const id = base.accountParty(t);
    if (!id) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
    return base.party(id);
  };
  const guardianOf = (t: string) => {
    const st = state(base);
    const entry = Object.entries(st.guardians).find(([, g]) => g.token === t);
    if (!entry) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
    return { minor: base.party(entry[0]), row: entry[1] };
  };
  const readNotice = (partyId: string, body: TextAck) => {
    const lang = langOf(body.lang);
    assertShown(privacyNotice(lang), body);
    const at = base.now();
    state(base).noticeRead[partyId] = { version: body.version, at, lang };
    return { version: body.version, at };
  };

  return {
    async getNotice(lang) {
      return privacyNotice(langOf(lang));
    },

    async getAccountPrivacy(t, lang) {
      const p = accountParty(t);
      const st = state(base);
      const L = lang ? langOf(lang) : p.language;
      const fields = trustPartyFields(base, p);
      const g = st.guardians[p.id];
      const privacy: AccountPrivacy = {
        notice: { current: NOTICE_VERSION, read: fields.notice?.version ?? null, at: fields.notice?.at ?? null, needed: fields.notice?.version !== NOTICE_VERSION },
        whatsapp: {
          status: fields.whatsappOptIn?.status ?? "none",
          at: fields.whatsappOptIn?.at ?? null,
          channel: fields.whatsappOptIn?.channel ?? null,
          words: optInWords(L, base.workshopName),
        },
        under18: fields.under18 ?? false,
        guardian: fields.under18 && g ? { name: g.name, status: g.status } : null,
        share: shareWords(L),
        grievanceDays: 90,
      };
      return privacy;
    },
    async ackAccountNotice(t, body) {
      return readNotice(accountParty(t).id, body);
    },
    async setAccountWhatsApp(t, body) {
      const p = accountParty(t);
      const lang = langOf(body.lang);
      assertShown(optInWords(lang, base.workshopName), body);
      const at = base.now();
      state(base).optIn[p.id] = { status: body.decision === "agree" ? "in" : "out", at, channel: "link", version: body.version, phone: p.whatsapp };
      return (await this.getAccountPrivacy(t, lang)).whatsapp;
    },
    async listAccountGrievances(t) {
      const p = accountParty(t);
      return state(base)
        .grievances.filter((g) => g.partyId === p.id)
        .map((g) => toGrievance(g))
        .sort(newestFirst);
    },
    async raiseGrievance(t, body) {
      const p = accountParty(t);
      const text = (body.text ?? "").trim();
      if (text.length < 5 || text.length > 1000) throw new ApiError(400, "BAD_REQUEST", "A complaint needs 5 to 1,000 characters");
      if (body.lotId && base.lot(body.lotId)?.karigarId !== p.id) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      const st = state(base);
      st.seq += 1;
      const row: GrievanceRow = { id: `gr-new-${st.seq}`, partyId: p.id, lotId: body.lotId ?? null, text, via: "link", raisedAt: base.now(), answer: null, answeredAt: null, audioUrl: null };
      st.grievances.push(row);
      return toGrievance(row);
    },

    async ackConfirmNotice(confirmToken, body) {
      const partyId = base.confirmParty(confirmToken);
      if (!partyId) throw new ApiError(401, "LINK_INVALID", "This link is not valid");
      return readNotice(partyId, body);
    },

    async getGuardian(t, lang) {
      const { minor, row } = guardianOf(t);
      const L = lang ? langOf(lang) : minor.language;
      return {
        minor: { id: minor.id, name: minor.name, language: minor.language },
        workshop: { name: base.workshopName },
        guardian: { name: row.name, status: row.status },
        words: guardianWords(L, minor.name, base.workshopName),
        notice: privacyNotice(L),
      };
    },
    async decideGuardian(t, body) {
      const { minor, row } = guardianOf(t);
      assertShown(guardianWords(langOf(body.lang), minor.name, base.workshopName), body);
      if (row.status !== "pending") throw new ApiError(409, "ALREADY_DECIDED", "This was already answered. Tell the workshop to change it.");
      row.status = body.decision === "agree" ? "confirmed" : "refused";
      row.decidedAt = base.now();
      return { status: row.status };
    },

    async benchNotice(body) {
      base.party(body.partyId);
      if (!base.pinOk(body.partyId, body.pin)) throw new ApiError(401, "BAD_PIN", "Wrong PIN");
      return readNotice(body.partyId, body);
    },

    async listGrievances(status) {
      requireOwner();
      return state(base)
        .grievances.map((g) => toOwnerGrievance(base, g))
        .filter((g) => !status || g.status === status)
        .sort(newestFirst);
    },
    async answerGrievance(id, body) {
      requireOwner();
      const answer = (body.answer ?? "").trim();
      if (answer.length < 2 || answer.length > 1000) throw new ApiError(400, "BAD_REQUEST", "An answer needs 2 to 1,000 characters");
      const st = state(base);
      const row = st.grievances.find((g) => g.id === id);
      if (!row) throw new ApiError(404, "NOT_FOUND", "Complaint not found");
      if (row.answeredAt) throw new ApiError(409, "ALREADY_ANSWERED", "This complaint already has an answer");
      row.answer = answer;
      row.answeredAt = base.now();
      return toOwnerGrievance(base, row);
    },

    async getLotMessages(id) {
      requireOwner();
      const lot = base.lot(id);
      if (!lot) throw new ApiError(404, "NOT_FOUND", "Lot not found");
      const st = state(base);
      const file = await sampleVoiceFile();
      const voiceNotes: VoiceNote[] = st.voiceNotes
        .filter((v) => v.lotId === id)
        .map((v) => {
          const p = base.party(v.partyId);
          return {
            id: v.id,
            at: v.at,
            party: { id: p.id, name: p.name },
            weighingId: v.weighingId,
            audioUrl: SAMPLE_VOICE_PATH,
            sha256: file.sha256,
            mime: SAMPLE_VOICE_MIME,
            bytes: file.bytes,
            transcript: v.transcript,
            intent: v.intent,
            readBack: v.readBack,
            simulated: true,
          };
        });
      return { meter: meterView(messages(base, st), (m) => m.lotId === id), voiceNotes };
    },
    async getMessageMeter(month) {
      requireOwner();
      const m = month ?? billingMonth(NOW);
      if (!/^\d{4}-\d{2}$/.test(m)) throw new ApiError(400, "BAD_REQUEST", "month is YYYY-MM");
      return { ...meterView(messages(base, state(base)), (x) => billingMonth(x.at) === m), month: m };
    },
  };
}
