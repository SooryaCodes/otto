# Changelog

All notable changes to Otto are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Disputes and assay, the screen: `GET /v1/disputes` takes `?status=open|closed&lotId=&partyId=` and says who opened each (`openedBy`); `GET /v1/disputes/:id` sends the weighing as read, what each side said and when, the steps from the chain, the ladder and the actions allowed now (`@otto/domain` `disputeLadder`, `disputeActions`, `canAdvanceDispute`). Advancing now refuses a step behind or equal to the current one. Locking rules are unchanged.
- Each open dispute is a Needs you alert on the board (`kind: 'dispute'`, `disputeId`), and his account entries and confirm link carry `dispute` (its step, and the agreed weighing's confirm link while it waits) and `correctionOf`.
- Web: a Disputes page in the Records group and a dispute page: the weighing as read, what each side said and when, the steps with the current one marked, and the one next move (move on with a note, name the assay centre, write the assay touch, close with an agreed weight or touch). After a close, the agreed weighing with "Waiting for his OK" or "Locked". Today's Needs you and the lot link to it. In the owner's language.
- Web: on his account and the confirm page, a disputed weighing says it is in dispute and at which step, and gives "Check the agreed weight" when one waits for his OK; an agreed weighing says what it stands in for. Words in en, ml, hi, bn and ta (drafts).
- Android: a Disputes list and a Dispute screen for the owner, reached from Needs you and from a lot. Each shows the weighing as read, what each side said and when, the steps with the current one marked, and the one next action (move on with a note, name the assay centre, write the assay touch, or close with an agreed weight or touch), each with a confirmation. After a close, the agreed weighing and whether it waits for his OK or is locked. The reading is never changed.
- Sample data: the API's demo has a weight dispute at the third scale; the web and Android samples have three (a weight at the third scale, a touch at the assay centre, one closed and waiting for his OK), and their fake servers follow the API's ladder.
- Payments against a settlement he approved: `POST /v1/settlements/:id/payments` records cash, a bank transfer or UPI, part or whole, with an optional reference and TDS taken off as the owner wrote it. He confirms it like any money (WhatsApp OK and Problem, the confirm link, the bench PIN; a voice reply is read back and only a tap locks), then gets a receipt with paid and left (`otto_payment_receipt`). An approved settlement carries `payment` (paid, waiting, left); `GET /settlements?partyId=` and `GET /settlements/:id`. Web: the karigar's page and a settlement page `/settlements/[id]` record it; his account shows paid and left, and money waiting for his OK opens its confirm page. Android: the person page records it; Needs you lists payments he has not confirmed.
- Silver labour has its own rate: `terms.silverLabourPaisePerGram` on a person (null until set) and on each silver lot as it was issued. Shown and set on the web karigar page and the Android person page (and when adding someone on Android); he is told the change on WhatsApp in his language.
- Needs you resolves an item when what it was about is decided elsewhere: the weight he said OK or Problem to, the money he signed, the dispute closed, the away dates confirmed or taken off, the guardian's answer, the number change or settlement decided, the complaint answered, the lot closed. Each is an `agent.resolved` event with the reason (`resolvedWhy`). `GET /agent/actions` leaves them out unless `status=resolved`; the web Otto AI page and Android Needs you show them folded.
- Android: today's rate in Settings, labelled from the purity it was saved for.
- Web: a karigar's account lists each weight waiting for his OK under "Waiting for you", right under his gold, with "Check this weight" to its confirm page. `GET /account` signs a confirm link (`confirmUrl`, 7 days) on every pending entry.
- Web: Today notes gold given but not yet OK'd on the karigar's row ("35.000 g waits for OK"), and Lots shows the waiting weight with "Waits for OK", so gold out of the ledger is never out of sight.
- Web: the sample workshop says what a reply did ("Shafeeq said OK. 35.000 g is locked, signed by both sides") with the handover painting and a link to the lot.
- Web: the bench tablet's name tiles say how much waits for each person, in five languages.
- `docs/engineering/PRODUCT-AUDIT.md`: seven journeys timed before and after, and the findings by importance.
- Android: the privacy notice shown in person. Adding someone has "Show the notice", in their language from `GET /notice?lang=`, then "I showed this notice", which sends `noticeShown`. A person whose notice is still needed has the same card on their page, which records it with `POST /parties/:id/notice`. The sample shows the domain's own text, with the same SHA-256 in all five languages.
- Android: a complaint that came as a voice note plays in the answer sheet in Needs you (play and pause, a gold bar, the time; the platform's MediaPlayer, no new library), with what Otto heard under it. The sample has one from Manoj.
- Touch on every weighing, with a photo of the testing slip. Fine gold is worked out from each weighing's own touch, rounded once to the nearest milligram.
- A return tested below the touch given, beyond the agreed tolerance (0.40 by default), becomes a Needs you item. Its dispute can go to melt and fire assay at a centre both sides name, and the result is recorded.
- Stone-set, kundan and enamel work: stones given and returned in grams or carats, gross and net kept, and wastage that can differ by kind of work.
- Touch-based settlement: returned pieces credited at an agreed touch.
- Advances and part payments are entries the karigar signs: WhatsApp OK or Problem, the confirm link, or his bench PIN. A voice reply is read back and only a tap locks. A receipt follows each lock, and his account shows the money he got.
- Settlements take off only money he signed for, one line each. Unsigned and disputed entries are shown, never taken off. `GET /settlements/preview` shows a settlement as it would be drafted now.
- Away dates for home trips: a karigar sets his own days or confirms the owner's entry. The workshop sees only "away" and the dates. Lots pushed past their due date are flagged and Otto AI drafts a new date to approve.
- Hallmarking trips with the centre's receipt photo. Turnaround per centre is the median of its last 10 trips; the Planner uses it from three trips, else 3 days.
- Spoken receipts as WhatsApp voice notes in his language, when he asks for them and only inside the 24-hour window (Sarvam Bulbul, simulated by default).
- A "?" on every main screen speaks a short explanation in the user's language and shows the words (web Speech API, Android TextToSpeech).
- HUIDs from the hallmarking receipt, with its photo, linked to the lot. Status: in stock, sold, melted or returned.
- Sale bills for hallmarked pieces: each HUID, gold and silver, purity in carat and fineness, hallmarking charges and the BIS purity line.
- Kerala e-way check at the owner's own rate before a big issue, delivery or hallmarking trip is saved, with Part A as a sheet and as JSON. Nothing is filed.
- Gold held, entrusted and in hand on any date (Kerala Trade Circular 1/2025) as JSON, CSV and PDF.
- ITC-04 Table 4 and 5A rows and Tally Prime vouchers for a period, marked for a CA's check. Samples in `papers/compliance/`.
- Evidence PDF for a lot or a karigar's whole account, with its SHA-256, the chain head and a pre-filled Part A of the Section 63(4) certificate (a draft for a lawyer).
- Privacy notice in five languages, read before a person's first OK. Every text shown is stored with its version and SHA-256. `PRIVACY.md` and `BREACH-RUNBOOK.md` (drafts for a lawyer).
- A helper under 18 needs a guardian's OK, by WhatsApp or link, before gold is issued or anything is confirmed.
- Complaints from the account page or WhatsApp ("complaint" in five languages), with a 90-day clock and the owner's answer.
- WhatsApp opt-in recorded per number with the date, the channel and the exact words. STOP or the account page withdraws it.
- A WhatsApp cost meter per lot and per month.
- Voice notes kept as evidence with their SHA-256 and shown on the lot.
- Reply intent eval per language: `pnpm -F @otto/eval replies` and `replies:holdout`.
- Illustrations: ten painted pieces for empty states, sign-in, the locked moment and errors, on the web and Android (`docs/engineering/ART.md`, the Illustrations section of `DESIGN.md`).
- Web: `/people` and a karigar's page `/people/[id]` with his settlement now and Give money; `/hallmarking`, `/papers` and `/grievances` (complaints); the guardian's page `/g/[token]` and the notice `/n`. Touch, stones, net and silver on the lot, board, account and confirm pages. HUIDs, the evidence PDF, messages and voice notes on the lot. Away days, voice receipts, privacy choices and complaints on the karigar's account.
- Android: touch, slip photo and stones on Weigh; gross, net, fine and the touch check on the lot; kind of work on a new lot; silver out on Today; a person page with advances, away dates and the voice switch; unsigned money and complaints in Needs you; hallmarking trips, HUID entry with the receipt photo, and the e-way warning before a big issue is saved; under 18, guardian and opt-in when adding a person. Room v2 with `MIGRATION_1_2`.
- Android demo build (`./gradlew :app:assembleDemo`): R8, the sample workshop, arm64 and armv7 only, installs next to the real app as `com.zevoralabs.otto.demo`, signed with the debug key, about 24 MB.
- API migrations 0004 to 0009: touch and stones, money entries and number changes, papers and HUIDs, trust, planner trips, one hallmarking trip record.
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

### Changed
- Closing a dispute with an agreed weight or touch (`POST /disputes/:id/close`) no longer changes or locks the disputed weighing. The weighing keeps what was read and stays disputed; what both agreed is a new weighing (`AGREED_AFTER_DISPUTE`, `correctionOf` in its event) that goes to the karigar with OK and Problem and locks only on his OK. The dispute shows it as `correction` (migration 0010).
- `heldFine` is gold still out: open lots only. A closed lot's loss is final and is reported as `lostFine` (held = issued - returned - lost), so a karigar who returned everything is no longer told he holds gold, and the board's "Gold out" matches the record of gold held and entrusted. His account and the owner's page for him show the gold lost in making on finished lots, in all five languages.
- A lot cannot close while a weighing on it waits for an OK or an open dispute (409 `WEIGHINGS_WAITING`). Locking the scrap closes the lot only when nothing else on it waits; otherwise it closes when the last one locks.
- The board's "Owed to karigars" is computed: labour on confirmed returns not yet settled, less money he signed for, plus settlements drafted or sent and not yet decided. It was always zero on the real API.
- The 24-hour WhatsApp window belongs to the number that wrote in. A message to a new number, or to an old one being told it was replaced, is never sent free-form, and a confirmed number change closes the old number's window (a new guardian number too).
- The lender record checks that every locked weighing carries the karigar's own OK before it says "Every entry was confirmed by both sides".
- A karigar is told on WhatsApp, in his language, whenever someone sets a new bench PIN for him.
- Web: a page waits at most 15 seconds for the API (60 for papers, 5 for the landing page's sample links) and then shows the "could not reach" state, instead of hanging.
- Web and Android: a person's page shows the silver he holds, apart from gold. Android's Today bar names the biggest holders first.
- Web landing: the hero is one scene at every width. From 1024 px the words sit on the left and the scene on the right starts at the bar's edge, the hands reaching in, the live card standing on the bench in front of the scale, sized so OK stays on the first screen at 1440 by 900 and 1280 by 800; on phones the card comes first with the painting under it. A proof line under the buttons links to the reply test. How it works puts its stops under the heading. The sample buttons open the sample in one tap.
- Web: pages opened from a link share one bar (the Otto mark, help, language) with the secure-link line on its own line; bilingual buttons put the English under his language in small type instead of breaking mid-phrase.
- Web: on a short phone (360 by 640) the confirm page sets the photo beside the weight, so OK and Problem are on the first screen.
- Web: placeholders use a new `ink-hint` (4.6:1); selected text takes a pale gold; a lot's Given and Back sit side by side on phones.
- Web: Anek loads as one static 600 weight and owner pages name languages in English: the landing's fonts drop from 969 KB to 450 KB, the confirm page's from 226 KB to 161 KB and Today's from 450 KB to 65 KB.
- Web: the share image matches the landing: "Manoj, 9 PM, Thrissur. 124.300 g on his bench." in Anek, one line saying what Otto is, and the hero painting on the page ground. Static cuts of Anek and Geist and a PNG of the painting sit in `apps/web/assets/og`.
- The lot's chain line on the web and Android says what each number counts: "The workshop's record checks out: 214 entries, 9 of them for this lot", in all five languages. It said "All N steps verified".
- Gold and silver are separate accounts on balances, the board, the karigar's account, settlements and receipts. They never add into each other.
- A WhatsApp number change waits for his tap from the old number or his bench PIN. A lost phone can be forced by the owner with a written reason, which is logged and sent to both numbers. `PATCH /parties/:id` with a new number now only proposes it.
- Every business message goes through one send policy: free-form inside the 24-hour window; outside it, a utility template only to a number that opted in; otherwise it is withheld and the owner gets the signed link to hand over.
- WhatsApp messages in five languages: the confirm message shows gross, stones, net and touch and says silver for silver lots; the settlement-ready message shows money taken off and the net.
- One hallmarking trip record: centre, times for the Planner's turnaround, grams sent and back, and the receipt photo, on one card on the lot page, the Hallmarking page and the Android lot screen. A trip with a weight is checked against Kerala's ₹10 lakh e-way limit before saving; marking it back takes the weight back, and what the centre kept shows on the trip and in the held record. Replaces the `/papers/hallmarking` routes and the `hallmark_weights` table (migration 0009).
- Anek replaces Instrument Serif for titles and the big figure, on the web and Android: Anek Latin, with Anek Malayalam, Bangla, Devanagari and Tamil for titles in those scripts, and taller lines for Indian scripts. No serif anywhere.
- Web: a finished owner shell. A full-height sidebar with the workshop, Today, Lots, People, Otto AI and a Records group (Hallmarking, Papers, Complaints), the sample marker, the bench tablet and the signed-in person. Phones get a top bar and a five-tab bottom bar.
- Web: no developer words in the product. "Sample" replaces Simulated, fixtures mode and placeholder; error pages use plain words.
- Web: the landing page rebuilt. One karigar at 9 PM with the live confirm page, the held-out reply test (0 false OKs in 50), the four steps, five languages, both sides, honest limits and the sample workshop's first screen. The photographs, the Checker demo and the pricing table are gone.
- Android: the bottom tab is "Needs you", and tabs pop back to Today. Sample data controls follow `BuildConfig.ALLOW_SAMPLE` instead of `DEBUG`, so the demo build has them.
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

### Fixed
- Silver lots were paid at the gold labour rate (495 g of silver anklets at ₹1,48,500). Settlements, the preview, Otto AI's settlement draft and labour bills now use the silver rate, or carry no silver labour and say so until one is set. Sale bills and the e-way value no longer fall back to the gold rate for silver either.
- "Owed to karigars" stopped counting a settlement once he approved it; it now counts what is left until each payment is confirmed.
- Needs you kept alerts whose subject was decided ("give him this link" after he confirmed, a guardian alert after the guardian agreed, a touch alert after the dispute closed); the owner had to reject each one.
- The papers page labelled the gold rate "22K" even when it was saved for 999. Rates carry the label of their saved purity (`label`, "24K 999"), and the web and Android label them from it.
- Away dates sent with a reason returned the generic 400 `BAD_REQUEST`. They return 400 `AWAY_REASON_NOT_KEPT`, saying the reason is never stored, and the web and Android say so plainly.
- Rejecting a settlement draft left its lots inside a settlement nobody would send, so they were never settled again; the draft settlement is now dropped with it.
- Web: an open lot's "Not back yet" showed everything given, whatever had come back, on the real API. It is given less back so far. A closed lot says "Pure lost" instead of "Pure still out".
- A lot's touch check read the disputed return a fire assay had replaced, so a settled lot still showed "touch below terms".
- The sample workshop's closed lot was due the day before it came back, so the sample lender record showed 0% on time.
- Web: the Kerala stock record no longer shows minus grams for held and in hand before an opening stock is entered.
- Web: the sample lender record judged wastage on half-finished lots (38.4% against 4.5% for Biswajit); it now uses finished lots only and gold only, as the API does.
- Web: the landing no longer promises "Give gold to a karigar" in the sample, which the web cannot do.
- Web: status dots on a lot's weighings carry their word on phones; Needs you, People notes and hallmarking centre names are no longer cut; landing footer links are 44 px.
- Web: a narrow no-break space (U+202F) before every weight's unit, as on Android, so the "g" never wraps onto a line alone. `Grams` and the bench used a thin space, and weights in sentences a plain one.
- Android: a 400 `GUARDIAN_NEEDED` from adding a person shows each of `details.problems` under its field, in the user's language, instead of the API's English message at the foot of the form.
- "Not right" in Bengali (ঠিক নেই, thik nei) was read as OK and could have locked a weighing. An OK word with a negation beside it now counts as a problem, and a colon or semicolon after a word no longer hides it from the classifier.
- Challans and labour bills printed 999 silver as 24K. Paper templates fall back to Noto fonts for Indian scripts.
- Web: the settlement page expected fields the API never sent (period and pending status); one adapter in `client.ts` maps them.
- Web: design audit of every page (`docs/engineering/DESIGN-AUDIT.md`), including HUID Mark sold, melted and returned buttons that never sent their status, the masked number in both places on a karigar's page, card holes, the contrast of empty values and 44 px tap targets.
- Android: design audit of every screen (`docs/engineering/DESIGN-AUDIT-ANDROID.md`), 30 fixes: Needs you shows days, not ISO dates; rows, headings and buttons safe for Malayalam and Tamil; the camera edge to edge; round buttons 48 dp; a visible off switch; no developer words.
- Patching one field of a person (`PATCH /parties/:id`) no longer resets their language to English, clears their WhatsApp number and puts their terms back to the defaults. Zod 4 applies defaults inside `partial()`, so the patch schema is now written out without defaults.

### Security
- Locked means locked in the database: triggers refuse any change to a locked weighing's weight, touch, stones, lot, photo or status, to a locked money entry, and any change to or removal of a signature (migration 0010). Only the sample workshop may be deleted on reset.
- Events can never be changed or deleted, and messages, model calls, privacy acknowledgements and complaints are kept at least a year (database triggers, migration 0007). Only the sample workshop is exempt.
- Nobody can confirm a weight, money or a settlement until they have read the current privacy notice, and a person under 18 not until the guardian agrees (403 `NOTICE_NEEDED`, `GUARDIAN_PENDING`, `GUARDIAN_REFUSED`).
- Web: security headers on every page, and `no-referrer` on pages opened from a signed link so the token never leaks to a linked site.
- Every change to a person or their terms is a hash-chained `party.updated` event, and the person is told in their language. A WhatsApp number change is sent to both the old and the new number, so a number cannot be switched quietly to one someone else controls.
- CI on every push: privacy check, rules and API tests against Postgres, web typecheck, lint and build, Android unit tests and a debug APK.
- API: security headers (helmet), rate limits per client IP behind the proxy (300 a minute by default; 10 a minute for sign-in; 20 for bench PINs), request ids on every response and log line, a 1 MB JSON limit, CORS limited to the web origins, and production refuses to start with default or short secrets.

## [0.1.0] - 2026-11-20

### Added
- Product design: field interview, agent design, 47 screens, screen designs PDF, sample papers.
