# WhatsApp set-up

Karigars confirm weighings, money and number changes on WhatsApp with two buttons, OK and Problem. Code: `apps/api/src/messaging/` (the send policy in `outbox.ts`, the words in `texts.ts`, the cost meter in `meter.ts`), the webhook in `apps/api/src/confirmations/confirmations.ts`, and the notice, opt-in and guardian replies in `apps/api/src/trust/whatsapp-trust.service.ts`.

## 1. Meta app and test number
1. Create an app at developers.facebook.com with the WhatsApp product.
2. Use the test phone number Meta provides. Add up to 5 recipient numbers (the people who will tap OK during testing).
3. Note the phone number ID, a permanent access token, and the app secret.

## 2. Send policy
Every message to a person goes through one place, `OutboxService.toParty`. The rule itself is `chooseRoute` in `packages/domain/src/whatsapp.ts`.

1. **Inside the 24-hour window** (opened by the person's last message to us): free-form text or reply buttons, billed as a service message.
2. **Outside the window:** an approved utility template, and only to a number that opted in. A message that has no template (see section 5) is not sent.
3. **Otherwise it is withheld.** If it needs an answer (a weight, money or a number change to confirm, a reminder, away dates, a settlement, a guardian's consent, an answer to a complaint), the owner gets one alert in Otto AI with the signed link to hand over in person or on a call. The alert names what it is about (`data.subject`), and resolves itself once he answers it some other way (see Resolved in `API.md`).

Every outgoing message is logged with its purpose, template, lot, recipient, category and status (sent, withheld, skipped or failed). A failed send changes nothing else: the weighing or entry stays pending, and the link and the bench still work. New code must send through `OutboxService.toParty`, never `messenger.send*` directly, or it skips these rules.

## 3. Opt-in
- **Recorded per number:** the date, the channel (`in_person`, `paper`, `link` or `whatsapp`), the exact words shown, their version and their SHA-256. An opt-in given for one number does not carry over to a new number.
- **Ways in:** the owner records it when adding the person or later (`POST /v1/parties/:id/opt-in`, after showing the words from `GET /v1/whatsapp/opt-in-words`); the karigar agrees on his account page; or he taps Yes to the opt-in question, which Otto asks inside the window, at most once in 30 days, when he writes in with no choice on record for that number.
- **Withdrawn** by STOP (in any of the five languages), by No to the question, or from his account page. His own words are stored with their hash.
- A guardian of someone under 18 has their own opt-in, for their own number.

## 4. Templates
Business-started messages need an approved template. Create each as a **Utility** template, one per language (en, ml, hi, bn, ta), strictly transactional. None is registered on Meta yet.

| Template | Env | Parameters | Buttons |
|---|---|---|---|
| `otto_confirm_weighing` | `WHATSAPP_TEMPLATE_CONFIRM` | weight, purity, item, due date | OK, Problem |
| `otto_confirm_money` | `WHATSAPP_TEMPLATE_MONEY` | kind (advance or part payment, in his language), amount, date | OK, Problem |
| `otto_confirm_number` | `WHATSAPP_TEMPLATE_NUMBER` | workshop, new number masked to its last four digits. Goes to the **old** number only. | OK, Problem |
| `otto_confirm_reminder` | | weight, item | OK, Problem |
| `otto_receipt` | | weight, item, what he now holds, workshop | |
| `otto_money_receipt` | | kind, amount, date, money given since his last settlement, workshop | |
| `otto_payment_receipt` | | amount, date, paid on the settlement so far, left to pay, workshop | |
| `otto_settlement_ready` | | labour, net | |
| `otto_number_changed` | | workshop, old number masked, new number masked | |
| `otto_terms_changed` | | workshop, the changes | |
| `otto_due_date` | | item, new date | |
| `otto_away_dates` | | workshop, from, to | |
| `otto_guardian_consent` | | the minor's name, workshop | I agree, I do not agree |
| `otto_complaint_answer` | | workshop, the answer | |

English bodies for the three confirm templates:
- `otto_confirm_weighing`: `Gold handed over: {{1}} g, {{2}}, {{3}}. Due {{4}}. Is this right?` Touch rides in the purity slot, and stones and net in the item slot, so touch and stones needed no new approval.
- `otto_confirm_money`: `Money from your workshop: {{1}} {{2}}, given on {{3}}. Did you get it?` A payment against a settlement uses the same template, with "settlement payment" (in his language) as the kind; the free-form version also says how it was paid, the reference and any TDS taken off.
- `otto_payment_receipt` (English body): `Locked: settlement payment {{1}}, {{2}}. Signed by both sides. Paid by {{5}} on this settlement so far: {{3}}. Left to pay: {{4}}.`
- `otto_confirm_number`: `{{1}} wants to move your Otto messages to a new number, {{2}}. Is this your new number?`

No template has a URL button yet, so a message sent as a template does not carry the signed link; the free-form version of the same message does.

## 5. Window only, never a template
These are replies, sent only inside the 24-hour window as free-form text or buttons:
- the read-back of a voice reply, with OK and Problem;
- the short privacy notice, with an "I have read this" button, sent when a tap was stopped because the notice was not read;
- the opt-in question, with Yes and No;
- the receipt for a complaint;
- the reason a tap was stopped (the notice, or a guardian's OK still needed);
- spoken receipts;
- the short thanks after a notice read, an opt-in choice or a guardian's answer.

## 6. Webhook
- Callback URL: `<PUBLIC_API_URL>/v1/webhooks/whatsapp`
- Verify token: any string; put the same in `WHATSAPP_VERIFY_TOKEN`.
- Subscribe to `messages`.
- The API checks `X-Hub-Signature-256` with `WHATSAPP_APP_SECRET`, and accepts a tap only from the person's own number.
- Without `WHATSAPP_APP_SECRET` (simulated messaging) a production server refuses every webhook, since nothing proves who sent it. Tests and local runs accept them; a demo deployment stands in for replies with `POST /v1/demo/simulate-reply`.
- Payloads say what the tap signs: `ok:<id>` and `problem:<id>`, where `wgh_` is a weighing, `mny_` a money entry and `num_` a number change. A number change counts only from the old number (still the one on file until he confirms); a tap from the new number is ignored.
- Trust payloads: `notice:read:<partyId>`, `optin:yes:<partyId>`, `optin:no:<partyId>`, `guardian:ok:<partyId>`, `guardian:no:<partyId>`.
- A tap from someone who has not read the current notice, or a minor whose guardian has not agreed, locks nothing; Otto replies with the reason and, for the notice, the notice itself.

## 6a. Replies that are not a tap
- **Typed:** a clear OK or Problem in any of the five languages counts when exactly one thing is waiting for that person (a weighing or a money entry). An OK word with a negation beside it ("not right") is a problem. Anything else goes to the owner. A number change never counts from a typed or spoken reply: only a tap from the old number or his PIN at the bench.
- **Complaint:** a message with "complaint" in any of the five languages becomes a complaint with a 90-day clock; he gets a receipt and the owner an alert.
- **STOP:** opts out of WhatsApp messages (section 3).
- **Voice:** never counts on its own, because speech in Malayalam, Tamil and Bengali is often misheard. The audio is stored with its SHA-256 as evidence, Otto transcribes it (Sarvam `saaras:v4`, `mode=transcribe`) and replies inside the window with what it heard, the weight and item, and `OK` and `Problem` buttons carrying the same payloads as the template. Only the tap locks.
- **Receipt:** after every lock the karigar gets a short message in his language with what was locked and what he now holds (`otto_receipt` outside the window). After money locks, `otto_money_receipt`; after a payment against his settlement locks, `otto_payment_receipt` with paid so far and what is left.
- **Terms changed:** `otto_terms_changed` lists each change. The silver labour line is in his language ("silver labour not set → ₹15.00/g"; Malayalam "വെള്ളി കൂലി നിശ്ചയിച്ചിട്ടില്ല → ₹15.00/g"); the other lines are still English inside the translated wrapper.
- **Spoken receipt:** if he asked for receipts as voice notes (`voiceReceipts`), the receipt is also spoken in his language (Sarvam Bulbul `bulbul:v3`, speaker `shubh`), only inside the window. The audio is uploaded to WhatsApp and sent with `voice: true` only when it is Ogg Opus, which WhatsApp shows as a voice note; otherwise it goes as MP3 audio. `TTS_DRIVER=simulated` by default.

## 7. Prices and the meter
WhatsApp costs are counted per lot (`GET /v1/lots/:id/messages`) and per month (`GET /v1/messages/meter`), by Meta's category, in integer paise:

```
WHATSAPP_UTILITY_PAISE_PER_1000=11500    # ₹0.115 a utility template, before GST
WHATSAPP_SERVICE_PAISE_PER_1000=11500    # a service message beyond the free allowance
WHATSAPP_SERVICE_FREE_PER_MONTH=1000     # free service messages a month, per business number
WHATSAPP_GST_BP=1800                     # 18% GST on top
```

Source: India rates from 1 Oct 2026, from Meta's WhatsApp pricing page and the Free Press Journal of 30 Sep 2026. Meta's own India rate row was not read: check it before billing anyone. The meter assumes one business number per workshop and counts months in UTC.

## 8. Environment
```
MESSAGING_DRIVER=whatsapp
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=...
WHATSAPP_APP_SECRET=...
WHATSAPP_TEMPLATE_CONFIRM=otto_confirm_weighing
WHATSAPP_TEMPLATE_MONEY=otto_confirm_money
WHATSAPP_TEMPLATE_NUMBER=otto_confirm_number
WHATSAPP_GRAPH_VERSION=v23.0
TTS_DRIVER=sarvam                        # spoken receipts; needs SARVAM_API_KEY
```
The other template names are fixed in `TEMPLATES` in `outbox.ts`.

## Fallback
A karigar can always confirm without the buttons: the signed link to the web confirm page (in every free-form message, and given to the owner when a message is withheld) or his PIN at the bench tablet.
