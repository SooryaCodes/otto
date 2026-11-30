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

## 3. Webhook
- Callback URL: `<PUBLIC_API_URL>/v1/webhooks/whatsapp`
- Verify token: any string; put the same in `WHATSAPP_VERIFY_TOKEN`.
- Subscribe to `messages`.
- The API checks `X-Hub-Signature-256` with `WHATSAPP_APP_SECRET`, and accepts a tap only from the karigar's own number.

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
