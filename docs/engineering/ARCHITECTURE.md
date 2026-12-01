# Architecture

Otto records every gram of gold that changes hands between a jeweller, a workshop and a karigar, signed by both sides, and runs each order with an agent (Otto AI) that asks a person before anything important.

## Parts

```
Android app (owner, counter staff, delivery person)          [apps/android]
   │  photo + on-phone reading (ML Kit), offline queue
   ▼
API: NestJS                                                   [apps/api]
   │   ├─ Checker and ledger rules                            [packages/domain]
   │   ├─ OpenAI vision (second, independent reading)
   │   ├─ WhatsApp Cloud API (send, webhook)
   │   ├─ Sarvam (voice replies, voice reminders)
   │   ├─ Scheduler (Otto AI every 15 minutes, reminder ladder)
   │   ├─ PDF renderer (Chromium, our paper templates)
   │   └─ OpenAPI tools  ◄──── Otto AI on Lyzr (plans and drafts; never sends)
   ▼
PostgreSQL + file storage (photos, PDFs)
   ▲
Web: Next.js                                                  [apps/web]
   karigar account, confirm page, bench mode, board, lot replay, demo
```

## Rules every part keeps

1. **Models propose, code decides, people approve.** Models read displays, understand replies and draft text. Code computes every number and decides whether a weighing can go forward. A person approves anything that leaves the system or moves money.
2. **Two independent readings.** The phone reads the scale display on the device; the API asks a cloud vision model to read the same photo. The Checker accepts a weight only when both agree to the last digit.
3. **Integers only for gold and money.** Weights are integer milligrams; money is integer paise; rates are basis points. Strings with decimals exist only at the edges.
4. **Locked means locked.** A weighing confirmed by both sides is locked. A correction is a new entry that both sides confirm.
5. **One hash chain.** Every state change is an event whose hash covers its payload and the previous event's hash (`packages/domain/src/hash-chain.ts`). Any order can be replayed and verified.
6. **Balances are computed,** from locked weighings, never typed.
7. **Thin apps.** All rules live in the API and `packages/domain`. Apps display data, take photos and queue them offline, so a new platform (iOS) never re-implements logic.
8. **Simulated means labelled.** The bank feed, GST and e-way portals and lenders are simulated in this version, and every response and screen that uses them says so.

## The core flow: one weighing

1. The owner opens a lot and photographs the scale. The phone reads the display (ML Kit) and hashes the photo.
2. The app sends the photo, the phone reading, the hash and the capture time to `POST /weighings`.
3. The API stores the photo, asks the cloud model for a second reading, and runs `checkWeighing`.
4. Blocked: the app shows why (readings disagree, photo reused, too old, and so on) and asks for a retake.
5. Passed: the weighing is `pending`. The other side gets a WhatsApp message in their language with OK and Problem buttons (or a link, or a bench PIN).
6. OK: the weighing is `locked`, an event is chained, balances update.
7. Problem: a dispute opens. The usual scale gap first, then a third scale both named, then a neutral person. Every weighing is kept.

## Money and numbers are signed the same way

- **Advances and part payments** (`apps/api/src/money`) are entries the owner records and the karigar confirms through the same channels as a weighing: WhatsApp OK and Problem, the signed link, the bench PIN, and a voice reply read back for a tap. OK locks, Problem disputes and tells the owner. A settlement takes off only locked entries, one line each (`netMoney` in `packages/domain/src/money.ts`); waiting and disputed ones are listed, never taken off.
- **A WhatsApp number change** (`apps/api/src/parties/number-change.ts`) is proposed by the owner and takes effect when the karigar taps OK from his old number or enters his PIN at the bench. If the old phone is lost, the owner forces it with a written reason; that goes into the chain and to both numbers. Rules: `packages/domain/src/number-change.ts`.

## Otto AI

- One orchestrator agent on Lyzr holds a goal per open lot: delivered on time, settled by both sides, papers drafted, nobody owed.
- It runs every 15 minutes and on demand (`POST /v1/agent/run`). See `OTTO-AI.md`.
- Its tools are API endpoints described by the API's OpenAPI spec: read lots and history, draft a message, a re-plan, a settlement, a challan, a labour bill, match a payment, raise an alert.
- Every tool that would change something creates a **draft** in the approval queue. Nothing is sent or stored as final until a person approves.
- Dates come from `planner.ts`, money from `papers.ts`. The agent never computes either.

## Data

PostgreSQL. Main tables: `workshops`, `users`, `parties`, `terms`, `orders`, `order_lines`, `lots`, `weighings`, `confirmations`, `disputes`, `events`, `agent_actions`, `documents`, `payments`, `consents`, `ai_calls`, `money_entries`, `number_changes`. A row in `confirmations` signs either a weighing or a money entry, never both. Schema lives in `apps/api/src/db/schema.ts` (Drizzle), migrations in `apps/api/drizzle/`.

## Hosting

| Part | Where |
|---|---|
| API | Railway (Docker, with Chromium for PDFs) |
| PostgreSQL and storage | Supabase |
| Web | Vercel |
| Android app | APK on GitHub Releases |

## Adding iOS later

The API is the only place rules live, and its OpenAPI spec generates the client for any app. The Android app keeps its screens in `docs/engineering/MOBILE-SPEC.md` (screen by screen: data, actions, states, copy keys) and its strings in shared translation files. An iOS app in Swift and SwiftUI follows the same spec, uses Apple Vision for the on-phone reading, and needs no backend changes.
