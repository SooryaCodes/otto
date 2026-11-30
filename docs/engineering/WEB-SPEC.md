# Web spec

Next.js app in `apps/web`. Everyone who is not the owner uses the web: karigars (by link), workers at a bench tablet, jewellers, lenders (by consent link), and anyone trying the sample workshop. The owner can also use the board and approvals here. API contract: `API.md`.

## Look
- Background `#F7F4EE` with a light, low-opacity grid; text `#22170C`; gold `#7A5A16`; accent `#B8902F`; dark `#1C130A`; cards `#FCFAF6` and `#EEE8DD`. One hue family. No gradients. No small label chips above headings.
- Geist for text, Geist Mono for every weight and amount. Weights always show three decimals and `g`.
- Centered layouts. Mobile first for karigar, confirm and bench pages (they open on entry-level Android phones over weak networks: keep them light, server-rendered, few scripts).
- Anything simulated shows a visible "Simulated" label.

## Pages
| Path | Who | What |
|---|---|---|
| `/` | anyone | The landing page: the promise beside a live confirm card, the 9 PM notebook moment, the four steps (photograph, check, confirm, locked), **Try the Checker** (runs `checkWeighing` from `@otto/domain`; works without JavaScript through a form), one band each for the jeweller, the workshop and the karigar, Otto AI asking first, the five languages, pricing, fair questions and picture credits. Share image, sitemap and robots come from `src/app` |
| `/demo` | anyone | Loads the sample workshop (placeholder data) and opens the board with a banner explaining demo mode, including a "Simulate karigar reply" control |
| `/login` | owner, staff | Phone and password |
| `/board` | owner, jeweller | Totals (gold out in pure gold, open lots, at risk, owed) and one row per karigar: held, open lots, next due, risk, loss against terms, owed |
| `/lots/[id]` | owner | Lot detail: issued, returned, scrap, loss, plan, every weighing with photo and both readings, a **Replay** timeline of events with a live hash-chain check ("All 14 steps verified"), and the evidence file download (`/lots/[id]/evidence`) |
| `/approvals` | owner | Otto AI drafts with Approve, Edit, Reject |
| `/a?t=` | karigar | His own account in his language (switcher: മലയാളം, বাংলা, हिन्दी, தமிழ், English): what he holds in pure gold, open lots and due dates, every entry with photo and who confirmed, settlements to approve or question, and **My record**: share it with one viewer for 1, 3 or 6 months, send the link on WhatsApp, stop a share in one tap, see earlier shares, download his data (`/a/export`) |
| `/c/[token]` | karigar | One weighing to confirm: photo, weight, lot, due date, and two big buttons, OK and Problem (with an optional voice or text note) |
| `/bench` | worker at the workshop tablet | Grid of names, then a PIN pad, then the weighings waiting for that worker, each with OK and Problem |
| `/records/[token]` | lender | The karigar's signed record, the consent's end date, and a "Simulated lender connection" label |
| `/accuracy` | anyone | Scale-reading accuracy per dataset source: photos, phone right, cloud right, both agree, wrong weights accepted |

## Headers
Every page sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a `Permissions-Policy` and HSTS (`next.config.ts`). Pages opened from a signed link (`/a`, `/c/...`, `/records/...`) send `Referrer-Policy: no-referrer`, so the token never reaches a linked site.

## Data
- A typed client in `lib/api` that follows `API.md` exactly. `NEXT_PUBLIC_API_URL` sets the base URL.
- A fixtures mode (`OTTO_FAKE_API=1`) with sample data so every page renders before the API is live.
- Languages with `next-intl`: `en`, `ml`, `bn`, `hi`, `ta`. Non-English strings are drafts until a native speaker checks them.
