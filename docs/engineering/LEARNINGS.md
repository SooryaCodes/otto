# Learnings

Things that cost time to find out. Newest first.

## 2026-11-30
- **NestJS 12 is ESM-only** and its CLI (`nest new`, `nest generate`) needs Node 22.22.3+, 24.15+ or 26+. New projects default to Vitest. Running an app needs Node 20.19+ (for `require(esm)`).
- **Prisma's `latest` npm tag pointed at an 8.0 release candidate** on this date (7.10.1 was tagged `prev`). We use Drizzle instead.
- **`@noble/hashes` v2 needs explicit `.js` subpaths:** `@noble/hashes/sha2.js`, `@noble/hashes/utils.js`.
- **Homebrew Node broke after a simdjson upgrade** (`Library not loaded: libsimdjson.27.dylib`). `brew upgrade node` fixed it.
- **Fine gold rounding must be fixed in one place.** Rounding each weighing separately and rounding a sum differ by a milligram; balances round per weighing (`fineMg` on each locked weighing, gross plus scrap for returns).
