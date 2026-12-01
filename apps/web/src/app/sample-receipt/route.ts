/**
 * A drawn stand-in for a hallmarking centre's receipt, used by fixtures mode.
 * Labelled as a sample so it is never mistaken for a real document.
 */
export function GET() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">
  <rect width="300" height="400" fill="#EFEAE2"/>
  <rect x="30" y="24" width="240" height="352" rx="6" fill="#FFFFFF"/>
  <rect x="70" y="52" width="160" height="12" rx="6" fill="#1C140B"/>
  <rect x="100" y="76" width="100" height="8" rx="4" fill="#948B7F"/>
  <rect x="50" y="120" width="120" height="8" rx="4" fill="#E6DFD3"/>
  <rect x="50" y="144" width="90" height="8" rx="4" fill="#E6DFD3"/>
  <rect x="50" y="176" width="200" height="8" rx="4" fill="#E6DFD3"/>
  <rect x="50" y="196" width="160" height="8" rx="4" fill="#E6DFD3"/>
  <rect x="50" y="216" width="180" height="8" rx="4" fill="#E6DFD3"/>
  <text x="50" y="356" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="#7A5A16">Sample receipt</text>
</svg>`;
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
  });
}
