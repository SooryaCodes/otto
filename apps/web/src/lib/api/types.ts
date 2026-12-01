/**
 * Types for the Otto API v1, following docs/engineering/API.md.
 *
 * Conventions from the contract:
 * - Weights are strings with three decimals ("62.000").
 * - Money is integer paise, sometimes with a formatted string next to it.
 * - Purity is parts per thousand (916).
 * - Dates are YYYY-MM-DD, times are ISO 8601 with offset.
 * - Anything simulated carries `simulated: true`.
 *
 * Where API.md does not fix a shape, or the running API (apps/api) already
 * returns something more specific, the type follows the running API and says
 * so. Optional fields cover both readings. The web only displays these.
 */

export type Language = "ml" | "bn" | "hi" | "ta" | "en";
export type Role = "owner" | "staff" | "jeweller";

/** "62.000": always three decimals. */
export type WeightText = string;
export type IsoDate = string;
export type IsoDateTime = string;

export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, unknown> };
}

// Auth

export interface User {
  id: string;
  name: string;
  role: Role;
  workshopId: string;
  language: Language;
  /** Sent by GET /auth/me. */
  workshop?: { id: string; name: string; isDemo?: boolean };
}

export interface LoginResult {
  accessToken: string;
  user: User;
}

// Parties

export type PartyType = "karigar" | "shop" | "specialist";

export interface Terms {
  wastageBp: number;
  labourPaisePerGram: number;
  paymentDays: number;
  whoHallmarks: "shop" | "maker";
  scaleGapMg: number;
  purityPpt: number;
}

export interface Balance {
  heldFine: WeightText;
  issuedFine: WeightText;
  returnedFine: WeightText;
}

export interface Party {
  id: string;
  name: string;
  type: PartyType;
  language: Language;
  whatsapp: string;
  terms: Terms;
  balance?: Balance;
  /** Running API: whether a bench PIN is set. */
  hasBenchPin?: boolean;
  /** Trust batch: a person under 18 needs a guardian's OK first. */
  under18?: boolean;
  guardian?: PartyGuardian | null;
  whatsappOptIn?: PartyOptIn;
  /** version: the notice version this person last read; current: the version in force. */
  notice?: { version: string | null; at: IsoDateTime | null; current: string };
  /** Last message from this person plus 24 hours, while still open. */
  windowOpenUntil?: IsoDateTime | null;
}

export interface PartyDetail extends Party {
  balance: Balance;
  openLots: Lot[];
  recent: Weighing[];
}

// Lots

export type Risk = "on_track" | "watch" | "late";
export type LossVerdict = "within_terms" | "near_limit" | "over_terms" | "gain";
export type Metal = "gold" | "silver";

export interface LotLoss {
  loss: WeightText;
  lossBp: number;
  verdict: LossVerdict | null;
  /** Running API also sends the parts of the sum. */
  issued?: WeightText;
  piece?: WeightText;
  scrap?: WeightText;
}

export interface Lot {
  id: string;
  ref: string;
  karigar: { id: string; name: string };
  item: string;
  metal: Metal;
  purityPpt: number;
  dueDate: IsoDate | null;
  status: "open" | "closed";
  issued: WeightText;
  returned: WeightText;
  /** Running API: null until a piece has come back. */
  loss: LotLoss | null;
  risk: Risk;
  occasionDate?: IsoDate | null;
}

export interface Plan {
  occasion: IsoDate;
  fitting: IsoDate;
  hallmarkFrom: IsoDate;
  dueFromKarigar: IsoDate;
}

export interface LotDetail extends Lot {
  weighings: Weighing[];
  plan: Plan | null;
}

/** Running API payload: { type, lotId, data, at }. */
export interface EventPayload {
  type?: string;
  lotId?: string | null;
  data?: Record<string, unknown>;
  at?: IsoDateTime;
  [key: string]: unknown;
}

export interface ChainedEvent {
  seq: number;
  prevHash: string;
  hash: string;
  payload: unknown;
  /** Running API copies these out of the payload. */
  type?: string;
  lotId?: string | null;
  createdAt?: IsoDateTime;
}

/**
 * A lot's events. In the running API these are the lot's events picked out
 * of the whole workshop chain (so seq has gaps), and `verify` covers the whole
 * workshop chain.
 */
export interface LotEvents {
  events: ChainedEvent[];
  verify: { ok: boolean; brokenAtSeq?: number; length?: number; reason?: string };
}

// Weighings

export type Direction = "issue" | "return" | "deliver" | "metal_in";
export type WeighingKind = "piece" | "scrap" | "metal";
export type WeighingStatus = "blocked" | "pending" | "locked" | "disputed";

export interface Finding {
  code: string;
  severity: "block" | "warn";
  message: string;
}

/** API.md lists `confirmations: [...]` without a shape. Running API: { side, via, decision, at }. */
export interface Confirmation {
  /** giver: the side that weighed and handed over; receiver: the other side. */
  side: "giver" | "receiver";
  via: "app" | "whatsapp" | "link" | "bench" | "demo" | string;
  decision: "ok" | "problem";
  at: IsoDateTime;
  name?: string;
  note?: string | null;
}

export interface Weighing {
  id: string;
  lotId?: string;
  direction: Direction;
  kind: WeighingKind;
  weight: WeightText | null;
  phoneReading?: string | null;
  cloudReading?: string | null;
  /** Running API: which model gave the cloud reading, and whether it was simulated. */
  cloud?: { model: string; simulated: boolean; confidence: number | null };
  photoUrl: string;
  status: WeighingStatus;
  /** GET /weighings/:id sends `check`; the weighings inside GET /lots/:id send `findings`. */
  check?: { ok: boolean; findings: Finding[] };
  findings?: Finding[];
  confirmations?: Confirmation[];
  createdAt: IsoDateTime;
  lockedAt?: IsoDateTime | null;
}

/** Running API reply to POST /confirm/:token, /bench/confirm and /demo/simulate-reply. */
export interface DecisionResult {
  id: string;
  status: WeighingStatus;
  simulated?: boolean;
}

// Confirmations

/** GET /confirm/:token, as the running API returns it. */
export interface ConfirmView {
  party: { id: string; name: string; language: Language };
  weighing: Pick<Weighing, "id" | "direction" | "kind" | "weight" | "status" | "photoUrl" | "createdAt">;
  /** `purity` is a ready label such as "22K". */
  lot: { id: string; ref: string; item: string; purity: string; dueDate: IsoDate | null };
  /** The karigar's own account page, signed. */
  accountUrl?: string;
  /** Who weighed it, if the API sends it. */
  from?: { name: string };
  /** Trust batch: whether this person may confirm now, and the notice version in force. */
  gate?: ConfirmGate;
  noticeVersion?: string;
}

/** GET /bench/:workshopId/waiting: one row per weighing waiting at the bench. */
export interface BenchWaiting {
  weighingId: string;
  party: { id: string; name: string; hasPin: boolean };
  direction: Direction;
  kind: WeighingKind;
  weight: WeightText | null;
  lot: { ref: string; item: string };
  /** Trust batch: the person must read the privacy notice before this OK. */
  noticeNeeded?: boolean;
  /** Trust batch: under 18 and the guardian has not agreed yet. */
  guardianPending?: boolean;
}

export type Decision = "ok" | "problem";

// Karigar's own account

/** API.md does not fix the settlement shape; this is our reading. */
export interface SettlementLine {
  label: string;
  amountPaise?: number;
  amountText?: string;
  weight?: WeightText;
}

export interface Settlement {
  id: string;
  period: string;
  counterparty: { id: string; name: string };
  lines: SettlementLine[];
  totalPaise: number;
  totalText: string;
  status: "pending" | "approved" | "questioned";
  note?: string;
}

/**
 * API.md: entries are { weighing, photoUrl, confirmations }.
 * Running API: one flat object per weighing. We follow the running API.
 */
export interface AccountEntry {
  id: string;
  lot: { id: string; ref: string; item: string; purity?: string };
  direction: Direction;
  kind: WeighingKind;
  weight: WeightText | null;
  status: WeighingStatus;
  photoUrl: string;
  confirmations: Confirmation[];
  createdAt: IsoDateTime;
}

export interface Account {
  party: Party;
  balance: Balance;
  /** Running API sends every lot, open and closed. */
  lots: Lot[];
  entries: AccountEntry[];
  settlements: Settlement[];
}

// Board

export interface BoardRow {
  party: Party;
  heldFine: WeightText;
  openLots: number;
  nextDue: IsoDate | null;
  risk: Risk;
  owedPaise: number;
  lossVerdict: LossVerdict | null;
}

/** API.md lists `alerts: [...]` without a shape. Running API: { kind, lotId, text }. */
export interface BoardAlert {
  kind: string;
  id?: string;
  text?: string;
  title?: string;
  body?: string;
  lotId?: string;
  partyId?: string;
  simulated?: boolean;
}

export interface Board {
  totals: { heldFine: WeightText; openLots: number; atRisk: number; owedPaise: number; needsYou?: number };
  karigars: BoardRow[];
  alerts: BoardAlert[];
  /** Running API also sends the open lots. */
  lots?: Lot[];
}

// Otto AI

export type AgentActionKind =
  | "reminder"
  | "replan"
  | "settlement"
  | "challan"
  | "labour_bill"
  | "payment_match"
  | "alert";

export interface AgentAction {
  id: string;
  kind: AgentActionKind;
  lotId?: string;
  partyId?: string;
  title: string;
  body: string;
  data: Record<string, unknown> & { simulated?: boolean };
  status: "pending" | "approved" | "rejected" | "sent";
  createdAt: IsoDateTime;
  /** Which model wrote it; null for drafts made by rules or templates. */
  model: string | null;
  /** 0 to 100 when the model says how sure it is. */
  confidence: number | null;
  /** lyzr: written by Otto AI on Lyzr; rule: made by code; simulated: template, demo only. */
  source?: 'lyzr' | 'rule' | 'simulated';
  reason?: string | null;
}

// Disputes, consents, records

/** GET /account/consents: everyone the karigar shared his record with. */
export interface Consent {
  id: string;
  viewer: string;
  until: IsoDate;
  grantedAt: string;
  revokedAt: string | null;
  status: "active" | "ended" | "revoked";
  /** The record link for an active share, signed again so he can resend it. */
  link: string | null;
}

/** POST /account/consents. */
export interface ConsentGrant {
  consentId: string;
  viewer: string;
  until: IsoDate;
  link: string;
}

export interface Dispute {
  id: string;
  weighingId: string;
  reason: string;
  status: string;
}

/**
 * GET /records/:token: the karigar's record for a lender, while the consent lasts.
 * Follows the running API (apps/api records.ts): a summary, not the entries.
 */
export interface RecordView {
  party: { name: string; type?: PartyType };
  /** Gross gold given to this karigar and confirmed, all time. */
  goldHandled: WeightText;
  lotsDelivered: number;
  /** Share of delivered lots that came back by their due date; null before the first delivery. */
  onTimePercent: number | null;
  /** Loss on returned lots against the agreed wastage, in basis points; null before any return. */
  wastage: { lossBp: number; agreedBp: number } | null;
  disputes: { total: number; open: number };
  since: IsoDate | null;
  everyEntrySignedByBothSides?: boolean;
  consent: { viewer: string; until: IsoDate };
  lenderConnection?: { simulated: boolean };
}

// Demo

/** POST /demo/reset. Running API: { workshopId }. */
export interface DemoResetResult {
  workshopId?: string;
  simulated?: boolean;
}

/** POST /demo/session: signs in as the sample workshop's owner. */
export interface DemoSession {
  accessToken: string;
  user: User;
  simulated?: boolean;
}

// Accuracy (not an API endpoint; read from the eval summary, see lib/accuracy.ts)

export interface AccuracyRow {
  source: string;
  photos: number;
  phoneRight: number;
  cloudRight: number;
  bothAgree: number;
  wrongAccepted: number;
}

export interface AccuracyReport {
  runAt: IsoDate | null;
  rows: AccuracyRow[];
  sample: boolean;
}

// Trust: privacy notice, WhatsApp opt-in, guardians, complaints, message costs (feat/trust)

/** A legal text exactly as shown, with its version and the SHA-256 of the words. From @otto/domain. */
export interface ShownText {
  version: string;
  lang: Language;
  text: string;
  sha256: string;
}

/**
 * The privacy notice. Show `lines` exactly: line 0 is the title, "" separates blocks,
 * a line starting with "- " is a list item, every other line is a paragraph.
 */
export interface Notice extends ShownText {
  lines: string[];
  draft: true;
}

/** What a person posts back after reading a text: the version and hash of the words shown. */
export interface TextAck {
  version: string;
  sha256: string;
  lang: Language;
}

export interface TextAckResult {
  version: string;
  at: IsoDateTime;
}

export type GuardianStatus = "pending" | "confirmed" | "refused";
export type OptInStatus = "in" | "out" | "none";
export type OptInChannel = "in_person" | "paper" | "link" | "whatsapp";

export interface PartyGuardian {
  name: string;
  whatsapp: string;
  status: GuardianStatus;
  decidedAt: IsoDateTime | null;
  optIn: OptInStatus;
}

export interface PartyOptIn {
  status: OptInStatus;
  at: IsoDateTime | null;
  channel: OptInChannel | null;
  version: string | null;
}

/** GET /confirm/:token: may this person confirm now? */
export interface ConfirmGate {
  notice: "ok" | "needed";
  guardian: "not_needed" | GuardianStatus;
  ok: boolean;
}

/** GET /account/privacy. */
export interface AccountPrivacy {
  notice: { current: string; read: string | null; at: IsoDateTime | null; needed: boolean };
  whatsapp: { status: OptInStatus; at: IsoDateTime | null; channel: string | null; words: ShownText };
  under18: boolean;
  guardian: { name: string; status: GuardianStatus } | null;
  /** The words shown next to "Share my record". */
  share: ShownText;
  grievanceDays: number;
}

export type GrievanceVia = "link" | "whatsapp" | "voice" | "in_person";

export interface Grievance {
  id: string;
  partyId: string;
  lotId: string | null;
  text: string;
  via: GrievanceVia;
  status: "open" | "answered";
  state: "open" | "answered" | "overdue";
  raisedAt: IsoDateTime;
  dueDate: IsoDate;
  /** Negative when late. */
  daysLeft: number;
  overdue: boolean;
  answer: string | null;
  answeredAt: IsoDateTime | null;
  answeredLate: boolean;
  /** When raised by voice note. */
  audioUrl: string | null;
}

export interface OwnerGrievance extends Grievance {
  party: { id: string; name: string; language: Language };
}

/** GET /guardian/:token: what a parent or guardian is asked to agree to. */
export interface GuardianView {
  minor: { id: string; name: string; language: Language };
  workshop: { name: string };
  guardian: { name: string; status: GuardianStatus };
  words: ShownText;
  notice: Notice;
}

/** WhatsApp messages and what they cost, for a lot or a month. */
export interface MessageMeterView {
  utility: { count: number; costPaise: number };
  service: { count: number; freeCount: number; chargedCount: number; costPaise: number };
  /** Not sent: no opt-in, or the window had closed. */
  withheld: number;
  totalPaise: number;
  totalText: string;
  totalWithGstPaise: number;
  totalWithGstText: string;
  simulated: boolean;
  rates: { utilityPaisePer1000: number; servicePaisePer1000: number; serviceFreePerMonth: number; gstBp: number; source: string };
}

export interface MonthMeterView extends MessageMeterView {
  /** YYYY-MM */
  month: string;
}

export type VoiceIntent = "ok" | "problem" | "unclear" | "complaint" | "stop";

export interface VoiceNote {
  id: string;
  at: IsoDateTime;
  party: { id: string; name: string };
  weighingId: string | null;
  audioUrl: string | null;
  sha256: string | null;
  mime: string | null;
  bytes: number | null;
  transcript: string | null;
  intent: VoiceIntent;
  /** What Otto sent back to say what it heard. */
  readBack: { body: string; at: IsoDateTime; status: string } | null;
  simulated: boolean;
}

/** GET /lots/:id/messages. */
export interface LotMessages {
  meter: MessageMeterView;
  voiceNotes: VoiceNote[];
}

/** GET /demo/links: signed web paths into the sample workshop. */
export interface DemoLinks {
  account: string;
  confirm: string | null;
  record: string;
  /** The guardian page for the sample under-18 helper, when there is one. */
  guardian?: string | null;
}
