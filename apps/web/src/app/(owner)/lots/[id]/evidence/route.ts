import { getApi } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

/** The lot's evidence file, downloaded with the owner's session. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const token = await getSessionToken();
  if (!token) return Response.redirect(new URL(`/login?next=${encodeURIComponent(`/lots/${id}`)}`, request.url), 303);
  try {
    const file = (await getApi(token).getLotEvidence(id)) as { record?: { lot?: { ref?: string } } };
    const ref = (file.record?.lot?.ref ?? id).replace(/[^A-Za-z0-9_-]/g, "");
    return new Response(JSON.stringify(file, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="otto-evidence-${ref}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response("Could not export this lot. Sign in again and retry.", { status: 404, headers: { "cache-control": "no-store" } });
  }
}
