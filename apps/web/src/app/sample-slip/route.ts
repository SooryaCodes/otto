import type { NextRequest } from "next/server";

/**
 * A drawn stand-in for a touch testing slip, used by fixtures mode. Shows the touch so pages look
 * real without shipping any photos.
 */
export function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("touch") ?? "";
  const touch = /^\d{1,3}\.\d{2}$/.test(raw) ? raw : "00.00";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">
  <rect width="300" height="400" fill="#FFFFFF"/>
  <text x="150" y="60" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="700" fill="#1C140B">Testing slip</text>
  <text x="30" y="130" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" fill="#5F574D">Gold (Au)</text>
  <text x="270" y="130" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="26" font-weight="700" fill="#1C140B">${touch}</text>
  <text x="30" y="180" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="#5F574D">Method: XRF, surface</text>
  <text x="16" y="386" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#7A5A16">Sample slip · Simulated</text>
</svg>`;
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
  });
}
