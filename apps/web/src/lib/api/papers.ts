import { ApiError, apiBaseUrl } from "./client";
import type { IsoDate, Metal } from "./types";

/**
 * The papers endpoints: the owner's rate, HUIDs, hallmarking trips, the Kerala e-way check and the
 * files for a CA. Kept apart from OttoApi so this feature stays in its own files.
 */

export interface PaperRate {
  paisePerGram: number;
  purityPpt: number;
  text: string;
}

export interface PaperSettings {
  pinCode: string | null;
  stateCode: string | null;
  rates: { gold: PaperRate | null; silver: PaperRate | null; date: IsoDate | null; isToday: boolean };
  eway: { applies: boolean; thresholdPaise: number; thresholdText: string };
}

export interface PaperSettingsPatch {
  pinCode?: string | null;
  gold?: { paisePerGram: number | null; purityPpt?: number };
  silver?: { paisePerGram: number | null; purityPpt?: number };
}

export type TripPurpose = "issue" | "hallmarking" | "delivery";
export type EwayLevel = "below" | "near" | "required" | "no_rate" | "not_kerala";

export interface EwayRequest {
  purpose: TripPurpose;
  lotIds?: string[];
  items?: { lotId?: string; metal?: Metal; purityPpt?: number; weight: string }[];
  documentNumber?: string;
  deliveryPin?: string;
}

export interface PartAField {
  code: string;
  label: string;
  value: string;
  toFill: boolean;
}

export interface EwayResult {
  purpose: TripPurpose;
  level: EwayLevel;
  warn: boolean;
  message: string;
  weight: string;
  goodsPaise: number;
  labourPaise: number;
  taxPaise: number;
  totalPaise: number;
  totalText: string;
  thresholdPaise: number;
  missingRates: Metal[];
  isSale: boolean;
  recipient: string | null;
  items: { label: string; metal: Metal; purityPpt: number; weight: string; valuePaise: number | null }[];
  partA: { fields: PartAField[]; reason: { code: string; text: string }; partBRequired: false; notes: string[] };
  needsCaCheck: true;
}

export type HuidStatus = "in_stock" | "sold" | "melted" | "returned";

export interface Huid {
  id: string;
  huid: string;
  lotId: string;
  lotRef: string | null;
  tripId: string | null;
  metal: Metal;
  purityPpt: number;
  purity: string;
  article: string;
  weight: string | null;
  centre: string | null;
  receiptUrl: string | null;
  receiptSha256: string | null;
  status: HuidStatus;
  soldTo: "consumer" | "jeweller" | null;
  documentId: string | null;
  next: HuidStatus[];
  createdAt: string;
}

export interface HuidItem {
  huid: string;
  article?: string;
  weight?: string;
}

export interface Trip {
  id: string;
  lotId: string | null;
  lotRef: string | null;
  centre: string;
  metal: Metal;
  purity: string;
  pieces: number;
  sent: string;
  sentOn: IsoDate;
  back: string | null;
  backOn: IsoDate | null;
  kept: string | null;
  status: "sent" | "back";
  eway?: EwayResult;
}

export interface SaleBillResult {
  id: string;
  number: string;
  total: number;
  totalText: string;
  url: string;
  huids: string[];
}

export interface HoldingsLine {
  metal: Metal;
  opening: string;
  received: string;
  delivered: string;
  lost: string;
  held: string;
  entrustedJobWork: string;
  entrustedHallmarking: string;
  inHand: string;
  jobWorkers: { id: string; name: string; weight: string; fine: string }[];
  centres: { name: string; weight: string; fine: string }[];
}

export interface HoldingsView {
  on: IsoDate;
  needsOpening: boolean;
  needsCaCheck: true;
  lines: HoldingsLine[];
}

export type DownloadRequest =
  | { kind: "lot-evidence-pdf"; id: string }
  | { kind: "party-evidence"; id: string; format: "json" | "pdf" }
  | { kind: "holdings"; format: "pdf" | "csv"; on?: IsoDate; openingGold?: string; openingSilver?: string }
  | { kind: "itc04"; table: "4" | "5A"; from?: IsoDate; to?: IsoDate }
  | { kind: "tally"; from?: IsoDate; to?: IsoDate }
  | { kind: "eway"; format: "pdf" | "json"; request: EwayRequest };

export interface DownloadFile {
  body: ArrayBuffer | string;
  contentType: string;
  filename: string;
}

export interface PapersApi {
  getSettings(): Promise<PaperSettings>;
  updateSettings(body: PaperSettingsPatch): Promise<PaperSettings>;
  checkEway(body: EwayRequest): Promise<EwayResult>;
  listHuids(query?: { lotId?: string; status?: HuidStatus }): Promise<Huid[]>;
  addHuids(lotId: string, body: { centre?: string; tripId?: string; items: HuidItem[] }, photo: Blob): Promise<Huid[]>;
  setHuidStatus(id: string, body: { status: HuidStatus; soldTo?: "consumer" | "jeweller"; note?: string }): Promise<Huid>;
  createSaleBill(body: { huidIds: string[]; shopId?: string; hallmarkingPaise?: number }): Promise<SaleBillResult>;
  listTrips(): Promise<Trip[]>;
  sendTrip(body: { lotId: string; centre: string; pieces: number; weight: string }): Promise<Trip>;
  tripBack(id: string, body: { weight: string }): Promise<Trip>;
  holdings(query?: { on?: IsoDate; openingGold?: string; openingSilver?: string }): Promise<HoldingsView>;
  download(req: DownloadRequest): Promise<DownloadFile>;
}

function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const text = q.toString();
  return text ? `?${text}` : "";
}

function filenameOf(res: Response, fallback: string): string {
  const m = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "");
  return m?.[1] ?? fallback;
}

/** The real client: plain fetch with the owner's bearer token, JSON in and out except files. */
export function createHttpPapersApi(options: { token?: string | null; baseUrl?: string } = {}): PapersApi {
  const baseUrl = options.baseUrl ?? apiBaseUrl();
  const enc = encodeURIComponent;

  async function raw(method: string, path: string, body?: BodyInit | object): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload, cache: "no-store" });
    } catch (cause) {
      throw new ApiError(0, "NETWORK", `Could not reach the Otto API at ${baseUrl}`, { cause: String(cause) });
    }
    if (!res.ok) {
      const text = await res.text();
      let err: { code?: string; message?: string; details?: Record<string, unknown> } | undefined;
      try {
        err = (JSON.parse(text) as { error?: typeof err }).error;
      } catch {
        err = undefined;
      }
      throw new ApiError(res.status, err?.code ?? `HTTP_${res.status}`, err?.message ?? res.statusText, err?.details);
    }
    return res;
  }

  const json = async <T>(method: string, path: string, body?: object): Promise<T> => (await raw(method, path, body)).json() as Promise<T>;

  return {
    getSettings: () => json("GET", "/workshop/papers"),
    updateSettings: (body) => json("PATCH", "/workshop/papers", body),
    checkEway: (body) => json("POST", "/papers/eway/check", body),
    listHuids: (q) => json("GET", `/huids${query({ lotId: q?.lotId, status: q?.status })}`),
    addHuids: async (lotId, body, photo) => {
      const form = new FormData();
      form.set("data", JSON.stringify(body));
      form.set("photo", photo, "receipt.jpg");
      return (await raw("POST", `/lots/${enc(lotId)}/huids`, form)).json() as Promise<Huid[]>;
    },
    setHuidStatus: (id, body) => json("POST", `/huids/${enc(id)}/status`, body),
    createSaleBill: (body) => json("POST", "/papers/sale-bills", body),
    listTrips: () => json("GET", "/papers/hallmarking"),
    sendTrip: (body) => json("POST", "/papers/hallmarking", body),
    tripBack: (id, body) => json("POST", `/papers/hallmarking/${enc(id)}/back`, body),
    holdings: (q) => json("GET", `/papers/holdings${query({ on: q?.on, openingGold: q?.openingGold, openingSilver: q?.openingSilver })}`),
    async download(req) {
      let res: Response;
      switch (req.kind) {
        case "lot-evidence-pdf":
          res = await raw("GET", `/lots/${enc(req.id)}/evidence/pdf`);
          break;
        case "party-evidence":
          res = await raw("GET", `/parties/${enc(req.id)}/evidence${req.format === "pdf" ? "/pdf" : ""}`);
          break;
        case "holdings":
          res = await raw("GET", `/papers/holdings${query({ on: req.on, openingGold: req.openingGold, openingSilver: req.openingSilver, format: req.format })}`);
          break;
        case "itc04":
          res = await raw("GET", `/papers/itc04${query({ table: req.table, from: req.from, to: req.to })}`);
          break;
        case "tally":
          res = await raw("GET", `/papers/tally${query({ from: req.from, to: req.to })}`);
          break;
        case "eway":
          res = await raw("POST", `/papers/eway/${req.format === "pdf" ? "sheet" : "check"}`, req.request);
          break;
      }
      return { body: await res.arrayBuffer(), contentType: res.headers.get("content-type") ?? "application/octet-stream", filename: filenameOf(res, `otto-${req.kind}`) };
    },
  };
}
