# Learnings

Things that cost time to find out. Newest first.

## 2026-11-30
- **(web) `create-next-app` 16.4 turns on Cache Components and Partial Prefetching by default.** Every request-time read then needs a Suspense boundary. The web turns both off (`next.config.ts`) because all its pages are per request.
- **(web) `next dev` writes `AGENTS.md` when it detects a coding agent,** and its text has em dashes. `agentRules: false` in `next.config.ts` stops it and removes the file.
- **(web) A lot's events are a slice of the workshop chain,** so `verifyChain` on them fails (seq has gaps). The replay re-hashes each event with `eventHash` and checks links only where seq is consecutive; the API's `verify` covers the whole chain.
- **(web) shadcn 4.23 `init` takes `-b radix -p nova`** (not `radix-nova`) and adds the `cn` package in place of clsx plus tailwind-merge.
- **(web) `revalidatePath` inside a `useActionState` action re-renders the page** and can drop the client state that shows the result (the bench "Locked" message vanished). The bench action does not revalidate.
- **NestJS 12 is ESM-only** and its CLI (`nest new`, `nest generate`) needs Node 22.22.3+, 24.15+ or 26+. New projects default to Vitest. Running an app needs Node 20.19+ (for `require(esm)`).
- **Prisma's `latest` npm tag pointed at an 8.0 release candidate** on this date (7.10.1 was tagged `prev`). We use Drizzle instead.
- **`@noble/hashes` v2 needs explicit `.js` subpaths:** `@noble/hashes/sha2.js`, `@noble/hashes/utils.js`.
- **Homebrew Node broke after a simdjson upgrade** (`Library not loaded: libsimdjson.27.dylib`). `brew upgrade node` fixed it.
- **Fine gold rounding must be fixed in one place.** Rounding each weighing separately and rounding a sum differ by a milligram; balances round per weighing (`fineMg` on each locked weighing, gross plus scrap for returns).
