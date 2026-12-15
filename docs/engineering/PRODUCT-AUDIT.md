# Product audit, 8 December 2026

The layout audit (`DESIGN-AUDIT.md`, 2 December) fixed what was broken on each page. This one asks the next question: does each person get what they came for in the fewest, clearest steps, and can they see what is signed, what is locked and what is sample?

**How.** Seven journeys walked as the person who takes them, counting taps and reading every word, in the sample workshop (`OTTO_FAKE_API=1`) with headless Chrome at 1440, 1280, 820 (tablet) and 390 wide, plus 360 by 640 for an entry-level phone, in English and Malayalam, with reduced motion. Then the impeccable audit and critique checks (hierarchy, copy, consistency, states, accessibility, motion, phones, Indian scripts, performance), its detector on the source and on each live page, a tap-target and naming probe, and the taste inspector on the landing. One reviewer did all of it in one pass, so the design review and the detector evidence were not kept apart as the critique method prefers. Screenshots: `docs/screenshots/refine-*`.

## The journeys

| Journey | Before | After |
|---|---|---|
| **A new owner, landing to a first weighing understood** | Hero button opened `/demo`, which with the real API shows a second "Open the sample workshop" screen (2 taps to get in). Reply OK made the row vanish: the moment the product exists for said nothing. To see the lock: Today or Lots, find the lot, open it (2 to 3 more taps). 5 to 6 taps, and the lock is never said. The closing section promised "Give gold to a karigar", which the web sample cannot do. | One tap into the sample from the hero or the bar. Reply OK, and the sample says "Shafeeq said OK. 35.000 g is locked, signed by both sides. It now counts in the gold he holds, and neither side can change it alone", with the handover painting and "See it on the lot". 3 taps, the lock said in words. The closing section promises what the sample does. |
| **The owner's morning** (what needs me, what is late, who holds what) | Today answers all three, but gold given and not yet OK'd was invisible: Shafeeq, Ravi and Rahul read "0.000 g, On track" while 93.520 g sat on their benches, and Lots showed those lots at 0.000 g. Needs you cut each card after two lines, losing the due date ("Due Thu 10 Dec,..."). | 0 taps: each karigar row says "35.000 g waits for OK", Lots shows the waiting weight with "Waits for OK" (a piece back and waiting keeps its lot's own status with a note). Needs you shows whole sentences. |
| **A karigar opens a confirm link, Malayalam, phone** | 1 tap (OK) on a 390 by 844 phone. On a 360 by 640 entry-level phone OK and Problem were below the first screen: scroll, then tap. The secure-link line broke into three short lines beside the buttons. No sign of whose page this is. | 1 tap on both. On a short phone the photo sits beside the weight. A bar with the Otto mark, help and his language; the secure-link line on one line under it. OK reads "ശരി, ഇത് ശരിയാണ്" with a small "OK" under it, by design rather than by a wrap. |
| **A karigar checks his account** | "How much do I hold?" answered first. A weight waiting for his OK sat at the foot of All entries with no way to answer it: a dead end unless he found the WhatsApp message. "ശരി, അംഗീകരിക്കുന്നു · Approve" broke mid-phrase in the button. "Pure gold" said twice. | "Waiting for you" right under his gold lists each weight with "Check this weight", which opens its confirm page (open, 1 tap, OK). The API now signs that link (`confirmUrl`). Two-tier labels on every bilingual button. |
| **The bench tablet with a PIN** | Name, 4 PIN digits, OK: 6 taps. The name tiles did not say who had something waiting. | Same 6 taps. Each tile says "2 waiting" (in his language) before the PIN. |
| **A lender opens a shared record** | One screen, no taps. The sample record read "Wastage 38.4% against 4.5% agreed": the sample counted half-finished lots as lost, unlike the running API, which judges finished lots only. A false alarm on the one page meant to build trust. | "No finished lot yet" until a lot is finished, as the API does. "Gold handled" counts gold only, as the API does. |
| **The owner's month end** (settlement, papers, hallmarking) | Settlement: Today, Review, Approve (2 taps), clear. Papers: the Kerala stock record printed "Held -2.190 g, In hand -118.290 g" and "-250.000 g" silver until an opening stock is typed, with a small gold-brown note at 3.7:1. Hallmarking: centre names cut on phones ("Sample Hallmarking Ce..."). Placeholders on every form at 2.8:1. | Held and in hand wait for the opening stock, with the reason in ink beside a status dot. Centre names wrap. Placeholders at 4.6:1. |

## Findings, most important first

P0 stops the job, P1 hurts it or breaks WCAG AA, P2 is friction with a workaround, P3 is polish.

| # | Where | What was wrong | Why it matters | Fix | Status |
|---|---|---|---|---|---|
| 1 | Sample workshop | Reply OK and Problem gave no feedback; the row just vanished | The lock is the product's whole promise; a first-time owner could not tell anything happened | A status card that reads the weighing back from the ledger: who said what, the weight, locked or not, and a link to the lot | **Fixed** |
| 2 | Landing hero, 1440 and 1280 | The painting under the words made the left column long; the card floated low on the right with an empty band above it | The founder judges the landing first; an unbalanced first screen reads unfinished | One scene: words left, centred on the scene; the scene right starts at the bar, the hands reaching in, the card standing on the bench in front of the scale. Sized from the screen's height so OK stays on the first screen at 1440 by 900 and 1280 by 800. Phones: the card, then the painting tucked under its foot | **Redesigned** |
| 3 | A karigar's account | A weight waiting for his OK had no way to answer from his own account | Fairness rule 2: he has full access to his account. A page that shows what waits but cannot act on it is a dead end | API signs a confirm link on each pending entry; "Waiting for you" lists them under his gold with "Check this weight" | **Fixed** (API + web, e2e test) |
| 4 | Today, Lots | Gold given but not yet OK'd showed as 0.000 g, "On track" | The owner's first question is who holds what; 93 g out of sight is the loss Otto exists to stop | "35.000 g waits for OK" on the row; the waiting weight and "Waits for OK" on Lots | **Fixed** |
| 5 | Lender record (sample) | 38.4% wastage against 4.5% agreed, from a half-finished lot | A false accusation on the page a bank reads; facts must be exactly true | Judge wastage on finished lots, as the API does; "No finished lot yet" otherwise | **Fixed** |
| 6 | Papers, Kerala stock record | Minus grams for held and in hand before an opening stock | A record that reads impossible makes every other number on the page doubtful | Those lines wait for the opening stock; the note says so in ink | **Fixed** |
| 7 | Confirm page, 360 by 640 | OK and Problem below the first screen | Cheap phones are the karigar's phone; the one tap he came for was hidden | Photo beside the weight on short screens (`short:` variant) | **Fixed** |
| 8 | Landing | The closing section promised "Give gold to a karigar", which the web sample cannot do | Copy must stay true; a visitor who tries it finds the gap | "Answer as the karigar would, and watch his weight lock" | **Fixed** |
| 9 | Landing, bar and hero | "Try the sample" went to `/demo`, which asks again with the real API | One more screen before the product | The buttons post straight to the sample; a signed-in owner is still asked first | **Fixed** |
| 10 | Every form | Placeholders in ink-3, 2.8:1 on the field | WCAG AA 1.4.3; the sample values are hints people need | New `ink-hint` token, 4.6:1 on surface-2 | **Fixed** |
| 11 | Karigar pages | Secure-link line in three broken lines in Malayalam; no mark saying whose page it is | First impression of a page asking him to sign for gold | `LinkBar`: Otto mark, help, language; the secure line under them | **Fixed** |
| 12 | Bilingual buttons | "ശരി, അംഗീകരിക്കുന്നു · Approve", "Add days away" and others broke mid-phrase | DESIGN.md says labels stay on one line; a random break reads as a bug | `DualLabel`: his language, then the English small under it, on purpose | **Fixed** |
| 13 | Landing, phones | Language sheet and karigar card buttons wrapped inside their pills | Same as 12 | They stack under 440 px | **Fixed** |
| 14 | Today, Needs you | Card text cut after two lines | The cut part was the date | Whole sentence | **Fixed** |
| 15 | Bench | Name tiles gave no hint who had something waiting | A worker taps names to find his | "2 waiting" on each tile, five languages | **Fixed** |
| 16 | Landing, How it works | A tall empty band between the step's words and its stops | Reads as a missing part | Heading, stops, then the words, grouped and centred; the words share one cell so nothing jumps | **Fixed** |
| 17 | A lot, phones | A bare status dot on each weighing | DESIGN.md: a dot is always followed by its word; screen readers got nothing | The word under the line on phones | **Fixed** |
| 18 | People, Today | "Karigar ·" under the Karigars heading; notes cut ("1 o...") on phones | Say less; never clip | Kind only for specialists; notes wrap on phones | **Fixed** |
| 19 | Hallmarking | Centre names cut on phones | Clipped names | Wrap on phones | **Fixed** |
| 20 | Landing footer | Links 36 px tall | Below the 44 px target | 44 px | **Fixed** |
| 21 | Browser surfaces | Text selection in browser blue; the bar's gold focus ring vanished over the gold chapter | Craft floor: the parts we did not draw still carry the design | Gold-tint selection; the bar's ring takes the bar's ink | **Fixed** |
| 22 | A karigar's account | 4,600 px tall on a phone: lots, money, days away, entries, settlements, voice, record, WhatsApp, complaints | Everything is reachable, but the long tail buries "My record" | Group the less used parts behind disclosures | Not done |
| 23 | A karigar's account | Settlement lines ("Labour, 61.470 g at ₹200 a gram") stay English in Malayalam | Known: the lines come from the API as text | Line codes from the API | Not done (since 2 December) |
| 24 | Landing, 768 | Words left-aligned over a centred card and painting | Mixed edges on tablets | Tried left-aligning the scene: it left an empty band beside the card, so the centred figure stays. Two columns would need the headline smaller than the phone's | Left as is |
| 25 | A lot, phones | "Given" and "Back" stacked as two 48 px figures | Two big numbers fought for the top of the screen | Side by side on phones at 30 px, as on wide screens | **Fixed** |

## Landing critique (after)

| Check | Score | Note |
|---|---|---|
| Five-second test | 4 | Who (Manoj), when (9 PM), what (a ledger both sides sign) and the live page in one screen |
| First screen composition | 4 | One scene, balanced at 1440 by 900 and 1280 by 800; OK visible on both |
| Proof before promise | 3 | The 0 of 50 line sits under the buttons and links to the test; the test is the next chapter |
| Phone | 4 | Words, button, then the live card with the painting under it; no wrapped buttons |
| Consistency with the product | 3 | The landing's card is a compact version of `/c`; the real page puts the photo above the weight except on short phones |
| Taste inspector | 0 FAIL, 4 WARN | Cream ground and Geist are the brand (DESIGN.md, founder's choice); no honest footage exists; the margin warning (80 and 104 px) comes from the full-bleed split chapters, whose content sits on the frame |

## Audit scores (impeccable)

| Dimension | Before | After | Main remaining gap |
|---|---|---|---|
| Accessibility | 3 | 3 | Owner pages are English only; `html lang` stays `en` on karigar pages (each `main` carries his language) |
| Performance | 2 | 3 | Karigar pages still ship React for small parts (see Performance) |
| Theming | 3 | 4 | Tokens throughout; `ink-hint` added |
| Responsive | 3 | 4 | Tablet hero alignment (24) |
| Implementation integrity | 3 | 4 | Sample and API now agree on wastage and gold handled |
| **Total** | **14/20** | **18/20** | |

Detector: the source scan is clean. Page scans flag Geist as an overused face and the cream ground; both are the founder's pinned choices (`DESIGN.md`), so they stay. Two short last lines ("approve.", "sent.") on Today are left: they are sentences, not headings.

## Performance

Production build, `next start`, headless Chrome with no throttling and a fresh cache for each page (`docs/screenshots/refine-perf.txt`). Layout shift is 0 on every page measured; the largest paint is under 0.4 s on a phone with no throttling.

| Page, 390 wide | Fonts before | Fonts after | All bytes before | All bytes after |
|---|---|---|---|---|
| Landing | 969 KB | 450 KB | 1,334 KB | 814 KB |
| Confirm (Malayalam) | 226 KB | 161 KB | 466 KB | 401 KB |
| Account (Malayalam) | 177 KB | 153 KB | 431 KB | 407 KB |
| Today (1440 wide) | 450 KB | 65 KB | 732 KB | 346 KB |

What changed: Anek is only ever set at 600, so it loads as one static weight instead of the variable file with its width axis; owner pages name languages in English (one word in each script cost that script's font); the landing's reply test names its languages in the Anek the language spines already load. The hero painting is drawn once, served by `next/image` at the width shown (620 px on desktops, up to 520 px on phones); before, the page drew it twice, a desktop copy and a phone copy.

Not done: the karigar pages still ship React's runtime (about 176 KB) for a few small client parts (help, language menu); WEB-SPEC asks for few scripts on these pages. Noto Sans for each script stays a variable font, since body text uses three weights.

## Checked and left as they are

| Where | What | Why |
|---|---|---|
| Landing | Cream ground, Geist and Anek | The founder's choices in `DESIGN.md`; rejected alternatives are on record |
| Landing | No video | No honest clip of a real handover exists yet |
| Confirm page | The photo stays above the weight on normal phones | Big enough to read the scale's display; only short screens trade size for OK on the first screen |
| Today | "Waits for OK" is a note, not a Needs you card | Waiting for the karigar is not the owner's action until it is late; Otto AI's reminders cover that |
