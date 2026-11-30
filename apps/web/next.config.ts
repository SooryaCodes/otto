import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Cache Components is off on purpose. Every page here is request specific
// (a karigar's signed link, a session, the demo store), so the classic
// dynamic rendering model is simpler and keeps pages fully server rendered.
const nextConfig: NextConfig = {
  // Do not let `next dev` write AGENTS.md; the README carries the same note.
  agentRules: false,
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
