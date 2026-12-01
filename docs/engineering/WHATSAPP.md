# WhatsApp set-up

Karigars confirm weighings on WhatsApp with two buttons, OK and Problem. Code: `apps/api/src/messaging/` and the webhook in `apps/api/src/confirmations/confirmations.ts`.

## 1. Meta app and test number
1. Create an app at developers.facebook.com with the WhatsApp product.
2. Use the test phone number Meta provides. Add up to 5 recipient numbers (the people who will tap OK during testing).
3. Note the phone number ID, a permanent access token, and the app secret.

## 2. Template (business-started messages need an approved template)
Create a **Utility** template named `otto_confirm_weighing`, one per language (en, ml, hi, bn, ta), with:
- Body (English): `Gold handed over: {{1}} g, {{2}}, {{3}}. Due {{4}}. Is this right?`
- Two quick-reply buttons: `OK`, `Problem`.

The API fills `{{1}}` weight, `{{2}}` purity, `{{3}}` item, `{{4}}` due date, and attaches the payloads `ok:<weighingId>` and `problem:<weighingId>` to the buttons.

### More templates: money and number changes
Two more **Utility** templates, one per language, each with the same two quick-reply buttons (`OK`, `Problem`):
- `otto_confirm_money` (env `WHATSAPP_TEMPLATE_MONEY`). Body (English): `Money from your workshop: {{1}} {{2}}, given on {{3}}. Did you get it?` The API fills `{{1}}` the kind in his language (advance, part payment), `{{2}}` the amount (`₹2,000.00`), `{{3}}` the date, and attaches `ok:<moneyId>` and `problem:<moneyId>`.
- `otto_confirm_number` (env `WHATSAPP_TEMPLATE_NUMBER`). Body (English): `{{1}} wants to move your Otto messages to a new number, {{2}}. Is this your new number?` The API fills `{{1}}` the workshop name and `{{2}}` the new number masked to its last four digits, and attaches `ok:<changeId>` and `problem:<changeId>`. It goes to the **old** number only.

## 3. Webhook
- Callback URL: `<PUBLIC_API_URL>/v1/webhooks/whatsapp`
- Verify token: any string; put the same in `WHATSAPP_VERIFY_TOKEN`.
- Subscribe to `messages`.
- The API checks `X-Hub-Signature-256` with `WHATSAPP_APP_SECRET`, and accepts a tap only from the karigar's own number.
- Payloads say what the tap signs: `wgh_` a weighing, `mny_` a money entry, `num_` a number change. A number change counts only from the old number (still the one on file until he confirms); a tap from the new number is ignored.

## 3a. Replies that are not a tap
- **Typed:** a clear OK or Problem in any of the five languages counts when exactly one thing is waiting for that person (a weighing or a money entry). Anything else goes to the owner. A number change never counts from a typed or spoken reply: only a tap from the old number or his PIN at the bench.
- **Voice:** never counts on its own, because speech in Malayalam, Tamil and Bengali is often misheard. Otto transcribes it (Sarvam `saaras:v4`, `mode=transcribe`) and replies inside the 24-hour window with an interactive message: what it heard, the weight and item, and `OK` and `Problem` reply buttons carrying the same payloads as the template. Only the tap locks.
- **Receipt:** after every lock the karigar gets a short message in his language with what was locked and the pure gold he now holds. It is sent as plain text, which works inside the 24-hour window (after a tap or a reply). A lock made at the bench or by link outside the window needs a second utility template for the receipt; until that exists, a failed receipt is logged and nothing else changes.

## 4. Environment
```
MESSAGING_DRIVER=whatsapp
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=...
WHATSAPP_APP_SECRET=...
WHATSAPP_TEMPLATE_CONFIRM=otto_confirm_weighing
WHATSAPP_GRAPH_VERSION=v23.0
```

## Fallback
Every message also carries a signed link to the web confirm page, so a karigar can confirm even if the buttons fail or the template is not approved yet.
