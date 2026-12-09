# Web spec

Next.js app in `apps/web`. Everyone who is not the owner uses the web: karigars (by link), workers at a bench tablet, jewellers, lenders (by consent link), and anyone trying the sample workshop. The owner can also use the board and approvals here. API contract: `API.md`.

## Look
`DESIGN.md` is the source: warm neutral grounds separated by tone, one gold hue, Anek for titles and figures, Geist for text, no grid backgrounds, no hairlines, no gradients, no label chips above headings. Weights always show three decimals and `g`. Mobile first for karigar, confirm and bench pages (they open on entry-level Android phones over weak networks: keep them light, server-rendered, few scripts). Anything made up shows a visible "Sample" mark. The layout audit of 2 December 2026 is in `DESIGN-AUDIT.md`; the journey audit of 8 December in `PRODUCT-AUDIT.md`.

## Pages
| Path | Who | What |
|---|---|---|
| `/` | anyone | The landing page, in colour chapters: Manoj at 9 PM in Thrissur with the live confirm page (OK locks it, Problem asks what is wrong), the held-out reply test (0 false OKs in 50), the four steps as stops that work without JavaScript, the five languages, what the workshop and the karigar each get, the honest limits, and the sample workshop's own first screen. Share image, sitemap and robots come from `src/app` |
| `/demo` | anyone | Loads the sample workshop (made-up data) and shows its controls: reply as a karigar to what is waiting (it then says what the reply did, locked or not, and links the lot), see it as a karigar, the bench or a lender, start over. Every owner page carries a quiet "Sample workshop" mark linking here |
| `/login` | owner, staff | Phone and password |
| `/people` | owner | Everyone the workshop gives gold to: karigars by gold held, with status and owed, then shops; each opens `/people/[id]` (the gold he holds, a settlement as of today, his settlements with paid and left and a form to record a payment, give money, his terms with the silver labour rate to set or change, his WhatsApp number) |
| `/settlements/[id]` | owner | One settlement: what it pays him, and once he approved it, paid (he said OK), waiting for his OK and left, with the form to record a payment (cash, bank transfer or UPI, a reference, TDS if taken off) and the list of payments |
| `/board` | owner, jeweller | Totals (gold out in pure gold, open lots, at risk, owed) and one row per karigar: held (with any weight still waiting for his OK as a note), open lots, next due, risk, loss against terms, owed |
| `/lots/[id]` | owner | Lot detail: issued, returned, scrap, loss, plan, every weighing with photo and both readings (a disputed or agreed one links to its dispute), the disputes on this lot, a **Replay** timeline of events with a live hash-chain check ("The workshop's record checks out: 214 entries, 9 of them for this lot", in the owner's language), and the evidence file download (`/lots/[id]/evidence`) |
| `/approvals` | owner | Otto AI drafts with Approve, Edit, Reject; items that resolved on their own, folded, each with its reason |
| `/disputes` | owner | In the Records group (and the phone's More sheet). Open disputes first, then closed: the person, the lot, what they differ on (the weight, or the touch), and the step as a dot and a word; a closed one shows its agreed weighing and whether it waits for his OK. In the owner's language |
| `/disputes/[id]` | owner | One dispute, in the owner's language: the weighing as read (photo, the weight as the big figure, the touch on a touch dispute, the usual gap), what each side said and when, the steps as a vertical sequence with the current one marked "Now", and the one next move from the API's `actions`: move on with a note (naming the assay centre for an assay), write the assay touch, or close with what both agree (an agreed weight or touch). Each opens in place before it is sent. After a close, the agreed weighing with "Waiting for his OK" or "Locked". Reached from Needs you on Today and from the lot |
| `/a?t=` | karigar | His own account in his language (switcher: മലയാളം, বাংলা, हिन्दी, தமிழ், English): what he holds in pure gold, then each weight waiting for his OK with a button to its confirm page (an agreed one says what it stands in for), a weighing in dispute with its step and, once an agreed weighing waits for him, "Check the agreed weight", open lots and due dates, every entry with photo and who confirmed, settlements to approve or question (an approved one shows paid and left), money he got with "Check this" on anything still waiting for his OK, and **My record**: share it with one viewer for 1, 3 or 6 months, send the link on WhatsApp, stop a share in one tap, see earlier shares, download his data (`/a/export`) |
| `/c/[token]` | karigar | One weighing to confirm: photo, weight, lot, due date, and two big buttons, OK and Problem (with an optional voice or text note). A weighing in dispute says so, with its step (and the assay centre), and gives "Check the agreed weight" once one waits for him; an agreed weighing says what it stands in for |
| `/bench` | worker at the workshop tablet | Grid of names, then a PIN pad, then the weighings waiting for that worker, each with OK and Problem |
| `/records/[token]` | lender | The karigar's signed record, the consent's end date, and a "Sample: no bank is connected yet" mark |
| `/accuracy` | anyone | Scale-reading accuracy per dataset source: photos, phone right, cloud right, both agree, wrong weights accepted |

## Headers
Every page sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a `Permissions-Policy` and HSTS (`next.config.ts`). Pages opened from a signed link (`/a`, `/c/...`, `/records/...`) send `Referrer-Policy: no-referrer`, so the token never reaches a linked site.

## Data
- A typed client in `lib/api` that follows `API.md` exactly. `NEXT_PUBLIC_API_URL` sets the base URL.
- A fixtures mode (`OTTO_FAKE_API=1`) with sample data so every page renders before the API is live.
- Languages with `next-intl`: `en`, `ml`, `bn`, `hi`, `ta`. Non-English strings are drafts until a native speaker checks them.
