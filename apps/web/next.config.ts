import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Cache Components is off on purpose. Every page here is request specific
// (a karigar's signed link, a session, the demo store), so the classic
// dynamic rendering model is simpler and keeps pages fully server rendered.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Pages opened from a signed link carry the token in the URL; never send it on to another site.
const tokenPages = ["/a", "/a/:path*", "/c/:path*", "/records/:path*", "/g/:path*", "/n"];

const nextConfig: NextConfig = {
  // Do not let `next dev` write AGENTS.md; the README carries the same note.
  agentRules: false,
  // The dev badge sat on top of the signed-in person in the sidebar and in shared demos. Errors still show.
  devIndicators: false,
  poweredByHeader: false,
  // A phone photo of a hallmarking receipt is often over the 1 MB default; the API takes up to 8 MB.
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...tokenPages.map((source) => ({ source, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
