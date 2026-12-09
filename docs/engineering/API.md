# API contract (v1)

Base URL: `/v1` (local: `http://localhost:4000/v1`; Android emulator: `http://10.0.2.2:4000/v1`). JSON in and out, except uploads (multipart, with the JSON in a `data` field). The live OpenAPI spec is served at `/docs` (UI) and `/docs-json`.

Conventions:
- Weights are strings with three decimals (`"62.000"`) in requests and responses. Inside, integer milligrams.
- Money is integer paise (`"labourPaise": 1754200`) plus a formatted string where useful (`"labourText": "₹17,542.00"`).
- Purity is parts per thousand (`916`).
- Touch is a string with two decimals at the edges (`"91.70"`) and integer basis points inside (`9170` is 91.70%). A lot given without a touch counts at its purity (916 is `"91.60"`).
- Stones are weighed in grams like any weight and also shown in carats (`"7.50"`; 1 ct is 200 mg).
- Fine metal is worked out per weighing at that weighing's own touch, rounded once to the nearest mg. Gold and silver never add into each other: `balance` is gold, and `silver` is its own account (null when there is none).
- Dates are `YYYY-MM-DD`; times are ISO 8601 with offset.
- Photos are JPEG, PNG or WebP up to 8 MB (`PHOTO_TOO_BIG`, `PHOTO_TYPE`).
- Errors: `{ "error": { "code": "READINGS_DISAGREE", "message": "...", "details": {...} } }`. Status 400 unless the table says otherwise.
- "owner" means a signed-in owner or staff member, unless a row says owner only.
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
| PATCH | /workshop | owner only | any of those fields | the workshop; the Checker uses `scale` for every new weighing |

The day's rate and the PIN code for papers are at `/workshop/papers` (see Papers and CA exports).

## Parties (karigars, shops, specialists)

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | /parties | `?type=karigar\|shop\|specialist` | `Party[]` |
| POST | /parties | `{ name, type, language, whatsapp, benchPin?, terms, voiceReceipts?, under18?, guardian?: { name, whatsapp, optIn?: { channel } }, optIn?: { channel }, noticeShown?: { channel } }`; `channel` is `in_person` or `paper` | Party. Someone under 18 needs a guardian with their own WhatsApp number, else 400 `GUARDIAN_NEEDED` with `details.problems`; the guardian is asked at once. `optIn` records that he agreed to WhatsApp messages after being shown the words; `noticeShown` that he was shown the privacy notice. |
| GET | /parties/:id | | Party with `openLots` and `numberChange` (the one waiting, or null) |
| PATCH | /parties/:id | partial, including `under18`, `guardian` (or null) and `voiceReceipts` | Party. Only the fields sent change. Every change is a `party.updated` event (before and after), and the person is told in their language. A new guardian or a new guardian number is asked again. `whatsapp` only proposes a new number: the response keeps the old one and adds `numberChange` (see Number changes). |

`Party = { id, name, type, language: 'ml'|'bn'|'hi'|'ta'|'en', whatsapp, hasBenchPin, voiceReceipts, terms: { wastageBp, labourPaisePerGram, silverLabourPaisePerGram: null | 1500, paymentDays, whoHallmarks: 'shop'|'maker', scaleGapMg, purityPpt, wastageIsWage, touchToleranceBp: 40, creditTouchBp: null | 9200, wastageByTypeBp: null | { plain?, stone_set?, kundan?, enamel? } }, balance: { heldFine: "0.485", issuedFine, returnedFine, lostFine }, silver: null | { heldFine, issuedFine, returnedFine, lostFine }, under18, guardian: null | { name, whatsapp, status: 'pending'|'confirmed'|'refused', decidedAt, optIn: 'in'|'out'|'none' }, whatsappOptIn: { status: 'in'|'out'|'none', at, channel, version }, notice: { version, at, current }, windowOpenUntil }`

- `touchToleranceBp`: how far a returned piece's touch may test below the touch given before it is flagged (40 is 0.40).
- `creditTouchBp`: touch-based settlement. Returned pieces are credited at this touch; null credits them at their tested touch.
- `wastageByTypeBp`: wastage for a kind of work when it differs from `wastageBp`.
- `silverLabourPaisePerGram`: labour per gram of silver. `labourPaisePerGram` is gold's. Null (the default) means none is agreed: silver lots then carry no labour, and settlements say so (`silverLabourMissing`); silver is never paid at the gold rate. A silver lot keeps the silver rate it was issued with. A change (`PATCH` with `terms.silverLabourPaisePerGram`) is told to him on WhatsApp in his language ("silver labour not set → ₹15.00/g").
- `whatsappOptIn.status` is `none` when the opt-in was given for a different number than the one on file.
- `windowOpenUntil`: when the 24-hour WhatsApp window his last message opened closes; null when it is shut. The window belongs to the number on file: a confirmed number change closes it.
- `balance.heldFine` is what he holds now: open lots only. `lostFine` is what closed lots lost in making, fixed at close and judged against terms; nobody holds it. `heldFine = issuedFine - returnedFine - lostFine`.
- A new `benchPin` (PATCH) is a `party.updated` event with `pinChanged`, and he is told on WhatsApp in his language.

## Number changes

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| POST | /parties/:id/number-change | owner | `{ whatsapp }` | `{ plan: 'same'\|'first'\|'confirm', change: NumberChange \| null }`. A first number is set at once. Otherwise OK and Problem go to the old number and a notice to the new one; a newer proposal replaces one that is waiting. |
| POST | /parties/:id/number-change/force | owner only | `{ reason }` (10 letters or more) | NumberChange with status `forced`, for a lost phone. The reason is logged and sent to both numbers. 400 `REASON_TOO_SHORT`, 404 `NOTHING_WAITING`, 403 `OWNER_ONLY`. |
| GET | /bench/:workshopId/numbers | bench tablet | | `[{ numberChangeId, party: { id, name, hasPin }, from: "****0001", to: "****0071", createdAt }]` |

`NumberChange = { id, partyId, from, to, status: 'pending'|'confirmed'|'refused'|'forced'|'cancelled', via: 'whatsapp'|'bench'|'forced'|'first'|'demo'|null, reason, createdAt, decidedAt }`

A change is confirmed only by a tap `ok:<changeId>` from the old number or his PIN at the bench (`POST /bench/confirm` with `numberChangeId`). A tap from the new number, a typed reply and a voice reply never count. Errors on deciding: 409 `NOT_PENDING`, 403 `WRONG_NUMBER`, 401 `BAD_PIN`.

## Away dates

A karigar's days away (a home trip). Only confirmed days count in the Planner. There is no reason field on purpose: the workshop sees "away" and the dates, never why. A body with a reason, or any field other than `from` and `to`, gets 400 `AWAY_REASON_NOT_KEPT` with `details.fields` and a plain message that the reason is never stored; nothing is saved.

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /parties/:id/away | owner | | `AwayPeriod[]`, not cancelled; trips that ended over 30 days ago drop off (they stay in the chain) |
| POST | /parties/:id/away | owner | `{ from, to }` | `{ away, affected: [], drafted: 0 }` with status `proposed`. It waits for his tap; he is told on WhatsApp with a link to his account page. |
| POST | /parties/:id/away/:awayId/cancel | owner | | `{ away }`. Only dates the owner entered: 403 `HIS_DATES` for his own. |
| GET | /account/away | karigar (`?t=`) | | `AwayPeriod[]` |
| POST | /account/away | karigar (`?t=`) | `{ from, to }` | `{ away, affected: [{ lotId, ref, item, dueDate, projected, lateByDays }], drafted }`, confirmed at once. `drafted` counts the re-plans Otto AI drafted for the owner. |
| POST | /account/away/:id/confirm | karigar (`?t=`) | | the same shape; 400 `NOT_PROPOSED` if the dates were taken off |
| POST | /account/away/:id/cancel | karigar (`?t=`) | | `{ away }` |
| PATCH | /account/settings | karigar (`?t=`) | `{ voiceReceipts }` | `{ voiceReceipts }`; a `party.updated` event |

`AwayPeriod = { id, partyId, from, to, days, status: 'proposed'|'confirmed'|'cancelled', setBy: 'karigar'|'owner', createdAt, confirmedAt }`

Errors: 400 `BAD_AWAY_DATES` with `details.problem` (`bad_date`, `ends_before_start`, `too_long` over 120 days, `in_the_past`), 409 `AWAY_OVERLAPS` with `details.awayId`, 400 `AWAY_REASON_NOT_KEPT` with `details.fields`, 400 `NOT_A_WORKER` for a shop. Away days are counted from the lot's issue day.

## Orders and lots

| Method | Path | Body / query | Returns |
|---|---|---|---|
| POST | /orders | `{ shopId, ref, occasionDate?, lines: [{ item, qty, unit, targetWeight? }] }` | Order |
| GET | /orders | `?status=open` | Order[] |
| POST | /orders/voice | multipart `audio` | `{ transcript, draft: { shopId, ref, occasionDate, lines, unclear }, simulated }` (nothing is created; the owner checks it, then POST /orders) |
| POST | /lots | `{ orderId?, karigarId, item, metal: 'gold'\|'silver', purityPpt, dueDate?, itemType?: 'plain'\|'stone_set'\|'kundan'\|'enamel', touch?: "91.70" }` | Lot. With no dueDate and an occasion date, the Planner sets it, using the usual hallmarking centre's measured days. 403 `GUARDIAN_PENDING` or `GUARDIAN_REFUSED` for someone under 18 whose guardian has not agreed. 400 `BAD_TOUCH`. |
| GET | /lots | `?status=open\|closed&karigarId=` | Lot[] with `risk` |
| GET | /lots/:id | | Lot with `weighings`, `loss`, `plan`, `risk` and `touchCheck` |
| POST | /lots/:id/close | | Lot (loss becomes final). 409 `WEIGHINGS_WAITING` with `details.weighingIds` while a weighing on it waits for an OK or an open dispute. |
| GET | /lots/:id/events | | `{ events: [{ seq, prevHash, hash, payload: { type, lotId, data, at }, type, lotId, createdAt }], verify: { ok, length } \| { ok: false, brokenAtSeq, reason } }`. The lot's events are a slice of the workshop chain (seq has gaps); `verify` covers the whole chain. The web and Android show both counts: "The workshop's record checks out: `verify.length` entries, `events.length` of them for this lot". |
| GET | /lots/:id/evidence | | A downloadable file (`otto-evidence-<ref>.json`): `{ format, generatedAt, record: { lot, weighings (with photoSha256, touch, slipSha256, stones and confirmations), events }, integrity: { algorithm: 'SHA-256', recordSha256, workshopChain: { length, headSeq, headHash, verify } }, producedFrom, certificate }`. `recordSha256` is SHA-256 of `record` as RFC 8785 canonical JSON, so anyone can recompute it. The PDF is in Evidence. |
| GET | /events/verify | | the whole workshop chain |

`Lot = { id, ref, karigar: { id, name }, item, metal, purityPpt, itemType, touch: "91.70", creditTouch: null | "92.00", occasionDate, dueDate, status: 'open'|'closed', agreedWastageBp: 50, issued: "62.000", returned: "61.470", loss: null | { issued, piece, scrap, loss: "0.530", lossBp: 85, gross, stones, issuedFine, returnedFine, lossFine, verdict }, returnedSoFar: null | { piece, scrap }, stones: null | { gross, stones, net }, fine: { issued, returned, out }, risk: 'on_track'|'watch'|'late', away: null | { from, to, projected, lateByDays } }`

- `agreedWastageBp` is the allowance agreed when the lot was issued; with per-type wastage it is the one for this kind of work. The lot also keeps `creditTouchBp`.
- `loss` is set only once the lot is closed (scrap is weighed back last: confirming it closes the lot when nothing else on it waits, else the lot closes when the last one locks; `POST /lots/:id/close` closes it by hand). Until then `returnedSoFar` shows what has come back. `piece` is net gold: stones are taken off.
- `issued` is net pieces plus scrap plus loss. `stones` is null for plain work with no stones back.
- `away` is set while the karigar's confirmed away days push this lot past its due date; the lot is then `late`.
- `plan` (GET /lots/:id, lots with an occasion date) is the plan back from the occasion, plus `hallmark: { centre, days, source: 'measured'|'default', trips, medianMinutes }`; its dates use those days.
- `touchCheck` is `null | { issued: "91.70", returned: "91.20" | null, tolerance: "0.40", verdict: 'same'|'within_tolerance'|'below_tolerance'|'higher'|null }`: the touch given out against the lowest touch tested on a returned piece. Only weighings that passed the Checker count, and a disputed weighing replaced by its dispute's correction does not.

## Weighings

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /weighings | multipart: `photo` (the scale), optional `slip` (the touch testing slip) and `data` JSON: `{ lotId, direction: 'issue'\|'return'\|'deliver'\|'metal_in', kind: 'piece'\|'scrap'\|'metal', phoneReading, photoHash, capturedAt, clientId, touch?: "91.70", stoneCount?, stoneWeight?: "1.500" or stoneCarats?: "7.50" }` | `Weighing` with `check` |
| GET | /weighings | `?limit=20&mine=true` | recent Weighing[] with `lot: { id, ref, item }` and `karigar: { id, name }`, newest first |
| GET | /weighings/:id | | Weighing |

- `clientId` is a UUID made on the phone; sending the same `clientId` twice returns the first result (safe retries from the offline queue).
- `phoneReading` is the raw text the phone read (ML Kit). The API adds `cloudReading`.
- `touch` is what this weighing tested at; without it the weighing counts at the lot's touch. A `slip` photo needs `touch` (400 `TOUCH_MISSING`). 400 `BAD_TOUCH` for 0 or above 100.
- Stones go with gold given out (handed over and weighed apart) or with a returned piece (the scale shows gross; net is gross less stones). Send the stone weight in grams or in carats, not both. 400 `BAD_STONES` for stones on scrap, or both units.
- Checker codes from touch and stones: `TOUCH_BELOW_ISSUE` (warn; the return tested below the touch given by more than the tolerance, and a pending alert goes to Needs you with `data.key` `touch:<weighingId>`), `STONES_EXCEED_GROSS` (block), `STONES_EXCEED_ISSUED` (warn).

`Weighing = { id, lotId, direction, kind, weight: "62.000" | null, phoneReading, cloudReading, cloud?: { model, simulated, confidence }, photoUrl, status: 'blocked'|'pending'|'locked'|'disputed', check: { ok, findings: [{ code, severity, message }] }, confirmations: [{ side: 'giver'|'receiver', via: 'app'|'whatsapp'|'link'|'bench'|'voice'|'demo', decision, at }], touch: { value: "91.70", bp: 9170, measured, slipUrl }, stones: null | { count, weight, carats, mg }, gross, net, fine, replayed, createdAt }`

`touch.measured` is false when the weighing had no test and counts at the lot's touch. `gross` is the scale's weight; `net` is the gold in it; `fine` is net at that touch.

## Confirmations

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /confirm/:token | karigar (link) | | A weighing: `{ subject: 'weighing', party: { id, name, language }, weighing: { id, direction, kind, weight, status, photoUrl, createdAt, touch, stones, gross, net, fine }, lot: { id, ref, item, purity, dueDate, metal, itemType }, accountUrl, gate, noticeVersion, dispute, correctionOf }` (`dispute` and `correctionOf` as in Disputes and assay). Money: `{ subject: 'money', party, money: { id, kind, amountPaise, amountText, date, note, status, createdAt }, workshop: { name }, accountUrl, gate, noticeVersion }`. |
| POST | /confirm/:token | karigar (link) | `{ decision: 'ok'\|'problem', note? }` | `{ id, status }`, for a weighing or money (a payment too) |
| POST | /confirm/:token/notice | karigar (link) | `{ version, sha256, lang }` | `{ version, at }`: he read the privacy notice on the confirm page |
| GET | /bench/:workshopId/waiting | bench tablet | | `[{ weighingId, party: { id, name, hasPin }, direction, kind, weight, lot: { ref, item }, noticeNeeded, guardianPending }]` |
| GET | /bench/:workshopId/money | bench tablet | | `[{ moneyId, party: { id, name, hasPin }, kind, amountPaise, amountText, date, mode }]`; payments against a settlement too (`kind: 'payment'`, `mode`) |
| POST | /bench/confirm | worker at bench tablet | `{ partyId, pin, decision?` and exactly one of `weighingId, moneyId, numberChangeId }` | `{ id, status }`. 401 `BAD_PIN`, 400 `WRONG_PERSON`. |
| POST | /bench/notice | worker at bench tablet | `{ partyId, pin, version, sha256, lang }` | `{ version, at }`: he read the notice at the tablet after his PIN |
| GET, POST | /webhooks/whatsapp | Meta | verification; button taps, typed and voice replies | 200 |

- A money link for a payment adds `mode`, `reference`, `tdsPaise`, `tdsText` and `settlementId` to `money`, so the page reads it as a payment against his settlement.
- `gate = { notice: 'ok'|'needed', guardian: 'not_needed'|'pending'|'confirmed'|'refused', ok }`. Until `ok`, a confirmation is refused with 403 `NOTICE_NEEDED`, `GUARDIAN_PENDING` or `GUARDIAN_REFUSED`, by link, at the bench and on WhatsApp (where the reason is sent back instead).
- Quick-reply payloads: `ok:<id>` and `problem:<id>`, where the id says what is signed (`wgh_` a weighing, `mny_` a money entry, `num_` a number change); `notice:read:<partyId>`, `optin:yes:<partyId>`, `optin:no:<partyId>`, `guardian:ok:<partyId>`, `guardian:no:<partyId>`.
- A typed OK or Problem counts only when exactly one thing (a weighing or money) waits for that person. "complaint" in any of the five languages becomes a complaint; STOP opts out of WhatsApp messages. Voice notes are stored with their SHA-256 on the message row and in the `voice.received` event, then read back for a tap.

## Money given (advances and part payments)

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| POST | /money | owner | `{ partyId, kind: 'advance'\|'part_payment', amountPaise, date?, note?, clientId? }` | MoneyEntry (pending) plus `replayed`; the same `clientId` returns the first entry. He gets OK and Problem (`ok:<moneyId>`, `problem:<moneyId>`) and a signed `/c` link. |
| GET | /money | owner | `?partyId=&status=pending\|locked\|disputed&kind=advance\|part_payment\|payment` | MoneyEntry[], newest first |
| GET | /money/:id | owner | | MoneyEntry |

`MoneyEntry = { id, partyId, party: { id, name }, kind: 'advance'|'part_payment'|'payment', amountPaise, amountText: "₹2,000.00", date, note, status: 'pending'|'locked'|'disputed', disputeNote, confirmations: [{ side, via, decision, at }], createdAt, lockedAt, settlementId, mode, reference, tdsPaise, tdsText }`. The last five are set on a payment against a settlement (see Settlements) and null otherwise.

- OK locks it and sends a receipt. Problem disputes it and drafts an alert for the owner. A disputed entry is never taken off; the owner records a corrected one.
- 400 `MONEY_INVALID` with `details.findings` (`AMOUNT_NOT_WHOLE_PAISE`, `AMOUNT_NOT_POSITIVE`, `AMOUNT_TOO_LARGE` over ₹10,00,000, `UNKNOWN_KIND`, `BAD_DATE`, `DATE_IN_FUTURE`). 400 `NOT_A_WORKER` for a shop.

## Settlements

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| GET | /settlements | owner | `?partyId=` | Settlement[], newest first |
| GET | /settlements/:id | owner | | Settlement |
| POST | /settlements/:id/payments | owner | `{ amountPaise, mode: 'cash'\|'bank_transfer'\|'upi', date?, reference?, tdsPaise?, note?, clientId? }` | MoneyEntry (`kind: 'payment'`, pending) plus `replayed`. Only against an approved settlement: 409 `SETTLEMENT_NOT_APPROVED`. 400 `PAYMENT_MORE_THAN_LEFT` when the amount with its TDS is more than is left counting payments that wait for his OK, 409 `NOTHING_LEFT`, 400 `PAYMENT_INVALID` with `details.findings` (as money, plus `UNKNOWN_MODE`, `TDS_NOT_WHOLE_PAISE`, `TDS_NEGATIVE`, `REFERENCE_TOO_LONG`); `details` also carries `leftPaise`, `waitingPaise` and `openPaise`. |
| GET | /settlements/preview | owner | `?partyId=` | the settlement as it would be drafted now, with `id: null`, `status: 'preview'` and `party: { id, name }`. Saves nothing. |
| POST | /account/settlements/:id | karigar (`?t=`) | `{ decision: 'approve'\|'question', note? }` | Settlement (only when sent to him; 400 `NOT_SENT`); refused like a confirmation until his gate is ok |

`Settlement = { id, partyId, status: 'draft'|'sent'|'approved'|'questioned', labour: "₹17,542.00", saved, over, byMetal: { gold?: { saved, over, fineShort }, silver?: { saved, over, fineShort } }, wastageIsWage, lines: [{ ref, item, metal, issued, piece, scrap, loss, allowed, saved, labour, rate: "₹350.00/g" | null, labourMissing, issuedFine, returnedFine, fineShort }], silverLabourMissing, money: { lines: MoneyLine[], deductedPaise, deducted, waiting: MoneyLine[], disputed: MoneyLine[] }, labourPaise, netPaise, net, payment: null | SettlementPayment, karigarNote, createdAt, sentAt, decidedAt }`

`SettlementPayment = { paidPaise, paid, tdsPaise, waitingPaise, waiting, leftPaise, left, openPaise, payments: MoneyEntry[] }`, set once he approved the settlement.

`MoneyLine = { id, kind, date, amountPaise, amountText: "-₹5,000.00", label }`

- `saved` and `over` are gold only; silver is in `byMetal`. Labour and wastage are on net gold. Each lot is settled on the terms it was issued with.
- Only locked money entries not yet in a standing settlement are taken off. `waiting` and `disputed` are listed so both sides see them, never taken off. A questioned settlement frees its entries. Payments against a settlement are never taken off another one.
- A silver lot is paid at the silver rate it was issued with, else the person's silver rate. With neither, its line has `rate: null`, `labourMissing: true` and no labour, and `silverLabourMissing` is true; Otto AI's settlement draft says so. Rejecting a settlement draft drops the draft settlement, so its lots are drafted again at the next run on the terms of the day.
- Payments: once he approves a settlement, the owner records what he paid against it: cash, a bank transfer or UPI, in parts or whole, with a bank or UPI reference. `tdsPaise` is TDS the owner took off that payment and pays for him, kept as written (Otto never works it out); it counts as paid. Each payment is a money entry he confirms like any other (WhatsApp OK and Problem as `ok:<moneyId>`, the `/c` link, the bench PIN; a voice reply is read back and only a tap locks). Only a confirmed payment counts as paid; one he said Problem to never does, and the owner gets an alert. After his OK he gets a receipt with paid so far and what is left. Events: `money.recorded`, `money.locked`, `money.disputed` with `kind: 'payment'` and `settlementId`.

## Karigar's own account

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | /account | `?t=<token>` | `{ party, balance, silver, lots: Lot[], entries: [{ id, lot: { id, ref, item, purity, metal, itemType }, direction, kind, weight, status, photoUrl, confirmations, createdAt, touch, stones, gross, net, fine, confirmUrl, dispute, correctionOf }], settlements: Settlement[], money: (MoneyEntry & { confirmUrl })[] }`. `confirmUrl` is a signed confirm link (7 days) on an entry or money (a payment too) still `pending`, null otherwise, so his account can open each thing that waits for his OK. An approved settlement carries `payment` (paid and left). |

His away days, voice receipts, privacy choices and complaints are in Away dates and Trust and privacy.

## Trust and privacy

What a person was shown and what they agreed to. Every acknowledgement stores the exact words, their version and SHA-256, and appends an event. Texts in Malayalam, Hindi, Bengali and Tamil are drafts until a native speaker checks them, and the legal texts are drafts for a lawyer.

`ShownText = { version, lang, text, sha256 }`. An acknowledgement sends back the `version` and `sha256` it was shown; if the words have changed since, 409 `TEXT_CHANGED` with the current `version` and `sha256` in `details`.

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| GET | /notice | anyone | `?lang=` | the privacy notice: ShownText plus `lines` and `draft: true` |
| GET | /account/privacy | karigar (`?t=`) | `?lang=` | `{ notice: { current, read, at, needed }, whatsapp: { status, at, channel, words: ShownText }, under18, guardian: null \| { name, status }, share: ShownText, grievanceDays: 90 }` |
| POST | /account/notice | karigar (`?t=`) | `{ version, sha256, lang }` | `{ version, at }` |
| POST | /account/whatsapp | karigar (`?t=`) | `{ decision: 'agree'\|'withdraw', version, sha256, lang }` | his WhatsApp choice, as in `/account/privacy` |
| GET | /account/grievances | karigar (`?t=`) | | Grievance[] |
| POST | /account/grievances | karigar (`?t=`) | `{ text, lotId? }` | Grievance; Otto AI drafts an alert for the owner |
| POST | /account/consents | karigar (`?t=`) | `{ viewer, until, lang?, textVersion?, textSha256? }` | `{ consentId, link }`; the share words he was shown are stored with the consent |
| GET | /guardian/:token | guardian (link) | `?lang=` | `{ minor: { id, name, language }, workshop: { name }, guardian: { name, status }, words: ShownText, notice }` |
| POST | /guardian/:token | guardian (link) | `{ decision: 'agree'\|'refuse', version, sha256, lang }` | `{ status }` |
| GET | /whatsapp/opt-in-words | owner | `?lang=` | ShownText: the words to show before recording an opt-in in person |
| POST | /parties/:id/opt-in | owner | `{ subject?: 'self'\|'guardian', channel: 'in_person'\|'paper', decision?: 'agree'\|'withdraw' }` | Party. 400 `NO_NUMBER`, 400 `NOT_UNDER_18` for a guardian of an adult. |
| POST | /parties/:id/notice | owner | `{ channel: 'in_person'\|'paper' }` | Party: he was shown the full notice in his language |
| POST | /parties/:id/guardian/request | owner | | `{ route, link }`: asks the guardian again; `route` is how it went (see the send policy in `WHATSAPP.md`) |
| GET | /grievances | owner | `?status=open\|answered` | Grievance[] with `party`, open ones first by due date |
| POST | /grievances/:id/answer | owner | `{ answer }` | Grievance; the answer is sent to him. 400 `ALREADY_ANSWERED`. |

`Grievance = { id, partyId, lotId, text, via: 'link'|'whatsapp'|'voice'|'in_person', status: 'open'|'answered', state, raisedAt, dueDate, daysLeft, overdue, answer, answeredAt, answeredLate, audioUrl }`. A complaint must be answered within 90 days.

- Gold is not issued to someone under 18 (`POST /lots`) and nothing is confirmed for them until the guardian agrees. Nobody confirms anything until they have read the current notice.
- Every business message goes through one send policy (`OutboxService`): free-form inside the 24-hour window; outside it, a utility template only to a number that opted in; otherwise it is withheld and, if it needs an answer, the owner gets an alert with the signed link. Details: `WHATSAPP.md`.

## Board

| Method | Path | Returns |
|---|---|---|
| GET | /board | `{ totals: { heldFine, heldFineSilver, openLots, atRisk, owedPaise, needsYou }, karigars: [{ party, heldFine, heldFineSilver, openLots, nextDue, risk, owedPaise, lossVerdict }], lots: Lot[], alerts: [{ kind: 'dispute'\|'late'\|'away', lotId, text, disputeId?, partyId? }] }` |

`heldFine` and `lossVerdict` are gold only; `heldFine` is open lots only, so it matches "entrusted for job work" in `/papers/holdings`. `owedPaise` is labour on confirmed returns not in a settlement yet, less the money he signed for, plus settlements drafted or sent and not yet decided by him (that part never below zero), plus what is left to pay on settlements he approved: a payment counts once he confirms it. `needsYou` counts open items only: resolved ones are not counted. `heldFineSilver` is null when there are no silver lots. An `away` alert says how many days a lot will run past its due date and the dates the karigar is away.

## Disputes and assay

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /disputes | owner | `?status=open\|closed&lotId=&partyId=` | `[{ id, kind: 'weight'\|'touch', stage, reason, outcome, openedBy: 'karigar'\|'workshop', assay: null \| { centre, touch, note, at }, weighing: { id, weight, touch, status, direction }, correction: null \| { id, weight, touch, status }, lot, party, createdAt, closedAt }]`, newest first. `open` is every stage but `closed`. 400 `VALIDATION` for another status. |
| GET | /disputes/:id | owner | | `DisputeDetail`, everything the dispute screen shows (below). 404 for another workshop's dispute. |
| POST | /disputes | owner | `{ weighingId, reason, kind? }` | Dispute. The owner raises a problem on a weighing still waiting (a touch flag, say). Without `kind`: touch when the Checker flagged the touch, else weight. 400 `NOT_PENDING` for a weighing that is not pending. |
| POST | /disputes/:id/advance | owner | `{ stage: 'third_scale'\|'assay'\|'neutral_person', note, assayCentre? }` | Dispute. Forward only (400 `BAD_STAGE`, `CLOSED`). `assay` needs the centre both sides named (400 `ASSAY_CENTRE`). |
| POST | /disputes/:id/assay | owner | `{ touch, note? }` | Dispute with the melt and fire assay result. Only at stage `assay` (400 `NOT_AT_ASSAY`). Closing is still a person's decision. |
| POST | /disputes/:id/close | owner | `{ outcome, agreedWeight?, agreedTouch? }` | Dispute with `correction`. The disputed weighing is never changed or locked: it keeps what was read and stays disputed. With an agreed weight or touch, what both agreed is a new weighing (`correction`, status `pending`, finding `AGREED_AFTER_DISPUTE`, event `weighing.captured` with `correctionOf` and `disputeId`) that goes to the karigar like any other and locks only on his OK. 400 `AGREED_WEIGHT_NEEDED`, `STONES_EXCEED_GROSS`. |

Stages in order: `scale_gap`, `third_scale`, `assay`, `neutral_person`, then `closed`.

`DisputeDetail = { id, kind, stage, reason, outcome, openedBy, createdAt, closedAt, ladder: Stage[], usualGap, assay, weighing: { id, direction, kind, weight, touch, status, photoUrl, slipUrl, phoneReading, cloudReading, stones, findings, capturedAt, createdAt, said: Said[] }, correction: null | { id, weight, touch, status, createdAt, lockedAt, said: Said[] }, lot: { id, ref, item, metal, purity, touch }, party: { id, name, language }, steps: Step[], actions }`

- `ladder` is the steps this kind of dispute climbs (`@otto/domain` `disputeLadder`): a weight goes `scale_gap`, `third_scale`, `neutral_person`; a touch goes `scale_gap`, `assay`, `neutral_person`. A step it was taken to outside its kind shows too, in order.
- `usualGap` is the gap both sides accept: grams for a weight (his `scaleGapMg`), touch for a touch (his `touchToleranceBp`).
- `Said = { side: 'giver'|'receiver', name, decision: 'ok'|'problem', via, note, at }`: what each side said on the weighing, oldest first. When the workshop raised the problem, its Problem is a `giver` line with the reason.
- `Step = { kind: 'opened'|'moved'|'assayed'|'closed', stage, note, at, by, centre?, touch?, weight? }`, read from the workshop's chain (`weighing.disputed`, `dispute.advanced`, `dispute.assayed`, `dispute.closed`). `by` is the person's name.
- `actions = { next, advance: Stage[], recordAssay, close, primary: 'advance'|'assay'|'close'|null }` (`@otto/domain` `disputeActions`): the usual next step, every step it may move to, whether the assay touch can be written, whether it can close, and the one action a screen leads with. All empty once closed. The apps only show these; they never work out the ladder.
- On the board, each open dispute is an alert `{ kind: 'dispute', disputeId, lotId, partyId, text }` ("Manoj and the workshop differ on 12.000 g: L-0024 22K bangles"), before the late and away alerts. It goes when the dispute closes.
- On his side, `GET /account` entries and `GET /confirm/:token` carry `dispute: null | { id, kind, stage, assayCentre, closedAt, correction: null | { id, weight, touch, status, confirmUrl } }` on a disputed weighing (`confirmUrl` is set while the agreed weighing waits for his OK), and `correctionOf: null | { disputeId, weighingId, weight, touch }` on an agreed weighing, so his pages say what it stands in for.

## Hallmarking

One record per trip: what went to which centre, when it left and came back, the grams sent and back, and a photo of the centre's receipt.

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| GET | /hallmarking/trips | owner | `?lotId=&centre=` | HallmarkTrip[], newest first |
| POST | /hallmarking/trips | owner | multipart: optional `photo` (the receipt) and `data` JSON `{ centre, lotId?, pieces?, weight?, metal?, purityPpt?, challanNumber?, sentAt?, receivedAt?, weightBack? }`; plain JSON works too | HallmarkTrip plus `eway` (the e-way check, null without a weight) |
| POST | /hallmarking/trips/:id/received | owner | multipart: optional `photo` and `data` JSON `{ receivedAt?, weight? }` | HallmarkTrip |
| GET | /hallmarking/centres | owner | | `{ centres: [{ centre, trips, medianMinutes, days, measured, atCentre, lastSentAt, usedByPlanner }], planner, fallbackDays: 3, minTrips: 3, lastTrips: 10 }` |

`HallmarkTrip = { id, centre, lot: null | { id, ref, item }, pieces, sentAt, receivedAt, turnaroundMinutes, receiptPhotoUrl, receiptPhotoSha256, status: 'sent'|'back', metal, purityPpt, purity, sent, back, kept, challanNumber }`; `sent`, `back` and `kept` are weights or null.

- A trip needs a lot or a number of pieces. With a weight it counts as gold entrusted for hallmarking until it is weighed back. Loose pieces need `purityPpt` (400 `BAD_DATA`). An earlier trip entered with `receivedAt` and a weight needs `weightBack` (400 `WEIGHT_BACK_NEEDED`).
- Marking it back: a trip sent with a weight needs the weight back (400 `WEIGHT_BACK_NEEDED`); 400 `BACK_EXCEEDS_SENT`, 400 `ALREADY_BACK`; a weight on a trip sent without one is 400 `BAD_DATA`.
- 400 `IN_THE_FUTURE` (a few minutes of phone clock drift is allowed), 400 `BACK_BEFORE_SENT`.
- Turnaround per centre is the median of its last 10 completed trips in minutes, rounded up to days. The Planner uses the usual centre's days once it has 3 trips, else a fixed 3 days. Centre names match ignoring case and spaces.

## HUIDs

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| GET | /lots/:id/huids | owner | | Huid[] |
| GET | /huids | owner | `?status=&lotId=` | Huid[] |
| POST | /lots/:id/huids | owner | multipart: `photo` (the centre's receipt) and `data` JSON `{ centre?, tripId?, items: [{ huid, article?, weight?, purityPpt? }] }`, 1 to 60 items | Huid[]; a `huid.added` event |
| POST | /huids/:id/status | owner | `{ status: 'in_stock'\|'sold'\|'melted'\|'returned', soldTo?: 'jeweller'\|'consumer', note? }` | Huid; a `huid.status_changed` event |

`Huid = { id, huid, lotId, lotRef, tripId, metal, purityPpt, purity, article, weight, centre, receiptUrl, receiptSha256, status, soldTo, documentId, next, statusAt, createdAt }`

- A HUID is 6 characters, A to Z and 0 to 9; spaces and dashes are dropped and it is upper-cased. One bad code stops the whole receipt: 400 `BAD_HUID` with `details.items: [{ index, huid, reason: 'empty'|'length'|'characters'|'duplicate' }]`. 400 `PHOTO_MISSING`, 409 `HUID_TAKEN`.
- Moves: in stock to sold or melted; sold to returned; returned to sold or melted; melted is final. Anything else is 409 `BAD_STATUS_CHANGE` with `details: { from, to, allowed }`. `next` lists the allowed moves.

## Papers and CA exports

Everything here is drafted by code for a CA to check (`needsCaCheck: true`); nothing is filed with a portal. Rates are the owner's own; Otto uses no outside price feed.

| Method | Path | Who | Body / query | Returns |
|---|---|---|---|---|
| GET | /workshop/papers | owner | | `{ pinCode, stateCode, rates: { gold, silver, date, isToday }, eway: { applies, thresholdPaise, thresholdText } }`; `gold` and `silver` are `{ paisePerGram, purityPpt, label, text } \| null`. `label` is the purity the rate was saved for ("24K 999", "22K 916", "Silver 925"); the apps label the rate from it, never a fixed 22K. |
| PATCH | /workshop/papers | owner only | `{ pinCode?, gold?: { paisePerGram \| null, purityPpt? }, silver?, date? }` | the same. Only the fields sent change; a rate change without a date is for today. A `workshop.paper_settings_updated` event (before and after). |
| POST | /papers/eway/check | owner | `{ purpose: 'issue'\|'hallmarking'\|'delivery', lotIds?, items?: [{ lotId?, metal?, purityPpt?, weight }], documentNumber?, documentDate?, deliveryPin?, recipientGstin? }` | 200 `{ purpose, level: 'below'\|'near'\|'required'\|'no_rate'\|'not_kerala', warn, message, weight, goodsPaise, labourPaise, taxPaise, totalPaise, totalText, thresholdPaise, missingRates, isSale, recipient, rates, items, partA: { fields, reason, partBRequired: false, notes }, needsCaCheck: true }`. 400 `NOTHING_TO_CHECK`. |
| POST | /papers/eway/sheet | owner | the same body | the Part A data as an A4 PDF |
| POST | /papers/sale-bills | owner only | `{ huidIds (1 to 12), shopId?, hallmarkingPaise?, soldTo?, silverLabourPaisePerGram? }` | `{ id, kind: 'sale_bill', number, total, totalText, url, huids }`; `document.created`, then `huid.status_changed` for each piece. 409 `HUID_NOT_IN_STOCK`, 400 `NO_WEIGHT`, 400 `NO_BUYER`, 400 `NO_RATE`. |
| GET | /papers/holdings | owner | `?on=&openingGold=&openingSilver=&format=json\|csv\|pdf` | per metal: opening, received, delivered, lost, held, entrusted for job work, entrusted for hallmarking, in hand, with each job worker and centre (Kerala Trade Circular 1/2025) |
| GET | /papers/itc04 | owner | `?from=&to=&table=4\|5A&format=csv\|json` | ITC-04 rows; the CSV follows the offline tool's column order for pasting from row 7 |
| GET | /papers/tally | owner | `?from=&to=` | labour and sale bills as Tally Prime import XML; header `X-Otto-Vouchers` |

- E-way: Kerala only (state 32, or no state set). The limit is ₹10 lakh including 3% GST; `near` from 90%, `warn` only at `required`. Tax is counted in for job work and hallmarking trips to be safe; stones are not valued. A delivery to a shop that has the maker hallmark is a sale, so labour travels on the same bill.
- Sale bill: HSN 7113 at 3%, each HUID, purity in carat and fineness, hallmarking charges, and the BIS purity line (wording from the BIS jeweller FAQ, question 19; clause 7.3 prescribes no fixed sentence). Silver pieces take `silverLabourPaisePerGram`, else the shop's silver rate, else no making charge; never the gold rate. The e-way value of a sale counts silver labour the same way.
- Samples of every paper: `papers/compliance/`.

## Evidence

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | /lots/:id/evidence/pdf | owner | the lot's evidence as a PDF |
| GET | /parties/:id/evidence | owner | a karigar's whole account with this workshop as an evidence file (JSON, `otto-evidence-account-<id>.json`) |
| GET | /parties/:id/evidence/pdf | owner | the same as a PDF |

Each PDF carries the header `X-Otto-Record-Sha256`. The JSON and the PDF are built from the same record (`apps/api/src/lots/evidence-record.ts`), so their hashes match. The PDF holds the record's SHA-256, the head of the workshop chain, and Part A of the Bharatiya Sakshya Adhiniyam section 63(4) certificate pre-filled with Part B blank. It is marked as a draft for a lawyer.

## Messages meter

| Method | Path | Who | Query | Returns |
|---|---|---|---|---|
| GET | /lots/:id/messages | owner | | `{ meter, voiceNotes }` for one lot |
| GET | /messages/meter | owner | `?month=YYYY-MM` (default this month) | the meter for the workshop's month |

`meter = { utility: { count, costPaise }, service: { count, freeCount, chargedCount, costPaise }, totalPaise, totalWithGstPaise, totalText, totalWithGstText, withheld, simulated, rates: { utilityPaisePer1000, servicePaisePer1000, serviceFreePerMonth, gstBp, source } }`, plus `lotId` or `month`. `withheld` counts messages the send policy did not send.

`voiceNotes = [{ id, at, party, weighingId, audioUrl, sha256, mime, bytes, transcript, intent, readBack: null | { body, at, status }, simulated }]`

The meter assumes one business number per workshop (the free service allowance is per number) and counts months in UTC. Prices: `WHATSAPP.md`.

## Otto AI (approval queue)

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /agent/actions | `?status=pending\|approved\|rejected\|sent\|resolved` | AgentAction[], newest first. Without a status, everything but resolved items. |
| POST | /agent/actions/:id/approve | `{ editedText? }` | AgentAction (and the resulting send or document) |
| POST | /agent/actions/:id/reject | `{ reason? }` | AgentAction |
| POST | /agent/run | | starts a run now |

`AgentAction = { id, kind: 'reminder'|'replan'|'settlement'|'challan'|'labour_bill'|'sale_bill'|'payment_match'|'alert', lotId, partyId, title, body, reason, data, status: 'pending'|'approved'|'rejected'|'sent'|'resolved', source: 'lyzr'|'rule'|'simulated', model: string|null, confidence: 0-100|null, createdAt, decidedAt, decidedBy, resolvedWhy }`

**Resolved.** An item is resolved, not left for the owner to reject, when what it was about is decided somewhere else. In the same transaction as the decision it gets `status: 'resolved'`, `decidedBy: 'otto'` and `resolvedWhy`, and an `agent.resolved` event (`{ actionId, kind, title, why, subject }`). The rules are `resolution` in `packages/domain/src/needs-you.ts`:

| Item | Resolved when | `resolvedWhy` |
|---|---|---|
| A message the send policy did not send, given to the owner with the link (`data.purpose` confirm_weighing or reminder), and the reminder ladder's 24-hour alert | he says OK to the weight, or a problem is raised on it (any channel) | "Confirmed by both sides. The weight is locked." / "A problem was raised. A dispute is open." |
| The same for money or a payment (`confirm_money`) | he says OK or Problem to it | "He confirmed he got the money. It is locked." / "He said Problem to this money." |
| The same for away dates (`away_proposed`) | he confirms them, or they are taken off | "He confirmed the away dates." / "The away dates were taken off." |
| The same for a number change (`number_change_ask`) | he confirms or refuses it, the owner forces it, or a newer number replaces it | as the outcome |
| The same for a settlement (`settlement_ready`) | he approves or questions it | "He approved the settlement." / "He questioned the settlement." |
| A guardian's consent request (`guardian_consent`, to the guardian) | the guardian agrees or refuses | "The guardian agreed." / "The guardian said no." |
| A touch alert (`touch:<weighingId>`) | the return locks, or the dispute about it closes | "The dispute is closed." |
| A complaint's alert | the complaint is answered | "The complaint was answered." |
| A re-plan or reminder draft for a lot | the lot closes | "The lot is closed." |

An alert about money he disputed stays: the owner still has to record the right amount. New withheld alerts carry `data.subject` (the money, away, number change or settlement id); older ones are read from their key.

Re-plans drafted because of away days carry `data.away`, `projected` and `shortByDays`.

## Tools for Lyzr (x-api-key)

`GET /tools/open-lots`, `GET /tools/lots/:id/history`, `POST /tools/drafts/message`, `POST /tools/drafts/replan`, `POST /tools/drafts/labour-bill` (the challan and labour bill; a silver lot is billed at the shop's silver rate, 400 `NO_SILVER_RATE` without one), `POST /tools/alerts`. Every `drafts/*` and `alerts` call creates a pending AgentAction; nothing is sent. The tools as OpenAPI: `GET /tools/openapi.json`.

## Papers, payments, records

| Method | Path | Who | Body | Returns |
|---|---|---|---|---|
| GET | /documents | owner | | `[{ id, lotId, kind, number, status, url }]` |
| GET | /documents/:id/pdf | owner | | PDF |
| POST | /payments/parse | owner | `{ smsText }` | `{ paymentId, amount, matched, draftId, simulated: true }` and a payment_match draft |
| GET | /account/record | karigar (`?t=`) | | his record summary |
| GET | /account/consents | karigar (`?t=`) | | `[{ id, viewer, until, grantedAt, revokedAt, status: active \| ended \| revoked, link }]`; `link` is the record link signed again for an active share (null otherwise), so he can resend it |
| POST | /account/consents/:id/revoke | karigar (`?t=`) | | `{ id, status: 'revoked', revokedAt }`; the record link returns 403 from then on |
| GET | /account/export | karigar (`?t=`) | | everything held about him: `{ exportedAt, party, lots, weighings, disputes, settlements, consents, money, numberChanges, privacy, grievances, messages, note }` as JSON |
| GET | /records/:token | lender | | `{ party, goldHandled, lotsDelivered, onTimePercent, wastage, disputes, since, everyEntrySignedByBothSides, consent, lenderConnection: { simulated: true } }`. `everyEntrySignedByBothSides` is checked: every locked weighing carries his own OK. |

## Events

Every change is an event in the workshop's hash chain. Types:

- People and trust: `party.added`, `party.updated`, `party.number_change_proposed`, `party.number_changed`, `party.number_change_refused`, `party.number_change_cancelled`, `notice.read`, `whatsapp.opted_in`, `whatsapp.opted_out`, `guardian.requested`, `guardian.confirmed`, `guardian.refused`, `grievance.raised`, `grievance.answered`, `consent.granted`, `consent.revoked`, `voice.received`.
- Lots and weighings: `order.created`, `lot.opened`, `lot.replanned`, `lot.closed`, `weighing.captured`, `weighing.locked`, `weighing.disputed`, `dispute.advanced`, `dispute.assayed`, `dispute.closed`.
- Money: `money.recorded`, `money.locked`, `money.disputed` (a payment against a settlement has `kind: 'payment'`, `settlementId`, `mode`, `reference`, `tdsPaise`), `settlement.sent`, `settlement.approved`, `settlement.questioned`.
- Planner: `away.set`, `away.proposed`, `away.confirmed`, `away.cancelled`, `hallmark.sent` (with `weight`, `metal`, `purityPpt`, `challanNumber` and `ewayLevel` when sent with a weight), `hallmark.received` (with `back` and `kept`).
- Papers: `workshop.updated`, `workshop.paper_settings_updated`, `document.created`, `huid.added`, `huid.status_changed`.
- Otto AI: `agent.drafted`, `agent.approved`, `agent.rejected` (with `settlementDropped` when a settlement draft is dropped), `agent.resolved`.

## Environment

Variables for money, number changes, WhatsApp prices and spoken receipts. The full list, with what each needs, is `apps/api/src/config/env.ts`; the drivers are in `DEVELOPMENT.md`.

| Variable | Default | What |
|---|---|---|
| `WHATSAPP_TEMPLATE_MONEY` | `otto_confirm_money` | template for money to confirm |
| `WHATSAPP_TEMPLATE_NUMBER` | `otto_confirm_number` | template for a number change, sent to the old number |
| `WHATSAPP_UTILITY_PAISE_PER_1000` | `11500` | utility template price before GST, paise per 1,000 messages |
| `WHATSAPP_SERVICE_PAISE_PER_1000` | `11500` | service message price beyond the free allowance |
| `WHATSAPP_SERVICE_FREE_PER_MONTH` | `1000` | free service messages a month per business number |
| `WHATSAPP_GST_BP` | `1800` | GST on Meta's charge (18%) |
| `TTS_DRIVER` | `simulated` | `sarvam` for spoken receipts (needs `SARVAM_API_KEY`) |
| `SARVAM_TTS_MODEL` | `bulbul:v3` | speaks all five languages with one speaker |
| `SARVAM_TTS_SPEAKER` | `shubh` | |

## Demo

Only when `DEMO_ENABLED=true`. `POST /demo/reset` loads the sample workshop (placeholder names and numbers). `POST /demo/session` returns `{ accessToken, user }` for its owner. `GET /demo/links` returns signed web paths `{ account, confirm, confirmMoney, record, bench, guardian }` for its karigar views. `POST /demo/simulate-reply` `{ decision, note?` and exactly one of `weighingId, moneyId, numberChangeId }` stands in for a WhatsApp tap (for a number change, a tap from the old number).
