# Privacy, consent and retention

Draft for a lawyer to review. How Otto meets the DPDP Act 2023 and Rules 2025 (core duties from 13 May 2027) in code. Breaches: [BREACH-RUNBOOK.md](BREACH-RUNBOOK.md).

## The notice
- One standalone notice per language (en, ml, hi, bn, ta) in `packages/domain/src/privacy.ts`: each data item Otto keeps and why, what is never asked for, how long it is kept, and what the person can do. Non-English text says it is a draft until a native speaker checks it.
- Public at `GET /v1/notice?lang=` and on the web at `/n`, linked from the account page and the confirm page.
- **Shown before the first confirmation.** Nobody can confirm a weight, money, a settlement or a share until they have read the current version (`confirmGate`). They read it on the confirm page, on their account page, at the bench after their PIN, on WhatsApp (a short version with a button, sent when a tap was stopped), or the owner shows it in person, when adding them (`noticeShown`) or later from their page (`POST /parties/:id/notice`), in their language on the web or Android.
- A new `NOTICE_VERSION` must be read again before the next confirmation.

## What is stored for every text shown
Table `privacy_acks`: who, which text (`notice`, `whatsapp`, `guardian`, `share`), the decision (`read`, `agreed`, `refused`, `withdrawn`), the version, the language, **the exact words and their SHA-256**, the channel (`link`, `whatsapp`, `bench`, `in_person`, `paper`, `demo`) and, for WhatsApp, the number it applies to. Each one also appends an event (`notice.read`, `whatsapp.opted_in`, `whatsapp.opted_out`, `guardian.confirmed`, `guardian.refused`, `consent.granted`). A web page sends back the version and hash of what it showed; the API refuses a hash that is not the one it would show (`409 TEXT_CHANGED`).

## Someone under 18
Apprentices in this trade start at about 16. Adding a person under 18 needs a parent's or guardian's name and their own WhatsApp number (`guardianProblems`). Until the guardian agrees, by a button tap from the guardian's own number or the signed link `/g/<token>`, no gold can be issued to the minor and the minor cannot confirm anything (`issueGate`, `confirmGate`). A new guardian number must agree again. A refusal is final until the owner changes the guardian.

## Complaints (grievances)
From the account page or by replying "complaint" (in any of the five languages) on WhatsApp. Each has a due date 90 days after it was raised (`grievanceDueDate`) and shows on the owner's Complaints page and in Needs you until answered. The answer is chained (`grievance.answered`, with `late` if past the date) and goes to the person in their language, with a line about the Data Protection Board.

## WhatsApp opt-in
Recorded with date, channel and the exact words shown, which name the business (`optInWords`). An opt-in counts only for the number it was given on. "STOP", or the account page, withdraws it. See the send policy in the WhatsApp notes.

## Retention
- **Events are never changed or deleted.** A database trigger (`events_append_only`, migration 0007) refuses UPDATE and DELETE on `events`.
- **Logs are kept at least one year.** Triggers refuse DELETE on `messages`, `ai_calls`, `privacy_acks` and `grievances` for rows younger than a year.
- Ledger entries (weighings, confirmations, money, settlements) are kept as long as tax law requires; nothing in the API deletes them.
- The only exception is the sample workshop (`ws_demo`), which holds placeholder data and is rebuilt on every demo reset.
- A person's "Download my data" (`GET /v1/account/export`) includes what they were shown and agreed to, their complaints and their messages.
