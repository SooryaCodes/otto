import { getApi } from "@/lib/api";

/** "Download my data": everything the workshop holds about the person on this link, as a JSON file. */
export async function GET(request: Request): Promise<Response> {
  const t = new URL(request.url).searchParams.get("t") ?? "";
  try {
    const data = await getApi().exportAccount(t);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": 'attachment; filename="otto-my-data.json"',
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    });
  } catch {
    return new Response("This link is not valid", { status: 401, headers: { "cache-control": "no-store" } });
  }
}
