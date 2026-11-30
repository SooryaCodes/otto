# Changelog

All notable changes to Otto are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Android: workshop settings from the API (name, scale decimals and capacity; owner only, cached offline), recent weighings from `GET /weighings` with unsent ones on top, switching between sample and real data clears every cached thing and the session, an R8 release build signed from `keystore.properties` (made by `scripts/make-keystore.sh`, which asks for every password) with a debug-key fallback, SVG sample photos shown, and 10 more tests (51).
- Landing page (`/`): the promise beside a live confirm card, the four steps, a working **Try the Checker** built on `@otto/domain` (also without JavaScript), the three sides, Otto AI asking first, five languages, pricing and fair questions. Share image, sitemap, robots, owl icon, and credited Wikimedia Commons photographs (`public/landing/CREDITS.md`).
- Web: the karigar's account has a My record section in five languages. He shares his record with a bank or a person for 1, 3 or 6 months, sends the link on WhatsApp, stops a share in one tap, sees earlier shares and downloads his data. The owner's lot page downloads the evidence file.
- Evidence export for a lot (`GET /v1/lots/:id/evidence`): the lot, each weighing with its photo hash and confirmations, and its chained events, with the SHA-256 of the record and the head of the workshop chain. Anyone can recompute the hash; it gives the hash value and algorithm a section 63(4) certificate needs.
- A receipt after every lock: the karigar gets a short message in his language with what was locked and the pure gold he now holds.
- `docs/research/IMPROVEMENTS.md`: what to build next, ranked by value for effort, with sources.
- API: a karigar can list everyone he shared his record with, take a share back in one tap (`consent.revoked` event, the link stops at once) and download a copy of everything held about him (`GET /v1/account/export`).
- Workshop settings (`GET`/`PATCH /workshop`): details for papers and the scale profile (2 or 3 decimals, capacity), which the Checker now uses for every weighing; recent weighings list (`GET /weighings`).
- Monorepo layout: `apps/api` (NestJS), `apps/web` (Next.js), `apps/android` (Kotlin), `packages/domain` (shared rules), `eval/` (scale reading accuracy).
- Engineering docs: architecture, decision records, learnings, contributing guide, API contract, mobile and web specs.
- `@otto/domain`: weights in integer milligrams, the Checker (two readings must agree, fresh unused photo, possible weight and step), SHA-256 hash chain, balances and lot loss, labour and sale bill maths, planner.
- API (NestJS 12, PostgreSQL, Drizzle): sign-in, parties, orders, lots with planned due dates, weighings with photo upload and the Checker, safe retries by client id, confirmations by signed link, bench PIN and WhatsApp quick replies, disputes on Problem, the karigar's own account, the owner's board, a hash-chained event log with verification, and a sample workshop for demos.
- Adapters with simulated drivers for the cloud scale reading (OpenAI), WhatsApp, storage (local or Supabase); every model call is logged.
- Otto AI: runs every 15 minutes or on demand; reminder ladder (text at 2 hours, voice-style at 6, owner alert at 24); drafts re-plans with a code-checked date, challan and labour bill with amounts from code, and friendly wastage questions; an approval queue where Approve runs the action and Reject records why; Lyzr driver with OpenAPI tools at `/v1/tools/openapi.json`.
- Papers: delivery challan and labour bill PDFs (A4, Chromium), numbered by financial year, amount in words.
- Payments: paste a bank SMS; the amount is matched to a labour bill's expected payment after TDS (bank feed simulated).
- Android app (Kotlin, Compose): sign-in, today, lots, lot detail with close, parties, the weigh flow (CameraX with an on-device ML Kit reading, SHA-256 of the photo, passed, warning and blocked results with retake, live status), Needs you approvals, settings; an offline queue (Room and WorkManager) that sends oldest first and retries with the same client id; a fake API for working without the server; Instrument Serif and Geist bundled (OFL); 41 unit and contract tests. Built to `DESIGN.md` and `MOBILE-SPEC.md` so an iOS app can follow the same screens.
- Web (Next.js 16, shadcn/ui, next-intl): landing page, sample workshop, board, lot detail with a live hash-chain replay, approvals, the karigar's account, confirm and bench pages (mobile first, forms work without JavaScript), lender record, accuracy page; five languages for karigar pages (drafts for native review); fixtures mode for working without the API.
- Voice order: the owner speaks an order; it is transcribed and turned into a draft order with a strict schema, never created until the owner checks it.
- Typed and voice replies on WhatsApp: a clear typed OK or Problem in any of five languages counts when exactly one weighing is waiting; voice notes are transcribed with Sarvam and read back for a tap; anything unclear goes to the owner as an alert, never guessed.
- Settlements: built by code per karigar from confirmed returns (labour, wastage saved or over, wastage as wage when agreed); the owner approves, then the karigar approves or questions it from his own link.
- Disputes: the usual scale gap, then a third scale, then a neutral person; closing with an agreed weight locks it while the original reading stays in the log.
- The karigar's record and consent: only he can share it, with one viewer, until a date he sets; the lender view says the connection is simulated.
- Accuracy harness: `POST /v1/eval/read` and `eval/run.mjs`, scoring cloud and phone readings per data source, with wrong weights accepted counted separately; photos never committed.
- Deploy: API Dockerfile (with Chromium for PDFs) and Railway config; `DEVELOPMENT.md` for setup, tests and deployment.
- Docs: `OTTO-AI.md` (how the agent works, its limits, Lyzr set-up), `WHATSAPP.md` (template, webhook).

### Fixed
- Patching one field of a person (`PATCH /parties/:id`) no longer resets their language to English, clears their WhatsApp number and puts their terms back to the defaults. Zod 4 applies defaults inside `partial()`, so the patch schema is now written out without defaults.

### Security
- Web: security headers on every page, and `no-referrer` on pages opened from a signed link so the token never leaks to a linked site.
- Every change to a person or their terms is a hash-chained `party.updated` event, and the person is told in their language. A WhatsApp number change is sent to both the old and the new number, so a number cannot be switched quietly to one someone else controls.
- CI on every push: privacy check, rules and API tests against Postgres, web typecheck, lint and build, Android unit tests and a debug APK.
- API: security headers (helmet), rate limits per client IP behind the proxy (300 a minute by default; 10 a minute for sign-in; 20 for bench PINs), request ids on every response and log line, a 1 MB JSON limit, CORS limited to the web origins, and production refuses to start with default or short secrets.

### Changed
- Each lot keeps the wastage allowance and labour rate agreed when it was issued (migration 0003, existing lots backfilled). A later change to a person's terms applies to new lots only; loss verdicts, the board and settlements use each lot's own terms.
- A voice reply no longer locks a weighing on its own. Otto reads back what it heard with OK and Problem buttons, and only the tap locks. Typed replies work as before.
- Speech to text moves to Sarvam `saaras:v4` with `mode=transcribe` (`saarika:v2.5` is deprecated).
- The API image renders PDFs with Debian's Chromium instead of Puppeteer's download, so it runs on amd64 and arm64.
- `GET /auth/me` includes the workshop, so the app shell shows its name.
- Sample workshop photos are drawn scale displays showing each weight, instead of blank placeholders; served files carry a no-scripts content policy.
- The lender record judges wastage only on closed lots.
- Design system (`docs/engineering/DESIGN.md`): warm neutral surfaces separated by tone, no grid backgrounds or hairline rules, one big figure per screen in Instrument Serif with Geist for the interface, one dark primary button, status as a dot and a word, much less text.
- A lot's loss is final and judged only once the lot is closed; confirming the returned scrap closes it (or `POST /lots/:id/close`). Open lots show what has come back so far.
- The sample workshop hands out signed links to its karigar views (`GET /demo/links`); the web landing and demo pages use them.
- Drafts say who made them (Otto AI on Lyzr, rules, or a template) and confidence only when a model gives one.
- `API.md` matches the running API.
- Scheduler instead of BullMQ for delayed work (ADR 0007).

### Removed
- `@nestjs/observe` and `@nestjs/mau`, which `nest new` adds by default (no telemetry to outside services).

## [0.1.0] - 2026-11-20

### Added
- Product design: field interview, agent design, 47 screens, screen designs PDF, sample papers.
