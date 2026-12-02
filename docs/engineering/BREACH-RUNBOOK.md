# Personal data breach runbook

Draft for a lawyer to review. Written for the DPDP Act 2023 and the DPDP Rules 2025 (rule 7), whose breach duties start on 13 May 2027.

A breach is any unauthorised processing of personal data or accidental disclosure, use, change or loss of it, or loss of access to it: a leaked database dump, a signed link sent to the wrong number, a lost phone that was signed in as the owner, a bucket of scale photos made public by mistake.

## Who does what

| Role | Who | Does |
|---|---|---|
| Lead | The workshop owner (the data fiduciary) | Decides, signs the reports to the Board, speaks to the people affected |
| Technical lead | Whoever runs Otto's servers for the workshop (today: the Otto team) | Contains, finds out what happened, keeps the evidence, writes the facts |
| Second pair of eyes | A person not involved in the cause | Checks the facts and the notices before they go |

Keep this table filled in with real names and phone numbers in the workshop's private copy, never in this repo.

## The clock

| When | What | Who |
|---|---|---|
| At once, the same day | Contain it and keep the evidence | Technical lead |
| Without delay (as soon as it is known) | Tell the Data Protection Board: what happened, its nature, extent, timing and place, and the likely impact | Lead |
| Without delay | Tell each affected person in their language (see below) | Lead |
| Within 72 hours of knowing | Send the Board the detailed report: the facts, events and circumstances; what was done to contain it; the findings about who or what caused it; what is being done so it does not happen again; and a report on telling the people affected | Lead, with the technical lead |

The 72 hours run from when we became aware, not from when we finished looking.

## Steps

1. **Contain.** Revoke what leaked: rotate `LINK_SECRET` (every signed link stops working; karigars get new ones from the workshop), `JWT_SECRET` (every login ends), `TOOLS_API_KEY`, the WhatsApp token and the storage key. Take a leaked file or bucket offline.
2. **Keep the evidence.** Do not delete anything. Events are append-only and message logs are kept at least a year by database triggers (migration `0007_trust.sql`), so the trail survives. Copy the server logs for the window and note the chain head (`GET /v1/events/verify`): any later change to an event breaks the chain.
3. **Find out what and who.** Which tables, which people (the `party_id`s), which fields (names, numbers, weights, photos, voice notes), and since when. `GET /v1/account/export` for one person shows everything held about them.
4. **Tell the Board** without delay, then the detailed report within 72 hours (above).
5. **Tell the people affected** without delay, on WhatsApp in their language and on paper where they have no phone. The wording is `breachNoticeText` in `apps/api/src/messaging/texts.ts`: what happened, when, what they can do, and how to reach us. A person fills in the facts; nothing is sent automatically. For a guardian of someone under 18, tell the guardian too.
6. **Fix and record.** Close the cause, write it up in `docs/engineering/LEARNINGS.md` without personal data, and keep the Board reports with the workshop's records.

## What people are told

In plain words and their language: what happened; when; which of their data; what it could mean for them; what we did; what they can do (for example, ignore any message asking for an OK they did not expect, ask the workshop for a new link); and who to call. Never a full phone number or another person's data in the notice.
