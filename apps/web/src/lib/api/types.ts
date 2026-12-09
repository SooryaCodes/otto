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
  /** How far apart two touch tests may be before a return is flagged, basis points (40 = 0.40). */
  touchToleranceBp?: number;
  /** Touch-based settlement: returned pieces credited at this touch (9200 = 92.00). */
  creditTouchBp?: number | null;
  /** Wastage per item type, when it differs from the usual one. */
  wastageByTypeBp?: Partial<Record<ItemType, number>> | null;
  /** Labour per gram of silver, paise. Null: none agreed, so silver lots carry no labour (never the gold rate). */
  silverLabourPaisePerGram?: number | null;
}

export interface Balance {
  /** Open lots only: what he holds now. */
  heldFine: WeightText;
  issuedFine: WeightText;
  returnedFine: WeightText;
  /** Lost in making on closed lots, judged at close. held = issued - returned - lost. Older servers leave it out. */
  lostFine?: WeightText;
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
  /** Silver account, kept apart from gold. Null when the person has no silver lots. */
  silver?: Balance | null;
  /** Receipts after a lock also come as a voice note in his language. */
  voiceReceipts?: boolean;
}

export interface PartyDetail extends Party {
  balance: Balance;
  openLots: Lot[];
  recent: Weighing[];
  /** A number change waiting for him to confirm, if any. */
  numberChange?: NumberChange | null;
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

export type ItemType = "plain" | "stone_set" | "kundan" | "enamel";

/** Touch as the API sends it: "91.70", its basis points, whether it was tested on this weighing, and the slip photo. */
export interface TouchInfo {
  value: string;
  bp: number;
  measured: boolean;
  slipUrl: string | null;
}

export interface Stones {
  count: number | null;
  weight: WeightText;
  carats: string;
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
  /** Final loss: set only once the lot is closed and a piece came back. */
  loss: LotLoss | null;
  /** While the lot is open: what has come back so far. Null once it is closed. */
  returnedSoFar?: { piece: WeightText; scrap: WeightText } | null;
  risk: Risk;
  occasionDate?: IsoDate | null;
  itemType?: ItemType;
  /** The touch the metal was given out at, "91.70". */
  touch?: string;
  /** Touch-based settlement: pieces are credited at this touch. */
  creditTouch?: string | null;
  /** Returned pieces with stones: gross on the scale, stones and net gold. */
  stones?: { gross: WeightText; stones: WeightText; net: WeightText } | null;
  /** Fine metal, each weighing at its own touch. */
  fine?: { issued: WeightText; returned: WeightText; out: WeightText };
  /** Set when the karigar's away days push the lot past its due date: only the dates, never why. */
  away?: LotAway | null;
}

export interface Plan {
  occasion: IsoDate;
  fitting: IsoDate;
  hallmarkFrom: IsoDate;
  dueFromKarigar: IsoDate;
  /** How many days the plan allows for hallmarking, and where that number comes from. */
  hallmark?: HallmarkPlan;
}

export interface LotDetail extends Lot {
  weighings: Weighing[];
  plan: Plan | null;
  /** Touch given out against the lowest touch tested on a returned piece. */
  touchCheck?: { issued: string; returned: string | null; tolerance: string; verdict: TouchVerdict | null } | null;
}

export type TouchVerdict = "same" | "within_tolerance" | "below_tolerance" | "higher";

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
  touch?: TouchInfo;
  stones?: Stones | null;
  /** Gross on the scale; net is gold only (gross minus stones on a returned piece); fine at its touch. */
  gross?: WeightText | null;
  net?: WeightText | null;
  fine?: WeightText | null;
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
  /** The running API marks which kind of link this is; a money link returns MoneyConfirmView. */
  subject?: "weighing";
  party: { id: string; name: string; language: Language };
  weighing: Pick<Weighing, "id" | "direction" | "kind" | "weight" | "status" | "photoUrl" | "createdAt" | "touch" | "stones" | "gross" | "net" | "fine">;
  /** `purity` is a ready label such as "22K". */
  lot: { id: string; ref: string; item: string; purity: string; dueDate: IsoDate | null; metal?: Metal; itemType?: ItemType };
  /** The karigar's own account page, signed. */
  accountUrl?: string;
  /** Who weighed it, if the API sends it. */
  from?: { name: string };
  /** Trust batch: whether this person may confirm now, and the notice version in force. */
  gate?: ConfirmGate;
  noticeVersion?: string;
  /** In dispute: its step, and the agreed weighing with its own link once one waits for him. */
  dispute?: KarigarDispute | null;
  /** An agreed weighing: what it stands in for. */
  correctionOf?: CorrectionOf | null;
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
  /** Set on a money line (an advance or part payment taken off), so the page can name it in his language. */
  moneyKind?: MoneyKind;
  date?: IsoDate;
}

/** What a settlement he approved has been paid: confirmed payments (TDS included), waiting ones, and what is left. */
export interface SettlementPayment {
  paidPaise: number;
  paid: string;
  tdsPaise: number;
  waitingPaise: number;
  waiting: string;
  leftPaise: number;
  left: string;
  /** The most a new payment (with its TDS) may be: left less what waits for his OK. */
  openPaise: number;
  payments: MoneyEntry[];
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
  /** Money given but not taken off: still waiting for his OK, or he said Problem. */
  notCounted?: SettlementLine[];
  /** Once he approved it: paid so far and left to pay. */
  payment?: SettlementPayment | null;
}

/**
 * API.md: entries are { weighing, photoUrl, confirmations }.
 * Running API: one flat object per weighing. We follow the running API.
 */
export interface AccountEntry {
  id: string;
  lot: { id: string; ref: string; item: string; purity?: string; metal?: Metal; itemType?: ItemType };
  direction: Direction;
  kind: WeighingKind;
  weight: WeightText | null;
  status: WeighingStatus;
  photoUrl: string;
  confirmations: Confirmation[];
  createdAt: IsoDateTime;
  touch?: TouchInfo;
  stones?: Stones | null;
  gross?: WeightText | null;
  net?: WeightText | null;
  /** Running API: a signed confirm link on a weighing still waiting for his OK, null otherwise. */
  confirmUrl?: string | null;
  /** In dispute: its step, and the agreed weighing waiting for his OK. */
  dispute?: KarigarDispute | null;
  /** An agreed weighing: the reading it stands in for. */
  correctionOf?: CorrectionOf | null;
}

export interface Account {
  party: Party;
  balance: Balance;
  /** His silver account, null when he has none. Never added into `balance`. */
  silver?: Balance | null;
  /** Running API sends every lot, open and closed. */
  lots: Lot[];
  entries: AccountEntry[];
  settlements: Settlement[];
  /** Advances and part payments, newest first. */
  money?: MoneyEntry[];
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
  /** Fine silver held, null when this person has no silver lots. */
  heldFineSilver?: WeightText | null;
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
  /** kind "dispute": the open dispute it is about. */
  disputeId?: string;
  simulated?: boolean;
}

export interface Board {
  /** heldFine is gold only; heldFineSilver is silver, null when there are no silver lots. */
  totals: { heldFine: WeightText; openLots: number; atRisk: number; owedPaise: number; needsYou?: number; heldFineSilver?: WeightText | null };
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
  /** resolved: what it was about was decided elsewhere (he said OK, the guardian agreed), so it left Needs you. */
  status: "pending" | "approved" | "rejected" | "sent" | "resolved";
  /** Why it was resolved, in plain words. */
  resolvedWhy?: string | null;
  decidedAt?: IsoDateTime | null;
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

// Disputes: the numbers differ. GET /disputes and GET /disputes/:id (apps/api disputes.ts).

export type DisputeStep = "scale_gap" | "third_scale" | "assay" | "neutral_person";
export type DisputeStage = DisputeStep | "closed";
export type DisputeKind = "weight" | "touch";

/** The agreed weighing a closed dispute made: waiting for his OK, locked, or disputed again. */
export interface DisputeCorrection {
  id: string;
  weight: WeightText | null;
  touch: string | null;
  status: WeighingStatus;
}

/** One row of GET /disputes. */
export interface Dispute {
  id: string;
  kind: DisputeKind;
  stage: DisputeStage;
  reason: string;
  outcome: string | null;
  assay: null | { centre: string; touch: string | null; note: string | null; at: IsoDateTime | null };
  weighing: { id: string; weight: WeightText | null; touch: string | null; status: WeighingStatus; direction: Direction };
  correction: DisputeCorrection | null;
  lot: { id: string; ref: string; item: string };
  party: { id: string; name: string };
  openedBy?: "karigar" | "workshop";
  createdAt: IsoDateTime;
  closedAt: IsoDateTime | null;
}

/** What one side said about a weighing, and when. */
export interface DisputeSaid {
  side: "giver" | "receiver";
  name: string | null;
  decision: Decision;
  via: string;
  note: string | null;
  at: IsoDateTime;
}

/** One step of a dispute, from the workshop's chain. */
export interface DisputeStepDone {
  kind: "opened" | "moved" | "assayed" | "closed";
  stage: DisputeStage;
  note: string | null;
  at: IsoDateTime;
  by: string | null;
  centre?: string | null;
  touch?: string | null;
  weight?: WeightText | null;
}

/** GET /disputes/:id: everything the dispute screen shows. */
export interface DisputeDetail extends Omit<Dispute, "weighing" | "correction" | "lot" | "party"> {
  openedBy: "karigar" | "workshop";
  ladder: DisputeStep[];
  /** The usual gap both sides accept: grams for a weight, touch for a touch. */
  usualGap: string;
  weighing: {
    id: string;
    direction: Direction;
    kind: WeighingKind;
    weight: WeightText | null;
    touch: string | null;
    status: WeighingStatus;
    photoUrl: string;
    slipUrl: string | null;
    phoneReading: string | null;
    cloudReading: string | null;
    stones: { count: number | null; weight: WeightText; carats: string } | null;
    findings: Finding[];
    capturedAt: IsoDateTime;
    createdAt: IsoDateTime;
    said: DisputeSaid[];
  };
  correction: (DisputeCorrection & { createdAt: IsoDateTime; lockedAt: IsoDateTime | null; said: DisputeSaid[] }) | null;
  lot: { id: string; ref: string; item: string; metal: Metal; purity: string; touch: string };
  party: { id: string; name: string; language: Language };
  steps: DisputeStepDone[];
  /** What the workshop may do now (rules in @otto/domain). */
  actions: { next: DisputeStep | null; advance: DisputeStep[]; recordAssay: boolean; close: boolean; primary: "advance" | "assay" | "close" | null };
}

/** A disputed weighing as the karigar sees it on his account and his confirm link. */
export interface KarigarDispute {
  id: string;
  kind: DisputeKind;
  stage: DisputeStage;
  assayCentre: string | null;
  closedAt: IsoDateTime | null;
  correction: (DisputeCorrection & { confirmUrl: string | null }) | null;
}

/** On an agreed weighing: the dispute it closed and the reading it stands in for. */
export interface CorrectionOf {
  disputeId: string;
  weighingId: string;
  weight: WeightText | null;
  touch: string | null;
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

// Planner: away days and hallmarking trips

export interface LotAway {
  from: IsoDate;
  to: IsoDate;
  /** The day the work is now expected to be done. */
  projected: IsoDate;
  lateByDays: number;
}

/** A karigar's days away. Only the dates are kept, never a reason. */
export interface AwayPeriod {
  id: string;
  partyId: string;
  from: IsoDate;
  to: IsoDate;
  days: number;
  /** proposed: the owner entered it and it waits for his tap. Only confirmed days count in the Planner. */
  status: "proposed" | "confirmed" | "cancelled";
  setBy: "karigar" | "owner";
  createdAt: IsoDateTime;
  confirmedAt: IsoDateTime | null;
}

export interface AwayResult {
  away: AwayPeriod;
  /** His open lots these days push past their due date. */
  affected: { lotId: string; ref: string; item: string; dueDate: IsoDate | null; projected: IsoDate; lateByDays: number }[];
  /** Replans drafted for the owner to approve. */
  drafted: number;
}

export interface HallmarkPlan {
  centre: string | null;
  days: number;
  source: "measured" | "default";
  trips: number;
  medianMinutes: number | null;
}

export interface HallmarkTrip {
  id: string;
  centre: string;
  lot: { id: string; ref: string; item: string } | null;
  pieces: number | null;
  sentAt: IsoDateTime;
  receivedAt: IsoDateTime | null;
  turnaroundMinutes: number | null;
  receiptPhotoUrl: string | null;
  receiptPhotoSha256: string | null;
  /** Grams on the same trip: sent and back ("57.300"), what the centre kept, and the purity. Null without a weight. */
  status?: "sent" | "back";
  metal?: Metal;
  purity?: string | null;
  sent?: WeightText | null;
  back?: WeightText | null;
  kept?: WeightText | null;
  challanNumber?: string | null;
  /** On a new trip with a weight: the Kerala e-way check the API made for it. */
  eway?: { level: string; warn: boolean; totalText: string } | null;
}

export interface CentreTurnaround {
  centre: string;
  /** Trips back that the median is taken over (the last 10 at most). */
  trips: number;
  medianMinutes: number | null;
  days: number | null;
  /** Three or more trips back: the Planner uses this instead of the fixed allowance. */
  measured: boolean;
  atCentre: number;
  lastSentAt: IsoDateTime | null;
  usedByPlanner: boolean;
}

export interface HallmarkCentres {
  centres: CentreTurnaround[];
  planner: HallmarkPlan;
  fallbackDays: number;
  minTrips: number;
  lastTrips: number;
}

// Money given outside the settlement: advances and part payments, signed like a weighing.

/** advance and part_payment are taken off at settlement; payment pays a settlement he approved. */
export type MoneyKind = "advance" | "part_payment" | "payment";
export type PaymentMode = "cash" | "bank_transfer" | "upi";
export type MoneyStatus = "pending" | "locked" | "disputed";

/** GET /money, POST /money, and `money` on the karigar's account. Amounts are integer paise. */
export interface MoneyEntry {
  id: string;
  partyId: string;
  party?: { id: string; name: string };
  kind: MoneyKind;
  amountPaise: number;
  amountText: string;
  /** The day the money changed hands. */
  date: IsoDate;
  note: string | null;
  status: MoneyStatus;
  disputeNote?: string | null;
  confirmations: Confirmation[];
  createdAt: IsoDateTime;
  lockedAt?: IsoDateTime | null;
  /** POST /money with a clientId already used returns the first entry. */
  replayed?: boolean;
  /** A payment against a settlement: which one, how, the bank or UPI reference, and TDS taken off as written. */
  settlementId?: string | null;
  mode?: PaymentMode | null;
  reference?: string | null;
  tdsPaise?: number | null;
  tdsText?: string | null;
  /** His account only: a signed link to answer an entry still waiting for his OK. */
  confirmUrl?: string | null;
}

/** POST /settlements/:id/payments. TDS is what the owner took off this payment, as he writes it. */
export interface NewPayment {
  amountPaise: number;
  mode: PaymentMode;
  date?: IsoDate;
  reference?: string;
  tdsPaise?: number;
  note?: string;
  clientId?: string;
}

/** GET /settlements?partyId= and /settlements/:id: a settlement as the owner sees it. */
export interface OwnerSettlement {
  id: string;
  partyId: string;
  status: "draft" | "sent" | "approved" | "questioned";
  labour: string;
  labourPaise: number;
  lines: { ref: string; item: string; metal?: Metal; piece: WeightText; labour: string; rate?: string | null; labourMissing?: boolean }[];
  money: { lines: MoneyLine[]; deductedPaise: number; deducted: string; waiting: MoneyLine[]; disputed: MoneyLine[] };
  netPaise: number;
  net: string;
  /** A silver lot here carries no labour because no silver rate was agreed. */
  silverLabourMissing?: boolean;
  /** Set once he approved it. */
  payment: SettlementPayment | null;
  karigarNote: string | null;
  createdAt: IsoDateTime;
  sentAt?: IsoDateTime | null;
  decidedAt?: IsoDateTime | null;
}

export interface NewMoneyEntry {
  partyId: string;
  kind: MoneyKind;
  amountPaise: number;
  date?: IsoDate;
  note?: string;
  clientId?: string;
}

/** One money line in a settlement: always a deduction, so `amountText` carries a minus. */
export interface MoneyLine {
  id: string;
  kind: MoneyKind;
  date: IsoDate;
  amountPaise: number;
  amountText: string;
  label: string;
}

/** GET /settlements/preview?partyId=: the settlement as it would be drafted now. Saves nothing. */
export interface SettlementPreview {
  party: { id: string; name: string };
  lines: { ref: string; item: string; metal?: Metal; issued: WeightText; piece: WeightText; scrap: WeightText; labour: string; rate?: string | null; labourMissing?: boolean }[];
  /** A silver lot here carries no labour because no silver rate was agreed. */
  silverLabourMissing?: boolean;
  labour: string;
  labourPaise: number;
  money: { lines: MoneyLine[]; deductedPaise: number; deducted: string; waiting: MoneyLine[]; disputed: MoneyLine[] };
  netPaise: number;
  net: string;
  saved: WeightText;
  over: WeightText;
  wastageIsWage: boolean;
}

/** GET /confirm/:token when the link is for money he was given. */
export interface MoneyConfirmView {
  subject: "money";
  party: { id: string; name: string; language: Language };
  money: {
    id: string;
    kind: MoneyKind;
    amountPaise: number;
    amountText: string;
    date: IsoDate;
    note: string | null;
    status: MoneyStatus;
    createdAt: IsoDateTime;
    /** A payment against his settlement. */
    mode?: PaymentMode | null;
    reference?: string | null;
    tdsText?: string | null;
  };
  workshop: { name: string };
  accountUrl?: string;
}

/** GET /bench/:workshopId/money. */
export interface BenchMoney {
  moneyId: string;
  party: { id: string; name: string; hasPin: boolean };
  kind: MoneyKind;
  amountPaise: number;
  amountText: string;
  date: IsoDate;
  mode?: PaymentMode | null;
}

// A WhatsApp number change, signed by both sides.

export type NumberChangeStatus = "pending" | "confirmed" | "refused" | "forced" | "cancelled";

/** The owner's view: both numbers in full. */
export interface NumberChange {
  id: string;
  partyId: string;
  from: string | null;
  to: string | null;
  status: NumberChangeStatus;
  via: string | null;
  reason: string | null;
  createdAt: IsoDateTime;
  decidedAt: IsoDateTime | null;
}

/** GET /bench/:workshopId/numbers: numbers masked to the last four digits. */
export interface BenchNumber {
  numberChangeId: string;
  party: { id: string; name: string; hasPin: boolean };
  from: string;
  to: string;
  createdAt: IsoDateTime;
}
