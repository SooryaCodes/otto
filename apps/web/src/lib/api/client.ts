import type {
  WeightText,
  Account,
  AgentAction,
  AwayPeriod,
  AwayResult,
  HallmarkCentres,
  HallmarkTrip,
  BenchWaiting,
  Board,
  ConfirmView,
  Consent,
  ConsentGrant,
  Decision,
  DecisionResult,
  DemoResetResult,
  DemoSession,
  Dispute,
  DisputeDetail,
  DisputeStep,
  IsoDate,
  LoginResult,
  Lot,
  LotDetail,
  LotEvents,
  Party,
  PartyDetail,
  PartyType,
  RecordView,
  Settlement,
  User,
  Weighing,
  BenchMoney,
  BenchNumber,
  MoneyConfirmView,
  MoneyEntry,
  MoneyLine,
  NewMoneyEntry,
  NumberChange,
  NewPayment,
  OwnerSettlement,
  SettlementLine,
  SettlementPayment,
  SettlementPreview,
  Terms,
} from "./types";
import type {
  AccountPrivacy,
  Grievance,
  GuardianView,
  Language,
  LotMessages,
  MonthMeterView,
  Notice,
  OwnerGrievance,
  TextAck,
  TextAckResult,
} from "./types";

/**
 * Everything the web asks of the Otto API. One method per endpoint in API.md
 * that the web uses. Owner and staff calls carry the bearer token given to the
 * client; karigar calls carry the signed link token as an argument.
 */
export interface OttoApi {
  // Auth
  login(phone: string, password: string): Promise<LoginResult>;
  me(): Promise<User>;

  // Parties
  listParties(type?: PartyType): Promise<Party[]>;
  getParty(id: string): Promise<PartyDetail>;
  /** PATCH /parties/:id with terms only: the fields sent change, and he is told on WhatsApp. */
  updatePartyTerms(id: string, terms: Partial<Terms>): Promise<Party>;

  // Lots
  listLots(query?: { status?: "open" | "closed"; karigarId?: string }): Promise<Lot[]>;
  getLot(id: string): Promise<LotDetail>;
  getLotEvents(id: string): Promise<LotEvents>;
  /** The lot as an evidence file: record, photo hashes, chain, and a SHA-256 anyone can recompute. */
  getLotEvidence(id: string): Promise<unknown>;

  // Weighings
  getWeighing(id: string): Promise<Weighing>;

  // Confirmations
  /** A weighing to check, or (subject "money") money he was given. */
  getConfirm(token: string): Promise<ConfirmView | MoneyConfirmView>;
  postConfirm(token: string, body: { decision: Decision; note?: string }): Promise<DecisionResult>;
  /** Exactly one of weighingId, moneyId or numberChangeId. `decision` defaults to ok. */
  benchConfirm(body: { weighingId?: string; moneyId?: string; numberChangeId?: string; partyId: string; pin: string; decision?: Decision }): Promise<{ id: string; status: string }>;
  benchWaiting(workshopId: string): Promise<BenchWaiting[]>;

  // Karigar's own account
  getAccount(t: string): Promise<Account>;
  decideSettlement(
    t: string,
    id: string,
    body: { decision: "approve" | "question"; note?: string },
  ): Promise<Settlement>;
  listConsents(t: string): Promise<Consent[]>;
  /** lang, textVersion and textSha256 name the share words shown next to the button. */
  grantConsent(
    t: string,
    body: { viewer: string; until: IsoDate; lang?: Language; textVersion?: string; textSha256?: string },
  ): Promise<ConsentGrant>;
  revokeConsent(t: string, id: string): Promise<Consent>;
  /** Everything the workshop holds about this person, as JSON. */
  exportAccount(t: string): Promise<unknown>;

  // Board
  getBoard(): Promise<Board>;

  // Otto AI
  /** Without a status: everything but resolved items. "resolved": those, each with resolvedWhy. */
  listAgentActions(status?: AgentAction["status"]): Promise<AgentAction[]>;
  approveAgentAction(id: string, body?: { editedText?: string }): Promise<AgentAction>;
  rejectAgentAction(id: string, body?: { reason?: string }): Promise<AgentAction>;
  runAgent(): Promise<unknown>;

  // Disputes and records
  createDispute(body: { weighingId: string; reason: string }): Promise<Dispute>;
  listDisputes(query?: { status?: "open" | "closed"; lotId?: string; partyId?: string }): Promise<Dispute[]>;
  getDispute(id: string): Promise<DisputeDetail>;
  /** Forward only. `assay` needs the centre both sides named. */
  advanceDispute(id: string, body: { stage: DisputeStep; note: string; assayCentre?: string }): Promise<unknown>;
  recordAssay(id: string, body: { touch: string; note?: string }): Promise<unknown>;
  /** With an agreed weight or touch, a new weighing waits for his OK. The disputed one never changes. */
  closeDispute(id: string, body: { outcome: string; agreedWeight?: string; agreedTouch?: string }): Promise<unknown>;
  getRecord(token: string): Promise<RecordView>;

  // Demo
  demoReset(): Promise<DemoResetResult>;
  demoSession(): Promise<DemoSession>;
  simulateReply(body: { weighingId?: string; moneyId?: string; decision: Decision }): Promise<{ id: string; status: string; simulated?: boolean }>;

  // Money given: advances and part payments, signed like a weighing
  recordMoney(body: NewMoneyEntry): Promise<MoneyEntry>;
  listMoney(query?: { partyId?: string; status?: MoneyEntry["status"] }): Promise<MoneyEntry[]>;
  settlementPreview(partyId: string): Promise<SettlementPreview>;
  benchMoney(workshopId: string): Promise<BenchMoney[]>;
  // Settlements and payments against the ones he approved
  listSettlements(partyId?: string): Promise<OwnerSettlement[]>;
  getSettlement(id: string): Promise<OwnerSettlement>;
  /** It waits for his OK; the settlement counts it as paid once he confirms. */
  recordPayment(settlementId: string, body: NewPayment): Promise<MoneyEntry>;

  // WhatsApp number changes, signed by both sides
  proposeNumber(partyId: string, whatsapp: string): Promise<{ plan: "same" | "first" | "confirm"; change: NumberChange | null }>;
  forceNumber(partyId: string, reason: string): Promise<NumberChange>;
  benchNumbers(workshopId: string): Promise<BenchNumber[]>;

  // Trust: privacy notice, WhatsApp opt-in, guardians, complaints, message costs
  /** Public: the privacy notice in one language. */
  getNotice(lang: Language): Promise<Notice>;
  getAccountPrivacy(t: string, lang?: Language): Promise<AccountPrivacy>;
  ackAccountNotice(t: string, body: TextAck): Promise<TextAckResult>;
  setAccountWhatsApp(t: string, body: TextAck & { decision: "agree" | "withdraw" }): Promise<AccountPrivacy["whatsapp"]>;
  listAccountGrievances(t: string): Promise<Grievance[]>;
  raiseGrievance(t: string, body: { text: string; lotId?: string }): Promise<Grievance>;
  ackConfirmNotice(token: string, body: TextAck): Promise<TextAckResult>;
  getGuardian(token: string, lang?: Language): Promise<GuardianView>;
  decideGuardian(token: string, body: TextAck & { decision: "agree" | "refuse" }): Promise<{ status: "confirmed" | "refused" }>;
  /** Wrong PIN: 401 BAD_PIN. */
  benchNotice(body: TextAck & { partyId: string; pin: string }): Promise<TextAckResult>;
  listGrievances(status?: "open" | "answered"): Promise<OwnerGrievance[]>;
  answerGrievance(id: string, body: { answer: string }): Promise<OwnerGrievance>;
  getLotMessages(id: string): Promise<LotMessages>;
  /** month is YYYY-MM; the API defaults to this month. */
  getMessageMeter(month?: string): Promise<MonthMeterView>;
  // Planner: away days (karigar by link, owner by token) and hallmarking trips
  listAway(t: string): Promise<AwayPeriod[]>;
  setAway(t: string, body: { from: IsoDate; to: IsoDate }): Promise<AwayResult>;
  confirmAway(t: string, id: string): Promise<AwayResult>;
  cancelAway(t: string, id: string): Promise<{ away: AwayPeriod }>;
  updateAccountSettings(t: string, body: { voiceReceipts?: boolean }): Promise<{ voiceReceipts: boolean }>;
  listPartyAway(partyId: string): Promise<AwayPeriod[]>;
  proposeAway(partyId: string, body: { from: IsoDate; to: IsoDate }): Promise<AwayResult>;
  cancelPartyAway(partyId: string, awayId: string): Promise<{ away: AwayPeriod }>;
  listHallmarkTrips(query?: { lotId?: string; centre?: string }): Promise<HallmarkTrip[]>;
  /** multipart: `data` JSON { centre, lotId?, pieces?, sentAt?, receivedAt? } and an optional `photo` of the receipt. */
  sendHallmarkTrip(form: FormData): Promise<HallmarkTrip>;
  /** multipart: `data` JSON { receivedAt? } and an optional `photo` of the receipt. */
  receiveHallmarkTrip(id: string, form: FormData): Promise<HallmarkTrip>;
  hallmarkCentres(): Promise<HallmarkCentres>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");
  return raw.endsWith("/v1") ? raw : `${raw}/v1`;
}

type Query = Record<string, string | undefined>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, value);
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * How long a page waits for the API before it shows the "could not reach" state instead of hanging.
 * PDFs (papers) get longer: Chromium renders them on the API.
 */
export const API_TIMEOUT_MS = 15_000;

/** A fetch that fails as NETWORK instead of hanging when the API is down or too slow. */
export async function fetchApi(url: string, init: RequestInit, timeoutMs: number = API_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (cause) {
    const slow = cause instanceof Error && cause.name === "TimeoutError";
    const base = url.replace(/\/v1\/.*$/, "/v1");
    throw new ApiError(0, "NETWORK", slow ? `The Otto API at ${base} did not answer in ${timeoutMs / 1000} seconds` : `Could not reach the Otto API at ${base}`, { cause: String(cause) });
  }
}

/** The real client: plain fetch, no caching, JSON in and out. */
export function createHttpApi(options: { token?: string | null; baseUrl?: string } = {}): OttoApi {
  const baseUrl = options.baseUrl ?? apiBaseUrl();

  async function call<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    const multipart = body instanceof FormData;
    if (body !== undefined && !multipart) headers["content-type"] = "application/json";
    if (options.token) headers.authorization = `Bearer ${options.token}`;

    const res = await fetchApi(`${baseUrl}${withQuery(path, query)}`, {
      method,
      headers,
      // FormData sets its own multipart boundary.
      body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
      cache: "no-store",
    });

    const text = await res.text();
    const json: unknown = text ? safeJson(text) : undefined;
    if (!res.ok) {
      const err = (json as { error?: { code?: string; message?: string; details?: Record<string, unknown> } })?.error;
      throw new ApiError(res.status, err?.code ?? `HTTP_${res.status}`, err?.message ?? res.statusText, err?.details);
    }
    return json as T;
  }

  const enc = encodeURIComponent;

  return {
    login: (phone, password) => call("POST", "/auth/login", { phone, password }),
    me: () => call("GET", "/auth/me"),

    listParties: (type) => call("GET", "/parties", undefined, { type }),
    getParty: (id) => call("GET", `/parties/${enc(id)}`),
    updatePartyTerms: (id, terms) => call("PATCH", `/parties/${enc(id)}`, { terms }),

    listLots: (query) => call("GET", "/lots", undefined, query),
    getLot: (id) => call("GET", `/lots/${enc(id)}`),
    getLotEvents: (id) => call("GET", `/lots/${enc(id)}/events`),
    getLotEvidence: (id) => call("GET", `/lots/${enc(id)}/evidence`),

    getWeighing: (id) => call("GET", `/weighings/${enc(id)}`),

    getConfirm: (token) => call("GET", `/confirm/${enc(token)}`),
    postConfirm: (token, body) => call("POST", `/confirm/${enc(token)}`, body),
    benchConfirm: (body) => call("POST", "/bench/confirm", body),
    benchWaiting: (workshopId) => call("GET", `/bench/${enc(workshopId)}/waiting`),

    getAccount: async (t) => {
      const account = await call<Account & { settlements: unknown[] }>("GET", "/account", undefined, { t });
      return { ...account, settlements: account.settlements.map(toWebSettlement).filter((x): x is Settlement => x !== null) };
    },
    decideSettlement: (t, id, body) => call("POST", `/account/settlements/${enc(id)}`, body, { t }),
    listConsents: (t) => call("GET", "/account/consents", undefined, { t }),
    grantConsent: (t, body) => call("POST", "/account/consents", body, { t }),
    revokeConsent: (t, id) => call("POST", `/account/consents/${enc(id)}/revoke`, {}, { t }),
    exportAccount: (t) => call("GET", "/account/export", undefined, { t }),

    getBoard: () => call("GET", "/board"),

    listAgentActions: (status) => call("GET", "/agent/actions", undefined, { status }),
    approveAgentAction: (id, body = {}) => call("POST", `/agent/actions/${enc(id)}/approve`, body),
    rejectAgentAction: (id, body = {}) => call("POST", `/agent/actions/${enc(id)}/reject`, body),
    runAgent: () => call("POST", "/agent/run", {}),

    createDispute: (body) => call("POST", "/disputes", body),
    listDisputes: (query) => call("GET", "/disputes", undefined, query),
    getDispute: (id) => call("GET", `/disputes/${enc(id)}`),
    advanceDispute: (id, body) => call("POST", `/disputes/${enc(id)}/advance`, body),
    recordAssay: (id, body) => call("POST", `/disputes/${enc(id)}/assay`, body),
    closeDispute: (id, body) => call("POST", `/disputes/${enc(id)}/close`, body),
    getRecord: (token) => call("GET", `/records/${enc(token)}`),

    demoReset: () => call("POST", "/demo/reset", {}),
    demoSession: () => call("POST", "/demo/session", {}),
    simulateReply: (body) => call("POST", "/demo/simulate-reply", body),

    getNotice: (lang) => call("GET", "/notice", undefined, { lang }),
    getAccountPrivacy: (t, lang) => call("GET", "/account/privacy", undefined, { t, lang }),
    ackAccountNotice: (t, body) => call("POST", "/account/notice", body, { t }),
    setAccountWhatsApp: (t, body) => call("POST", "/account/whatsapp", body, { t }),
    listAccountGrievances: (t) => call("GET", "/account/grievances", undefined, { t }),
    raiseGrievance: (t, body) => call("POST", "/account/grievances", body, { t }),
    ackConfirmNotice: (token, body) => call("POST", `/confirm/${enc(token)}/notice`, body),
    getGuardian: (token, lang) => call("GET", `/guardian/${enc(token)}`, undefined, { lang }),
    decideGuardian: (token, body) => call("POST", `/guardian/${enc(token)}`, body),
    benchNotice: (body) => call("POST", "/bench/notice", body),
    listGrievances: (status) => call("GET", "/grievances", undefined, { status }),
    answerGrievance: (id, body) => call("POST", `/grievances/${enc(id)}/answer`, body),
    getLotMessages: (id) => call("GET", `/lots/${enc(id)}/messages`),
    getMessageMeter: (month) => call("GET", "/messages/meter", undefined, { month }),
    listAway: (t) => call("GET", "/account/away", undefined, { t }),
    setAway: (t, body) => call("POST", "/account/away", body, { t }),
    confirmAway: (t, id) => call("POST", `/account/away/${enc(id)}/confirm`, {}, { t }),
    cancelAway: (t, id) => call("POST", `/account/away/${enc(id)}/cancel`, {}, { t }),
    updateAccountSettings: (t, body) => call("PATCH", "/account/settings", body, { t }),
    listPartyAway: (partyId) => call("GET", `/parties/${enc(partyId)}/away`),
    proposeAway: (partyId, body) => call("POST", `/parties/${enc(partyId)}/away`, body),
    cancelPartyAway: (partyId, awayId) => call("POST", `/parties/${enc(partyId)}/away/${enc(awayId)}/cancel`, {}),
    listHallmarkTrips: (query) => call("GET", "/hallmarking/trips", undefined, query),
    sendHallmarkTrip: (form) => call("POST", "/hallmarking/trips", form),
    receiveHallmarkTrip: (id, form) => call("POST", `/hallmarking/trips/${enc(id)}/received`, form),
    hallmarkCentres: () => call("GET", "/hallmarking/centres"),
    recordMoney: (body) => call("POST", "/money", body),
    listMoney: (query) => call("GET", "/money", undefined, query),
    settlementPreview: (partyId) => call("GET", "/settlements/preview", undefined, { partyId }),
    benchMoney: (workshopId) => call("GET", `/bench/${enc(workshopId)}/money`),
    listSettlements: (partyId) => call("GET", "/settlements", undefined, { partyId }),
    getSettlement: (id) => call("GET", `/settlements/${enc(id)}`),
    recordPayment: (settlementId, body) => call("POST", `/settlements/${enc(settlementId)}/payments`, body),

    proposeNumber: (partyId, whatsapp) => call("POST", `/parties/${enc(partyId)}/number-change`, { whatsapp }),
    forceNumber: (partyId, reason) => call("POST", `/parties/${enc(partyId)}/number-change/force`, { reason }),
    benchNumbers: (workshopId) => call("GET", `/bench/${enc(workshopId)}/numbers`),
  };
}

/** The running API's settlement (apps/api settlements.ts). */
interface ApiSettlement {
  id: string;
  status: "draft" | "sent" | "approved" | "questioned";
  labour: string;
  lines: { ref: string; item: string; piece: WeightText; labour: string }[];
  money?: { lines: MoneyLine[]; waiting: MoneyLine[]; disputed: MoneyLine[] };
  netPaise?: number;
  net?: string;
  labourPaise?: number;
  karigarNote: string | null;
  createdAt: string;
  payment?: SettlementPayment | null;
}

const moneyLine = (l: MoneyLine): SettlementLine => ({ label: l.label, amountPaise: -l.amountPaise, amountText: l.amountText, moneyKind: l.kind, date: l.date });

/**
 * The running API sends settlements in its own shape; the account page reads ours. Labour comes
 * line by line per lot, then each money entry he signed for, taken off as its own line.
 * Already in our shape (fixtures): passed through.
 */
export function toWebSettlement(raw: unknown): Settlement | null {
  if (!raw || typeof raw !== "object") return null;
  if ("period" in raw) return raw as Settlement;
  const s = raw as ApiSettlement;
  if (s.status === "draft") return null;
  const month = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(s.createdAt));
  return {
    id: s.id,
    period: month,
    counterparty: { id: "", name: "" },
    lines: [...s.lines.map((l) => ({ label: `Labour, ${l.ref} ${l.item}, ${l.piece}\u202Fg`, amountText: l.labour })), ...(s.money?.lines ?? []).map(moneyLine)],
    totalPaise: s.netPaise ?? s.labourPaise ?? 0,
    totalText: s.net ?? s.labour,
    status: s.status === "sent" ? "pending" : s.status,
    note: s.karigarNote ?? undefined,
    notCounted: [...(s.money?.waiting ?? []), ...(s.money?.disputed ?? [])].map(moneyLine),
    payment: s.payment ?? null,
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
