import { ApiError } from "@/lib/api";
import { type DownloadRequest, type EwayRequest, getPapersApi } from "@/lib/api/papers-api";
import { getSessionToken } from "@/lib/session";

const isoDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const weight = (v: string | null) => (v && /^\d{1,6}\.\d{3}$/.test(v) ? v : undefined);

/** Builds one of the known downloads from the query string. Anything else is refused. */
function requestOf(q: URLSearchParams): DownloadRequest | null {
  const id = q.get("id") ?? "";
  switch (q.get("kind")) {
    case "lot-evidence-pdf":
      return id ? { kind: "lot-evidence-pdf", id } : null;
    case "party-evidence":
      return id ? { kind: "party-evidence", id, format: q.get("format") === "pdf" ? "pdf" : "json" } : null;
    case "holdings":
      return { kind: "holdings", format: q.get("format") === "csv" ? "csv" : "pdf", on: isoDate(q.get("on")), openingGold: weight(q.get("openingGold")), openingSilver: weight(q.get("openingSilver")) };
    case "itc04":
      return { kind: "itc04", table: q.get("table") === "5A" ? "5A" : "4", from: isoDate(q.get("from")), to: isoDate(q.get("to")) };
    case "tally":
      return { kind: "tally", from: isoDate(q.get("from")), to: isoDate(q.get("to")) };
    case "eway": {
      const purpose = q.get("purpose");
      if (purpose !== "issue" && purpose !== "hallmarking" && purpose !== "delivery") return null;
      const lotId = q.get("lotId") ?? undefined;
      const w = weight(q.get("weight"));
      const request: EwayRequest = w ? { purpose, items: [{ lotId, weight: w }] } : { purpose, lotIds: lotId ? [lotId] : [] };
      return { kind: "eway", format: q.get("format") === "json" ? "json" : "pdf", request };
    }
    default:
      return null;
  }
}

/** Papers for the owner and the CA, downloaded with the owner's session. */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const token = await getSessionToken();
  if (!token) return Response.redirect(new URL(`/login?next=${encodeURIComponent("/papers")}`, request.url), 303);
  const req = requestOf(url.searchParams);
  if (!req) return new Response("Unknown download.", { status: 400, headers: { "cache-control": "no-store" } });
  try {
    const file = await getPapersApi(token).download(req);
    return new Response(file.body, {
      headers: {
        "content-type": file.contentType,
        "content-disposition": `attachment; filename="${file.filename.replace(/[^A-Za-z0-9._-]/g, "")}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Could not make this file. Sign in again and retry.";
    return new Response(message, { status: error instanceof ApiError && error.status >= 400 ? error.status : 502, headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" } });
  }
}
