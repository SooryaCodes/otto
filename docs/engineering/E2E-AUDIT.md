# End-to-end audit on the real API

Walked on 8 December 2026, on branch `feat/e2e`. Until then every screen had been checked on sample data only (web `OTTO_FAKE_API=1`, Android's fake data source).

## How it was run

- API from this branch on port 4030 with every driver simulated (no keys), migrations 0000 to 0010 on its own database, the sample workshop loaded with `POST /v1/demo/reset`.
- Web (`next dev`) on port 3030 against it, `OTTO_FAKE_API` unset, driven with headless Puppeteer: owner pages signed in, the karigar's account, the confirm link (OK clicked), the guardian page, the notice, the bench tablet (PIN typed, OK clicked) and the lender view. Screenshots at a desktop and a phone width.
- Android debug build on the Pixel 9 emulator, server `http://10.0.2.2:4030/v1`, sample data off, signed in as the sample owner: Today, People, a person, Lots, a lot, Weigh with the emulator camera.
- Karigar replies sent to `POST /v1/webhooks/whatsapp` as Meta would: button taps from his own number and from a wrong one, typed replies, a voice note, STOP and complaints in Malayalam.
- Every flow ended with `GET /v1/events/verify`; it stayed `ok` throughout.

Names and numbers are the sample workshop's placeholders and test people added for the walk (`+9110000000xx`).

## Findings, most severe first

### 1. Critical: closing a dispute locked a weight on the owner's word alone (fixed)

- **Flow:** the karigar confirms (3), Problem opens a dispute, take one to assay.
- **What happened:** `POST /disputes/:id/close` with `agreedWeight` or `agreedTouch` overwrote the disputed weighing's weight or touch and set it to `locked`, with no OK from the karigar and no message to him. The owner could also open the dispute himself (`POST /disputes`) on any weighing still waiting, so he could lock any weight he typed: a 10.000 g issue was locked at 25.000 g with only his own signature. His account then said "Confirmed, both signed", and the lender record said every entry was confirmed by both sides. The stored weight changed, so the row no longer matched what was read; only the event log kept the reading.
- **Expected:** a weight locks only when both sides agree, and a locked or read weight is never changed. PRODUCT.md: "Both sign the result; every weighing stays in the record".
- **Fix:** closing never changes or locks the disputed weighing. What both agreed is a new weighing (finding `AGREED_AFTER_DISPUTE`, `correctionOf` and `disputeId` in its `weighing.captured` event), signed by the owner as he closes and sent to the karigar with OK and Problem like any other; only his OK locks it, and Problem disputes it again. The dispute shows it as `correction` (migration 0010). The lot's touch check reads the correction, not the weighing it replaced.
- **Tests:** `e2e-audit.e2e-spec.ts` "keeps an owner-opened dispute from locking any weight he writes"; `weighing-flow.e2e-spec.ts` and `touch.e2e-spec.ts` now walk the correction to his OK.

### 2. High: nothing in the database stopped a locked weighing from changing (fixed)

- **Flow:** the record (9).
- **What happened:** every API route refused to change a locked weighing, but the rows themselves were open: `UPDATE weighings SET weight_mg = ...` on a locked weighing succeeded, as did changing a locked money entry or a signature. The hash chain kept the events, but balances, settlements and papers are read from the rows, so a quiet SQL change would have moved money and gold without breaking `verify`.
- **Expected:** locked means locked, as events already are (migration 0007).
- **Fix:** migration 0010 adds triggers: a locked weighing keeps its weight, touch, stones, direction, kind, lot, photo, status and lock time; a locked money entry keeps its amount, kind, date, person and status; confirmations are append-only. Locked rows are never deleted, except in the sample workshop on reset.
- **Test:** "refuses to change or delete a locked weighing, a locked money entry or a signature".

### 3. High: the lender record said "every entry confirmed by both sides" without checking (fixed)

- **Flow:** trust (8), consents and the lender view.
- **What happened:** `everyEntrySignedByBothSides` was the constant `true`. With finding 1 it was false for any karigar whose dispute had been closed.
- **Fix:** it is checked: every locked weighing of his carries his own OK as the receiving side.
- **Test:** "says on the lender record whether every locked entry carries his OK, and checks it".

### 4. High: a karigar was told he held gold he had returned, and the board disagreed with the held record (fixed)

- **Flow:** return (4); the same numbers on web, Android and the API.
- **What happened:** `heldFine` was issued fine less returned fine over all lots, so a closed lot's loss stayed "with him" for ever. Manoj, with no open lots, showed 0.331 g on the board and on Android; after a lot closed, his WhatsApp receipt said he still held that gold. `GET /papers/holdings` (Kerala Trade Circular 1/2025) already counted a closed lot's loss as lost, so the board's "Gold out" (200.566 g) and the register's "with job workers" (199.416 g) disagreed.
- **Expected:** gold held is gold still out.
- **Fix:** `balancesByParty` counts a closed lot's loss as `lostFineMg`; `heldFine` is open lots only and `lostFine` is new on every balance (`held = issued - returned - lost`). Board, people, account, receipts and the register now agree (194.882 g on all of them in the walk). The karigar's account and the owner's person page say what was lost in making on finished lots, so given less returned still adds up. The web fixtures do the same.
- **Tests:** domain `ledger.test.ts` "counts a closed lot's loss as lost"; API "counts a closed lot's loss as lost, on his balance, his receipt and the board".

### 5. High: a lot could close while a weighing on it was still waiting (fixed)

- **Flow:** return (4): piece and scrap, lot closes, loss judged.
- **What happened:** `POST /lots/:id/close` closed a lot with a return still pending, and confirming the scrap closed it even when the piece had not been confirmed yet. The waiting weighing could still be locked afterwards, so the "final" loss changed after the close and no longer matched the `lot.closed` event (closed with no loss, then 2% over terms).
- **Fix:** 409 `WEIGHINGS_WAITING` (with `details.weighingIds`) while a weighing waits for an OK or an open dispute. Locking the scrap closes the lot only when nothing else waits; otherwise the lot closes when the last one locks. Android says so in the owner's language.
- **Test:** "refuses a hand close over a waiting return, and closes when the scrap and the piece are both in".

### 6. Medium: the WhatsApp window was counted for a number that never wrote in (fixed)

- **Flow:** money (5), number change both ways; trust (8), the send policy.
- **What happened:** the 24-hour window is per person (`lastInboundAt`), not per number. When a change was proposed, the notice to the new number went free-form because the old number had written in; after the change, every message to the new number went free-form on the old number's window. Meta refuses free-form outside a number's own window (re-engagement), so these would have failed in production, and the policy said they were sent.
- **Fix:** `windowOpenFor` in `@otto/domain`: the window belongs to the number on file. A confirmed number change closes it, and so does a new guardian number.
- **Tests:** domain `whatsapp.test.ts` "belongs to the number on file"; API "never sends free-form to a new number, and a confirmed change closes the old window".

### 7. Medium: "Owed to karigars" was always zero on the real API (fixed)

- **Flow:** money (5), settlement netting; same numbers everywhere.
- **What happened:** the board's `owedPaise` was hard-coded to 0, so the web showed "Owed ₹0.00" and "Nil" on every row, while the sample data showed real figures.
- **Fix:** labour on confirmed returns not yet settled, less money he signed for, plus settlements drafted or sent and not yet decided; never below zero. Since the follow-up (finding 16), approved settlements count too, until each payment against them is confirmed.
- **Test:** "shows on the board what each karigar is owed".

### 8. Medium: a slow API hung every web page (fixed)

- **Flow:** every screen must survive a slow or failed request.
- **What happened:** with the API frozen, `/board` and the karigar's `/a` page waited over 40 seconds and never answered; the landing page waited too (its sample links).
- **Fix:** the web client gives up after 15 seconds (60 for papers, 5 for the landing page's sample links) and shows the "could not reach Otto" state. Android already timed out and showed its cached lists.
- **Checked by:** freezing the API (`kill -STOP`) and loading the pages: board 16.7 s to the error state, landing page 7 s.

### 9. Medium: a bench PIN could be changed without the karigar knowing (fixed)

- **Flow:** owner first day (1); the bench PIN signs for him.
- **What happened:** `PATCH /parties/:id` with `benchPin` recorded `pinChanged` in the chain but told nobody, so a PIN he did not set could sign for him at the tablet unnoticed.
- **Fix:** he is told on WhatsApp in his language, with how to complain if he did not ask for it (all five languages).
- **Test:** "tells a karigar when someone sets a new bench PIN for him".

### 10. Medium: an open lot's "Not back yet" showed everything given (fixed)

- **Flow:** return (4), on the web lot page.
- **What happened:** the page read `loss` for an open lot, which the API sends only once the lot is closed, so it always showed the whole issued weight (Kundan necklace: 40.000 g not back, with 39.400 g back). The fixtures sent `loss` for open lots, so it looked right on sample data. A closed lot said "Pure still out" for gold that was lost.
- **Fix:** given less back so far, in whole milligrams, and the scrap from `returnedSoFar`; a closed lot says "Pure lost". The fixtures now send `loss` only for closed lots, as the API does.

### 11. Low: silver held was missing on a person's page (fixed)

- **What happened:** the web and Android person pages showed gold only, though the board and the karigar's own page show silver.
- **Fix:** "Pure silver with him", apart from gold, in all five languages.

### 12. Low: Android's Today bar named the wrong people (fixed)

- **What happened:** the bar and its three names followed the board's name order, so the legend read "Biswajit, Manoj, Ravi" while Manoj held 0.331 g and Test Anil 60.725 g.
- **Fix:** biggest holder first (`GoldSplit`).
- **Test:** Android `GoldSplitTest`.

### 13. Low: the sample lender record read 0% on time (fixed)

- **What happened:** the seed closed Manoj's lot today but gave it yesterday's due date, so the sample record for a bank said "On time 0%". The fixtures showed a good record.
- **Fix:** the seeded lot is due the day it comes back.
- **Test:** "seeds a sample record a lender would read as on time".

### 14. Medium: Needs you kept items whose subject was decided (fixed, 9 December)

- **What happened:** an alert stayed after its subject was decided: "give him this link" after he confirmed, a guardian alert after the guardian agreed, a touch alert after the dispute closed. The owner had to reject each one, and the board counted them.
- **Fix:** a `resolved` status. When a weighing locks or is disputed, money is signed, a dispute closes, away dates are confirmed or taken off, a guardian answers, a number change or settlement is decided, a complaint is answered or a lot closes, every open item about it is resolved in the same transaction, with the reason (`resolvedWhy`), as an `agent.resolved` event. The rules are `resolution` in `packages/domain/src/needs-you.ts`. `GET /agent/actions` leaves resolved items out unless asked (`status=resolved`); the board, web Otto AI and Android Needs you count only open ones and show resolved ones folded with their reason. Migration 0011.
- **Tests:** domain `needs-you.test.ts`; API `open5.e2e-spec.ts` "Needs you resolves an item once what it is about is decided" (a weight at the bench, money by link, a touch alert through its dispute, away dates confirmed and taken off, a guardian's answer, a complaint answered, a re-plan when its lot closes).

### 15. Medium: silver was paid at the gold labour rate (fixed, 9 December)

- **What happened:** a person had one labour rate per gram, so 495 g of silver anklets settled at ₹1,48,500 at the gold rate.
- **Fix:** `terms.silverLabourPaisePerGram` on each person (null until set) and kept on each silver lot as issued. Settlements, the preview, Otto AI's settlement draft and labour bills use it; with none agreed a silver lot carries no labour and the settlement says so (`labourMissing`, `silverLabourMissing`) rather than guessing. The labour bill for a silver lot needs the shop's silver rate (`NO_SILVER_RATE`). Shown and set on the web karigar page and the Android person page; he is told the change in his language. Rejecting a settlement draft now drops it, so its lots are drafted again at the new rate.
- **Tests:** domain `settlement.test.ts` "pays silver at the silver rate, never at the gold rate" and "settles silver with no labour, and says so"; API "settles silver with no labour, and says so, until a silver rate is agreed", "keeps the silver rate a lot was issued with", "tells him the silver rate in Malayalam, and refuses a silver labour bill with no silver rate".

### 16. Medium: payments were not recorded, so owed stopped at approval (fixed, 9 December)

- **What happened:** Otto did not record that a settlement was paid, so "owed" stopped counting a settlement once he approved it.
- **Fix:** `POST /settlements/:id/payments`: cash, bank transfer or UPI against an approved settlement, part or whole, with a reference and TDS as written. Each is a money entry he confirms like any other (WhatsApp, link, bench PIN; voice read back). The settlement shows paid, waiting and left; owed counts it until each payment is confirmed; a receipt follows his OK. Web: karigar page and `/settlements/[id]`; his account and `/c`. Android: person page; Needs you lists payments he has not confirmed.
- **Tests:** domain `money.test.ts` (`settlementPaid`, `checkPayment`); API "records part payments he confirms, shows paid and left, and counts owed until his OK", "takes a payment only against a settlement he approved, and a Problem on it is not paid", "keeps a confirmed payment as it was signed, in the database too".

### 17. Low: the papers page said "Gold, 22K" for any rate (fixed, 9 December)

- **Fix:** each rate carries the label of the purity it was saved for (`label`: "24K 999"); the web papers page and Android Settings label it from the saved purity. The web form sends only the amount, so the purity and its label stay.
- **Tests:** API "labels the rate from the purity it was saved for"; domain `purityMark` for 999 and silver 925; Android `RateLabelTest`.

### 18. Low: away dates with a reason returned a bare 400 (fixed, 9 December)

- **Fix:** 400 `AWAY_REASON_NOT_KEPT` with `details.fields` and a plain message that the reason is never stored; nothing is saved. The web account page and Android say so in the user's language.
- **Test:** API "refuses away dates sent with a reason by name, and stores nothing".

## Found and not fixed

- **No dispute screen in either app.** The web and Android can raise a dispute but not move it up the ladder, record an assay or close it; that is API only (`DisputeResolve` is listed as designed, not built, in PRODUCT.md). The fix in finding 1 changes what closing does, so the screen, when built, shows `correction` waiting for his OK.
- **Terms changed on WhatsApp are mostly English.** Only the new silver labour line is in his language; the older lines (wastage, labour, payment days) are English inside the translated wrapper.

## Not tested

- **Real WhatsApp.** No Meta app or templates exist; every send was simulated. Template approval, delivery, the webhook signature and media download were not exercised.
- **Sarvam speech.** The simulated speech driver hears nothing, so a voice note on the running stack went to the owner as "could not be transcribed". The read-back path is covered by `voice-reply.e2e-spec.ts` with a fake transcript. Spoken receipts (Bulbul) were not played.
- **A real scale reading on Android.** The emulator camera shows a room, so ML Kit read nothing and the API blocked the weighing ("The phone could not read the display"), which is the right answer. Readings that disagree need the OpenAI vision driver.
- **Lyzr.** Otto AI ran on its rule driver.
- **Supabase storage and Railway.** Files were on local disk.

## Screenshots after the fixes

In `docs/screenshots/`, all on the real API with the sample workshop and test people:

- `e2e-dispute-correction-waiting.jpg`: a lot after a dispute closed at 4.950 g. The 5.000 g reading stays as Problem; the agreed 4.950 g waits for his OK.
- `e2e-board-owed.jpg`: Today with gold out matching the held record and "Owed to karigars" computed.
- `e2e-account-lost-in-making-ml.jpg`: a karigar's account in Malayalam: gold with him, and what finished lots lost in making.
- `e2e-android-today-biggest-first.jpg` and `e2e-android-person-silver.jpg`: Android Today naming the biggest holders, and a person's silver.
