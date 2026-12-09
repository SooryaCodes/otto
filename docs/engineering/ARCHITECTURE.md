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
   │   ├─ Send policy (OutboxService) ──► WhatsApp Cloud API (send, webhook)
   │   ├─ Sarvam (voice replies; spoken receipts)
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
4. **Locked means locked.** A weighing confirmed by both sides is locked, and database triggers refuse any change to it, to a locked money entry or to a signature (migration 0010). A correction is a new entry that both sides confirm: closing a dispute with an agreed weight or touch makes one, and it locks only on the karigar's OK.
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
7. Problem: a dispute opens. The usual scale gap first, then a third scale both named, then a neutral person. Every weighing is kept; what both agree is a new weighing he confirms. A lot closes only when nothing on it waits.

## Money and numbers are signed the same way

- **Advances and part payments** (`apps/api/src/money`) are entries the owner records and the karigar confirms through the same channels as a weighing: WhatsApp OK and Problem, the signed link, the bench PIN, and a voice reply read back for a tap. OK locks, Problem disputes and tells the owner. A settlement takes off only locked entries, one line each (`netMoney` in `packages/domain/src/money.ts`); waiting and disputed ones are listed, never taken off.
- **Payments against a settlement** he approved are money entries too (`kind: 'payment'`, with the settlement, how it was paid, a reference and TDS as written). He confirms each the same way; only a confirmed one counts as paid, and the settlement shows paid and left (`settlementPaid` in `packages/domain/src/money.ts`). They are never taken off another settlement.
- **Silver labour** has its own rate per person and per lot; a silver lot with no agreed rate carries no labour and the settlement says so.
- **A WhatsApp number change** (`apps/api/src/parties/number-change.ts`) is proposed by the owner and takes effect when the karigar taps OK from his old number or enters his PIN at the bench. If the old phone is lost, the owner forces it with a written reason; that goes into the chain and to both numbers. Rules: `packages/domain/src/number-change.ts`.

## Touch and stones

`apps/api/src/touch` and `packages/domain/src/touch.ts`, `stones.ts`: every weighing can carry its tested touch (with a photo of the slip) and its stones. Fine metal is worked out per weighing at its own touch; a returned piece's stones are taken off its gross weight before any sum. Gold and silver are kept as separate accounts everywhere.

## Trust and the send policy

- **Privacy and consent** (`apps/api/src/trust`, texts in `packages/domain/src/privacy.ts`): the privacy notice, the WhatsApp opt-in, a guardian's consent for someone under 18, and complaints with a 90-day clock. Every acknowledgement stores the exact words with their version and SHA-256 (`privacy_acks`) and appends an event. `confirmGate` and `issueGate` (`packages/domain/src/trust.ts`) refuse a confirmation until the current notice is read and, for a minor, until the guardian agrees. Details: `PRIVACY.md` (a draft for a lawyer).
- **Send policy** (`apps/api/src/messaging/outbox.ts`): every business message goes through `OutboxService.toParty`. Inside the 24-hour window it is free-form; outside, a utility template only to a number that opted in; otherwise it is withheld and the owner is given the signed link. `meter.ts` prices what was sent, per lot and per month. Details: `WHATSAPP.md`.
- **Retention:** database triggers keep `events` append-only and keep `messages`, `ai_calls`, `privacy_acks` and `grievances` for at least a year (migration 0007).

## Planner: hallmarking trips and away dates

- **Hallmarking** (`apps/api/src/planner/hallmarking.ts`): one record per trip, with the centre, the times, the grams sent and back, and the receipt photo. Turnaround per centre is the median of its last 10 trips (`packages/domain/src/turnaround.ts`); the Planner uses it from 3 trips, else 3 days. A trip with a weight counts as gold entrusted for hallmarking until it is weighed back, and is checked against the e-way limit.
- **Away dates** (`apps/api/src/planner/away.ts`, rules in `packages/domain/src/away.ts`): a karigar's days away, set by him or entered by the owner and confirmed by him. Only the dates are kept, never a reason. Confirmed days that push a lot past its due date make it late, and Otto AI drafts a re-plan for the owner to approve.

## Papers for compliance

`apps/api/src/papers`: the owner's own rate for the day and the PIN code (`paper-settings.ts`), the Kerala e-way check and Part A (`eway.ts`), HUIDs from the hallmarking receipt (`huids.ts`), sale bills for hallmarked pieces (`sale-bill.ts`), gold held, ITC-04 and Tally exports (`ca-exports.ts`), and evidence PDFs with Part A of the Section 63(4) certificate (`evidence.ts`). Every sum and check comes from `packages/domain` (`trade-rules.ts`, `huid.ts`, `exports.ts`, `papers.ts`). Nothing is filed with a portal; each paper is marked for a CA's check or a lawyer's review.

## Voice

Speech to text for voice replies (`apps/api/src/speech`, Sarvam `saaras:v4`) and text to speech for spoken receipts (`apps/api/src/voice/tts.ts`, Sarvam Bulbul). A voice reply is read back for a tap and never locks on its own; a spoken receipt goes as a WhatsApp voice note only inside the window. Both are simulated by default.

## Otto AI

- One orchestrator agent on Lyzr holds a goal per open lot: delivered on time, settled by both sides, papers drafted, nobody owed.
- It runs every 15 minutes and on demand (`POST /v1/agent/run`). See `OTTO-AI.md`.
- Its tools are API endpoints described by the API's OpenAPI spec: read lots and history, draft a message, a re-plan, a settlement, a challan, a labour bill, match a payment, raise an alert.
- Every tool that would change something creates a **draft** in the approval queue. Nothing is sent or stored as final until a person approves.
- An alert or draft whose subject is decided elsewhere (he said OK at the bench, the guardian agreed, the dispute closed) is **resolved** in the same transaction, with the reason, and leaves Needs you (`packages/domain/src/needs-you.ts`, `apps/api/src/agent/needs-you.ts`).
- Dates come from `planner.ts`, money from `papers.ts`. The agent never computes either.

## Data

PostgreSQL. Main tables: `workshops`, `users`, `parties`, `orders`, `order_lines`, `lots`, `weighings`, `confirmations`, `disputes`, `events`, `agent_actions`, `documents`, `payments`, `consents`, `messages`, `ai_calls`, `settlements`, `money_entries`, `number_changes`, `away_periods`, `hallmark_trips`, `workshop_paper_settings`, `huids`, `privacy_acks`, `grievances`. A person's terms are columns on `parties`, and each lot keeps the terms it was issued with. A row in `confirmations` signs either a weighing or a money entry, never both. Schema lives in `apps/api/src/db/schema.ts` (Drizzle), migrations in `apps/api/drizzle/`.

## Hosting

| Part | Where |
|---|---|
| API | Railway (Docker, with Chromium for PDFs) |
| PostgreSQL and storage | Supabase |
| Web | Vercel |
| Android app | APK on GitHub Releases |

## Adding iOS later

The API is the only place rules live, and its OpenAPI spec generates the client for any app. The Android app keeps its screens in `docs/engineering/MOBILE-SPEC.md` (screen by screen: data, actions, states, copy keys) and its strings in shared translation files. An iOS app in Swift and SwiftUI follows the same spec, uses Apple Vision for the on-phone reading, and needs no backend changes.
