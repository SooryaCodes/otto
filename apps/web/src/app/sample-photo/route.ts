import type { NextRequest } from "next/server";

/**
 * A drawn stand-in for a scale photo, used by fixtures mode and the landing
 * sample. It shows the display reading so pages look real without shipping any photos.
 */
export function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("reading") ?? "";
  const reading = /^\d{1,5}\.\d{2,3}$/.test(raw) ? raw : "0.000";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
  <rect width="400" height="300" fill="#EFEAE2"/>
  <ellipse cx="200" cy="168" rx="150" ry="110" fill="#2A2018"/>
  <ellipse cx="200" cy="112" rx="96" ry="40" fill="#8C8172"/>
  <ellipse cx="200" cy="106" rx="84" ry="32" fill="#B7AD9C"/>
  <rect x="104" y="170" width="192" height="64" rx="10" fill="#1C140B"/>
  <rect x="114" y="178" width="172" height="48" rx="6" fill="#E9E1C8"/>
  <text x="200" y="214" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="700" font-variant-numeric="tabular-nums" fill="#1C140B">${reading}</text>
  <text x="276" y="192" text-anchor="end" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" fill="#1C140B">g</text>
  <text x="16" y="286" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#7A5A16">Sample photo · Simulated</text>
</svg>`;
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
  });
}
