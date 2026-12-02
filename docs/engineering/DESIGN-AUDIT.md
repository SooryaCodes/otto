# Web design audit, 2 December 2026

Every page of `apps/web` checked at 1440 and 390 pixels wide, in English and in Malayalam (the karigar pages also in Bengali and Tamil), in the sample workshop (`OTTO_FAKE_API=1`). Each line: the page, what was wrong, and the fix. Status is **Fixed** unless it says otherwise.

Pages: landing, sign-in, Today, Lots, a lot (lot-22, lot-26, lot-27), People and a karigar (k-manoj and others), Otto AI, Hallmarking, Papers, Complaints, the sample workshop's controls, bench tablet, a karigar's account (`/a?t=demo-manoj`), a weight to confirm (`/c/demo-w141`), money to confirm (`/c/demo-m-biswajit`), the guardian's page (`/g/demo-guardian-rahul`), the privacy notice (`/n`), a lender's record (`/records/demo-record-biswajit`), a missing page.

## Everywhere

| Where | What was wrong | Fix |
|---|---|---|
| All pages | Titles, names and the big figures were in Instrument Serif, which the founder ruled out for this audience | Anek (Ek Type, made for Indian scripts): Anek Latin for titles and figures, Anek Malayalam, Bangla, Devanagari and Tamil glyph by glyph; figures at 600 with tabular digits. DESIGN.md Type updated |
| All pages | Titles in Malayalam, Tamil, Bengali and Hindi used Latin line height (1.1), so tall conjuncts touched the next line | Titles and body text in those scripts get taller lines (1.35 and 1.6) |
| All pages | A long word (a Malayalam compound, a link, a HUID) could push a line past the screen | `overflow-wrap: break-word` on the body |
| Owner pages, in development | The Next.js dev badge sat on top of the signed-in person at the foot of the sidebar | `devIndicators: false` in `next.config.ts` |
| Owner pages | Developer words in the product: "Fixtures mode. Names and numbers are placeholders. Demo controls" | A quiet "Sample workshop, made-up names and numbers" marker with "Reply as a karigar", linking to the sample's controls |
| Every "Simulated" label | Developer word; in Malayalam, Hindi, Bengali and Tamil it was left in English | "Sample" ("Sample reply", "Sample: no bank is connected yet"), translated in each language |
| Pages that fail to load | Showed "Start the API, set NEXT_PUBLIC_API_URL, or run the web with OTTO_FAKE_API=1" and an error code | Plain words ("Otto cannot be reached right now. Check the internet and try again in a minute."); the detail goes to the server log |
| Sign-in error | "The Otto API is not reachable right now." | "Otto cannot be reached right now. Check the internet and try again." |
| Papers, sample mode | "PDFs come from the Otto API. In sample mode, see the sample files." (all five languages) | "The sample workshop does not make PDFs. Open the sample files instead." in each language |
| Sample scale photo and slip | Drawn "Sample photo · Simulated" | "Sample photo", "Sample slip" |
| Otto AI, Why? | Named the model ("Drafted by Otto AI (model)") and said "from code, not from the model" | "Drafted by Otto AI." and "The numbers come from Otto's rules, not from the AI." |
| Today, Why pure gold? | "worked out by the API" | "worked out by Otto" |
| Logo on standalone pages (bench, sign-in, record, notice) | Tap target 29 px tall | 44 px |
| Empty values ("Nil", "None yet", "Not read", "No transcript") | Set in ink-3 `#948B7F`, 3.4:1 on white, below the 4.5:1 that readable text needs | ink-2 (7.1:1); ink-3 stays for placeholders and decorative icons |
| Karigar pages (`/a`, `/c`, `/g`, `/n`, money confirm) | The secure-link line was cut to two lines with an ellipsis in Malayalam ("WhatsApp-ൽ നിന്നുള്ള...") | The line wraps in full; the top bar grows to fit |

## Owner shell

| Where | What was wrong | Fix |
|---|---|---|
| Sidebar | The signed-in person floated mid-sidebar under the dev badge, the sidebar looked empty and unfinished | A full-height sticky sidebar: the Otto mark and the workshop's name at the top, the daily screens, then Records, and at the foot the sample marker, the bench tablet and the person |
| Sidebar | "Owner / Owner": the sample owner's name is "Owner", and the role was printed under it | The role is shown only when it differs from the name; otherwise "Signed in" |
| Sidebar | No People entry, though every karigar's page exists; Complaints sat among the daily screens | New People page (`/people`): karigars by gold held, then shops, each row opening his account. Nav grouped: Today, Lots, People, Otto AI; Records: Hallmarking, Papers, Complaints; the bench tablet apart at the foot, since it opens a screen of its own |
| Phone | The sidebar became a dropdown menu squeezed under a hamburger | A top bar with the workshop, and a light tab bar at the bottom: Today, Lots, People, Otto AI (with its count) and More (Records, bench tablet, the person). The sheet closes on a tap outside |
| "?" help | No help on People, a karigar, Papers or Complaints | Help text for each, in all five languages |

## Pages

| Page | What was wrong | Fix |
|---|---|---|
| Today | Owed money and due date were cut on phones ("owed ₹7,...") | Due and owed on their own lines |
| Today | Only the name was a link (24 px tall on phones) | The whole karigar row opens his account |
| Today | On phones the four totals sat in two rows whose columns did not line up | A two-column grid on phones |
| Today | "7 drafts waiting" link was 20 px tall | 44 px |
| Lots | Each lot's line (ref, karigar, karat, due) was cut on phones | Wraps on phones, one line on wide screens |
| A lot | "Hallmarking: Not sent for hallmarking yet" sat right above "Weight at hallmarking: Sent 45.400 g, at the centre" (lot-26): two sections, one contradicting the other, and both used the id `hallmarking` | Fixed on prototype at the same time by one hallmarking card for times and grams (feat/papers), merged here; its disclosures and file fields take this audit's styling |
| A lot | The facts under Given and Back (scrap, not back yet, gross, stones, net, pure given, back, still out) wrapped into a jumble of label and value pairs | Aligned rows, label over value: what is out; the stones; the pure weights |
| A lot | Weighing notes cut on phones ("Given · Metal · touch 91.60 · ...") | They wrap |
| A lot | Opened weighing details indented 88 px on phones | Indented only on wide screens |
| A lot | "Back from the centre" ran past the card's right edge on phones; the trip's status sat after the form | The trip's centre, weight and status on one line; the weight-back field and button on their own row |
| A lot | HUID form: a raw "Choose file / No file chosen" control, white fields inside a grey panel unlike every other form, form labels bold black unlike the grey labels elsewhere | The form opens from "Add HUIDs from the receipt"; standard filled fields; a styled file picker; grey 14 px labels as on every other form |
| A lot | Two evidence downloads styled two ways, one with an empty space where its picture should be on phones | One Evidence card with the touchstone, one sentence, and two buttons (file and PDF). "With a SHA-256 anyone can check" became "each with a fingerprint anyone can check" |
| A lot | "Open the photo" and "See testing slip" links 18 to 20 px tall | 44 px tap areas |
| People, a karigar (k-manoj) | The header masked his number (****0003) and the card below printed it in full | Masked in both; the card has Show and Hide |
| People, a karigar | The settlement card and the give-money card had unequal heights, leaving a hole under the shorter one; the gold card was a wide band with nothing on its right | Two stacks of cards, each at its own height: his gold (now with given and back in pure gold), the settlement and the money given; then giving money and his number. On a phone, the reading order |
| People, a karigar | The chosen kind (Advance or Part payment) was a faint grey step from the other | The chosen one is gold-wash and bold |
| People, a karigar | Back link went to Today | Back to People |
| People, a karigar | The new number waiting for his OK was printed in full | Masked |
| Otto AI | The queue's titles were cut on phones; "See the lot" was 23 px tall | Titles wrap on phones; the link is 44 px |
| Hallmarking | "Back from hallmarking" sat 12 px off the card's text edge; "Record a trip" was a lone gold heading unlike every other card | Both open in place with a chevron; Record a trip has an ink heading and Open/Close |
| Hallmarking | Trip notes cut on phones | They wrap |
| Hallmarking | File inputs as bare pills | Filled fields like the rest |
| Papers | "Mark sold", "Mark melted" and "Mark returned" did nothing: a button with a server action as its `formAction` loses its own name and value, so the status never reached the server | The status is bound into the action |
| Papers | HUID rows did not line up (the row without a checkbox shifted every column); checkboxes were 20 px targets | One grid for every row; 44 px checkbox targets |
| Papers | Download buttons were 40 px beside 48 px fields, so rows of field and buttons did not line up | 48 px |
| Papers | Two ink buttons (Check and Make the bill); today's gold rate as a gold-coloured giant figure | Check is secondary; the rates are ink at heading size |
| Papers | Sale bill form: white field inside a grey panel | A plain sub-section with the standard field |
| Complaints | An open complaint's text started at the card's edge, an answered one's under the name | Both start under the name |
| Sample workshop controls | Two cards side by side with a hole under the shorter; lines cut | One column; lines wrap |
| A karigar's account | Given and Returned figures sat on different lines when one label wrapped (Malayalam) | Labels on top, figures on one baseline |
| A karigar's account | The voice-receipt switch was a 32 px target | 48 px |
| Landing | Rejected ("photo collage hero, stacked step cards") | Rebuilt from scratch (see below) |

## Checked and left as they are

| Page | What | Why |
|---|---|---|
| Privacy notice (`/n`) | Shows "Version notice-2026-12-01" | It is part of the notice's exact text, whose SHA-256 each acknowledgement stores; it comes from `@otto/domain` |
| A karigar's account | Settlement lines ("Labour, 61.470 g at ₹200 a gram", "TDS, 1%") are English inside the Malayalam page | The lines come from the API as text; translating them needs line codes from the API |
| Complaints | The voice note plays in the browser's own audio player | Its look cannot be styled; it works and is labelled |
| Lender's record | "Shared until" appears in the sentence and in the table | Both are useful to a lender reading quickly |
| Bench tablet | Five names leave one alone on the last row | Centred, as a tablet picker; the count changes with the workshop |
| Contrast | ink-2 `#5F574D` on ground `#F6F3EE` is 6.4:1, on white 7.1:1; gold-deep `#7A5A16` on ground is 5.8:1; ink on the landing's gold field 5.1:1 | Above 4.5:1 |
| Focus | Every control shows the 2 px gold outline; radio-driven parts on the landing outline their label | Kept |
