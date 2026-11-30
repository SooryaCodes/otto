import type {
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

  // Lots
  listLots(query?: { status?: "open" | "closed"; karigarId?: string }): Promise<Lot[]>;
  getLot(id: string): Promise<LotDetail>;
  getLotEvents(id: string): Promise<LotEvents>;
  /** The lot as an evidence file: record, photo hashes, chain, and a SHA-256 anyone can recompute. */
  getLotEvidence(id: string): Promise<unknown>;

  // Weighings
  getWeighing(id: string): Promise<Weighing>;

  // Confirmations
  getConfirm(token: string): Promise<ConfirmView>;
  postConfirm(token: string, body: { decision: Decision; note?: string }): Promise<DecisionResult>;
  /** `decision` defaults to ok in the running API; API.md lists only weighingId, partyId and pin. */
  benchConfirm(body: { weighingId: string; partyId: string; pin: string; decision?: Decision }): Promise<DecisionResult>;
  benchWaiting(workshopId: string): Promise<BenchWaiting[]>;

  // Karigar's own account
  getAccount(t: string): Promise<Account>;
  decideSettlement(
    t: string,
    id: string,
    body: { decision: "approve" | "question"; note?: string },
  ): Promise<Settlement>;
  listConsents(t: string): Promise<Consent[]>;
  grantConsent(t: string, body: { viewer: string; until: IsoDate }): Promise<ConsentGrant>;
  revokeConsent(t: string, id: string): Promise<Consent>;
  /** Everything the workshop holds about this person, as JSON. */
  exportAccount(t: string): Promise<unknown>;

  // Board
  getBoard(): Promise<Board>;

  // Otto AI
  listAgentActions(status?: AgentAction["status"]): Promise<AgentAction[]>;
  approveAgentAction(id: string, body?: { editedText?: string }): Promise<AgentAction>;
  rejectAgentAction(id: string, body?: { reason?: string }): Promise<AgentAction>;
  runAgent(): Promise<unknown>;

  // Disputes and records
  createDispute(body: { weighingId: string; reason: string }): Promise<Dispute>;
  getRecord(token: string): Promise<RecordView>;

  // Demo
  demoReset(): Promise<DemoResetResult>;
  demoSession(): Promise<DemoSession>;
  simulateReply(body: { weighingId: string; decision: Decision }): Promise<DecisionResult>;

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

/** The real client: plain fetch, no caching, JSON in and out. */
export function createHttpApi(options: { token?: string | null; baseUrl?: string } = {}): OttoApi {
  const baseUrl = options.baseUrl ?? apiBaseUrl();

  async function call<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    const multipart = body instanceof FormData;
    if (body !== undefined && !multipart) headers["content-type"] = "application/json";
    if (options.token) headers.authorization = `Bearer ${options.token}`;

    let res: Response;
    try {
      res = await fetch(`${baseUrl}${withQuery(path, query)}`, {
        method,
        headers,
        // FormData sets its own multipart boundary.
        body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
        cache: "no-store",
      });
    } catch (cause) {
      throw new ApiError(0, "NETWORK", `Could not reach the Otto API at ${baseUrl}`, { cause: String(cause) });
    }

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

    listLots: (query) => call("GET", "/lots", undefined, query),
    getLot: (id) => call("GET", `/lots/${enc(id)}`),
    getLotEvents: (id) => call("GET", `/lots/${enc(id)}/events`),
    getLotEvidence: (id) => call("GET", `/lots/${enc(id)}/evidence`),

    getWeighing: (id) => call("GET", `/weighings/${enc(id)}`),

    getConfirm: (token) => call("GET", `/confirm/${enc(token)}`),
    postConfirm: (token, body) => call("POST", `/confirm/${enc(token)}`, body),
    benchConfirm: (body) => call("POST", "/bench/confirm", body),
    benchWaiting: (workshopId) => call("GET", `/bench/${enc(workshopId)}/waiting`),

    getAccount: (t) => call("GET", "/account", undefined, { t }),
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
    getRecord: (token) => call("GET", `/records/${enc(token)}`),

    demoReset: () => call("POST", "/demo/reset", {}),
    demoSession: () => call("POST", "/demo/session", {}),
    simulateReply: (body) => call("POST", "/demo/simulate-reply", body),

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
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
