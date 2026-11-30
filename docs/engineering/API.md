# API contract (v1)

Base URL: `/v1` (local: `http://localhost:4000/v1`; Android emulator: `http://10.0.2.2:4000/v1`). JSON in and out, except photo uploads (multipart). The live OpenAPI spec is served at `/docs` (UI) and `/docs-json`.

Conventions:
- Weights are strings with three decimals (`"62.000"`) in requests and responses. Inside, integer milligrams.
- Money is integer paise (`"labourPaise": 1754200`) plus a formatted string where useful (`"labourText": "₹17,542.00"`).
- Purity is parts per thousand (`916`).
- Dates are `YYYY-MM-DD`; times are ISO 8601 with offset.
- Errors: `{ "error": { "code": "READINGS_DISAGREE", "message": "...", "details": {...} } }`.
- Anything simulated carries `"simulated": true`.

## Auth

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| POST | /auth/login | owner, staff | `{ phone, password }` | `{ accessToken, user: { id, name, role, workshopId, language } }` |
| GET | /auth/me | signed in | | user with `workshop: { id, name, isDemo }` |

Owner and staff send `Authorization: Bearer <token>`. Karigars never log in: they use signed links (`?t=<token>`) sent on WhatsApp. Lyzr tools use `x-api-key`.

## Workshop

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /workshop | signed in | | `{ id, name, gstin, pan, address, stateCode, invoicePrefix, isDemo, scale: { decimals: 2\|3, capacityMg } }` |
| PATCH | /workshop | owner | any of those fields | the workshop; the Checker uses `scale` for every new weighing |

## Parties (karigars, shops, specialists)

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | /parties | `?type=karigar\|shop\|specialist` | `Party[]` with `balance` |
| POST | /parties | `{ name, type, language, whatsapp, terms }` | Party |
| GET | /parties/:id | | Party with `balance`, `openLots`, `recent` |
| PATCH | /parties/:id | partial | Party. Only the fields sent change. Every change is a `party.updated` event (before and after); the person is told in their language, and a number change goes to the old and the new number (masked to the last four digits). |

`Party = { id, name, type, language: 'ml'|'bn'|'hi'|'ta'|'en', whatsapp, terms: { wastageBp, labourPaisePerGram, paymentDays, whoHallmarks: 'shop'|'maker', scaleGapMg, purityPpt }, balance: { heldFine: "0.485", issuedFine, returnedFine } }`

## Orders and lots

| Method | Path | Body / query | Returns |
|---|---|---|---|
| POST | /orders | `{ shopId, ref, occasionDate?, lines: [{ item, qty, unit, targetWeight? }] }` | Order |
| GET | /orders | `?status=open` | Order[] |
| POST | /orders/voice | multipart `audio` | `{ transcript, draft: { shopId, ref, occasionDate, lines, unclear }, simulated }` (nothing is created; the owner checks it, then POST /orders) |
| POST | /lots | `{ orderId?, karigarId, item, metal: 'gold'\|'silver', purityPpt, dueDate? }` | Lot (if no dueDate and the order has an occasionDate, the planner sets it) |
| GET | /lots | `?status=open\|closed&karigarId=` | Lot[] with `risk` |
| GET | /lots/:id | | Lot with `weighings`, `loss`, `plan`, `risk` |
| POST | /lots/:id/close | | Lot (loss becomes final) |
| GET | /lots/:id/events | | `{ events: [{ seq, prevHash, hash, payload: { type, lotId, data, at }, type, lotId, createdAt }], verify: { ok, length } \| { ok: false, brokenAtSeq, reason } }`. The lot's events are a slice of the workshop chain (seq has gaps); `verify` covers the whole chain. |
| GET | /lots/:id/evidence | | A downloadable file (`otto-evidence-<ref>.json`): `{ format, generatedAt, record: { lot, weighings (with photoSha256 and confirmations), events }, integrity: { algorithm: 'SHA-256', recordSha256, workshopChain: { length, headSeq, headHash, verify } }, producedFrom, certificate }`. `recordSha256` is SHA-256 of `record` as RFC 8785 canonical JSON, so anyone can recompute it. These are the facts a Bharatiya Sakshya Adhiniyam section 63(4) certificate asks for; the certificate itself is prepared by a lawyer. |
| GET | /events/verify | | the whole workshop chain |

`Lot = { id, ref, karigar: { id, name }, item, metal, purityPpt, occasionDate, dueDate, status: 'open'|'closed', agreedWastageBp: 50 (the allowance agreed when the lot was issued), issued: "62.000", returned: "61.470", loss: null | { issued, piece, scrap, loss: "0.530", lossBp: 85, verdict }, returnedSoFar: null | { piece, scrap }, risk: 'on_track'|'watch'|'late' }`

`loss` is set only once the lot is closed (scrap is weighed back last, and confirming it closes the lot; `POST /lots/:id/close` closes it by hand). Until then `returnedSoFar` shows what has come back.

## Weighings

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /weighings | multipart: `photo` (JPEG) + `data` JSON: `{ lotId, direction: 'issue'\|'return'\|'deliver'\|'metal_in', kind: 'piece'\|'scrap'\|'metal', phoneReading, photoHash, capturedAt, clientId }` | `Weighing` with `check` |
| GET | /weighings | `?limit=20&mine=true` | recent Weighing[] with `lot: { id, ref, item }` and `karigar: { id, name }`, newest first |
| GET | /weighings/:id | | Weighing |

- `clientId` is a UUID made on the phone; sending the same `clientId` twice returns the first result (safe retries from the offline queue).
- `phoneReading` is the raw text the phone read (ML Kit). The API adds `cloudReading`.

`Weighing = { id, lotId, direction, kind, weight: "62.000" | null, phoneReading, cloudReading, cloud?: { model, simulated, confidence }, photoUrl, status: 'blocked'|'pending'|'locked'|'disputed', check: { ok, findings: [{ code, severity, message }] }, confirmations: [{ side: 'giver'|'receiver', via: 'app'|'whatsapp'|'link'|'bench'|'voice'|'demo', decision, at }], replayed, createdAt }`

## Confirmations

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /confirm/:token | karigar (link) | | `{ party: { id, name, language }, weighing: { id, direction, kind, weight, status, photoUrl, createdAt }, lot: { id, ref, item, purity, dueDate }, accountUrl }` |
| POST | /confirm/:token | karigar (link) | `{ decision: 'ok'\|'problem', note? }` | `{ id, status }` |
| GET | /bench/:workshopId/waiting | bench tablet | | `[{ weighingId, party: { id, name, hasPin }, direction, kind, weight, lot: { ref, item } }]` |
| POST | /bench/confirm | worker at bench tablet | `{ weighingId, partyId, pin, decision? }` | `{ id, status }` |
| GET, POST | /webhooks/whatsapp | Meta | verification; button taps, typed and voice replies | 200 |

## Karigar's own account

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | /account | `?t=<token>` | `{ party, balance, lots: Lot[], entries: [{ id, lot: { id, ref, item, purity }, direction, kind, weight, status, photoUrl, confirmations, createdAt }], settlements: Settlement[] }` |

## Board

| Method | Path | Returns |
|---|---|---|
| GET | /board | `{ totals: { heldFine, openLots, atRisk, owedPaise, needsYou }, karigars: [{ party, heldFine, openLots, nextDue, risk, owedPaise, lossVerdict }], lots: Lot[], alerts: [{ kind, lotId, text }] }` |

## Otto AI (approval queue)

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /agent/actions | `?status=pending` | AgentAction[] |
| POST | /agent/actions/:id/approve | `{ editedText? }` | AgentAction (and the resulting send or document) |
| POST | /agent/actions/:id/reject | `{ reason? }` | AgentAction |
| POST | /agent/run | | starts a run now |

`AgentAction = { id, kind: 'reminder'|'replan'|'settlement'|'challan'|'labour_bill'|'sale_bill'|'payment_match'|'alert', lotId, partyId, title, body, reason, data, status: 'pending'|'approved'|'rejected'|'sent', source: 'lyzr'|'rule'|'simulated', model: string|null, confidence: 0-100|null, createdAt, decidedAt, decidedBy }`

## Tools for Lyzr (x-api-key)

`GET /tools/open-lots`, `GET /tools/lots/:id/history`, `POST /tools/drafts/message`, `POST /tools/drafts/replan`, `POST /tools/drafts/settlement`, `POST /tools/drafts/challan`, `POST /tools/drafts/labour-bill`, `POST /tools/payments/match`, `POST /tools/alerts`. Every `drafts/*` call creates a pending AgentAction; nothing is sent.

## Papers, payments, disputes, records

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /documents | owner | | `[{ id, lotId, kind, number, status, url }]` |
| GET | /documents/:id/pdf | owner | | PDF |
| POST | /payments/parse | owner | `{ smsText }` | `{ paymentId, amount, matched, draftId, simulated: true }` and a payment_match draft |
| GET | /disputes | owner | | `[{ id, stage, reason, outcome, weighing, lot, party }]` |
| POST | /disputes/:id/advance | owner | `{ stage: 'third_scale'\|'neutral_person', note }` | Dispute (one step at a time) |
| POST | /disputes/:id/close | owner | `{ outcome, agreedWeight? }` | Dispute; with `agreedWeight` the weighing locks at that weight and the original reading stays in the log |
| GET | /settlements | owner | | Settlement[] |
| POST | /account/settlements/:id | karigar (`?t=`) | `{ decision: 'approve'\|'question', note? }` | Settlement (only when sent to him) |
| GET | /account/record | karigar (`?t=`) | | his record summary |
| POST | /account/consents | karigar (`?t=`) | `{ viewer, until }` | `{ consentId, link }` (only he can share) |
| GET | /account/consents | karigar (`?t=`) | | `[{ id, viewer, until, grantedAt, revokedAt, status: active \| ended \| revoked, link }]`; `link` is the record link signed again for an active share (null otherwise), so he can resend it |
| POST | /account/consents/:id/revoke | karigar (`?t=`) | | `{ id, status: 'revoked', revokedAt }`; the record link returns 403 from then on |
| GET | /account/export | karigar (`?t=`) | | everything held about him: `{ party, lots, weighings, disputes, settlements, consents }` as JSON |
| GET | /records/:token | lender | | `{ party, goldHandled, lotsDelivered, onTimePercent, wastage, disputes, since, consent, lenderConnection: { simulated: true } }` |

## Demo

Only when `DEMO_ENABLED=true`. `POST /demo/reset` loads the sample workshop (placeholder names and numbers). `POST /demo/session` returns `{ accessToken, user }` for its owner. `GET /demo/links` returns signed web paths `{ account, confirm, record, bench }` for its karigar views. `POST /demo/simulate-reply` `{ weighingId, decision, note? }` stands in for a WhatsApp tap.
