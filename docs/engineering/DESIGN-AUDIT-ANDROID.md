# Android design audit, 2 Dec 2026

The founder's two notes: the serif does not suit the people who use Otto, and the app has many design bugs. This is the audit of the Android app after the font change, done on a Pixel 9 emulator with the sample workshop, in English and in Malayalam (Tamil spot-checked). Every screen reachable without a real camera was visited: sign-in, Today, Lots (open, at risk, closed), a lot (stone-set, silver, flagged touch, closed with hallmarking and a HUID), Weigh (choose, camera, passed, blocked, locked, e-way warning), People (karigars, shops, specialists), a person (advances, away days, under 18), Needs you (drafts, money waiting, complaints, all clear), Otto AI drafts, help, Settings, New lot, New person and the HUID form.

Screenshots after the fixes: `docs/screenshots/android-*.jpg` (`-ml` for Malayalam).

## Font

| Screen | What was wrong | Fix |
|---|---|---|
| Every screen | Instrument Serif for titles, names and the big figure: "not suitable for our customer segment". | Anek (Ek Type, OFL), made for Indian scripts. Anek Latin for the big figure (tabular figures) and English titles; Anek Malayalam, Tamil, Bangla or Devanagari for titles in the app's language. SemiBold at normal width. Only the file for the current language is loaded. No serif left in the app. |

## Bugs found and fixed

| # | Screen | What was wrong | Fix |
|---|---|---|---|
| 1 | Needs you, Today's Needs you card | Titles from the server printed raw ISO dates and were cut: "Re-plan L2 Stone-set bangles: Ravi by 2026-12-..." | Dates inside a title show as the reader's day ("Wed 9 Dec"), in rows, the draft card and the "Approved" message. The text that goes out is not touched. |
| 2 | Today, lot steps, money rows | Dates broke at a line end: "1" on one line, "Dec, 17:09" on the next. | Dates keep their parts together (no-break spaces). |
| 3 | Lot (stone-set) | Net weight read "net 49.600 g g". | The unit is no longer repeated, in all five languages. |
| 4 | Lot, history under Details | Event names were raw English in every language: "lot opened", "weighing captured". | Twelve lot event names in the reader's language. |
| 5 | Lot, hallmarking card | The action said "Sent to hallmarking" right above "Not sent for hallmarking yet.", so it read like a status that contradicted the card. | "Mark as sent", like "Mark as back". |
| 6 | Lot, hallmarking card | "Back from hallmarking", "Take photo" and "Choose photo" sat 10 dp to the right of the text above them. | Pulled back by their own padding, the way Details already was. |
| 7 | Lot, hallmarking (Malayalam, Tamil) | A long action label squeezed the heading into a narrow column and broke "ഹാൾമാർക്കിംഗ്" inside the word over three lines. | A card heading drops its action under the heading when both do not fit. |
| 8 | Lot, sentences with weights (Malayalam) | "0.000 g" split with the "g" alone on the next line. | A narrow no-break space before the unit, everywhere. |
| 9 | Today, lot steps (Malayalam) | Weighing notes were cut to "1 ഡിസം,..." because the status took a full-height column. | The status sits beside the weight; the note gets the full width and up to three lines. |
| 10 | Needs you (Malayalam) | "Don't send" broke inside the word over two lines on a half-width button. | Button labels stay on one line and step down from 16 sp to 12 sp before they would wrap. Side padding 24 to 16 dp. |
| 11 | Needs you, money waiting (Malayalam) | A long status squeezed the note to "Manoj · അഡ്വാൻസ് · ...". | A row's right-hand status is capped and wraps to two lines. |
| 12 | Needs you, complaints (Malayalam) | "Answer by 20 Feb · 80 days left" was clipped to one line; the last word was lost. | Status words wrap to two lines instead of clipping. |
| 13 | Today header (Tamil) | "Sample data" was squeezed beside "All sent" and cut to "மா தி...". | The two statuses wrap. |
| 14 | Weigh | Choosing a lot put the Touch card above the lot list, so the list and the row just tapped jumped down. | The Touch card comes after the list. |
| 15 | Weigh and HUID camera | Pale strips of ground above and below a dark viewfinder. | Ink behind the status and navigation bars, with light icons, while the camera is open. |
| 16 | Back, settings and "?" buttons | 44 dp, under the 48 dp minimum. | 48 dp. |
| 17 | Voice receipts, WhatsApp opt-in, Under 18 | The off switch was a white thumb on a pale track on a white card: hard to see it was a switch. | One shared switch: gold when on, an ink-3 thumb on stone when off. |
| 18 | Today, karigars | Rows looked tappable and did nothing. | They open the person's page. |
| 19 | Person, settlement | "To pay him ₹0.00" in a big box under "No confirmed returns to settle yet." | The box shows only when there is something to settle. |
| 20 | Bottom bar | The tab "Otto" opened a screen titled "Needs you"; Today's card also says "Needs you". | The tab says "Needs you", in all five languages. |
| 21 | Sign-in | Developer words under the form: "Sample data (fake API)". | "A sample workshop on this phone. Any number and password work." The sample switch lost "(fake API)" too. |
| 22 | Settings | "For local testing. The emulator reaches your computer at 10.0.2.2." shown to owners in every build. | Debug builds only. |
| 23 | Settings | "Send now" active with nothing waiting. | Off when nothing waits. |
| 24 | HUID form | Fields straight on the ground, almost the same tone, so they nearly vanished. | Fields on a white card, like every other form. |
| 25 | E-way warning | "Fill in" in watch-coloured text, about 3.6:1 on white. | A watch dot and the word in ink. |
| 26 | Lot, touch check | A three to four line paragraph of advice inside the weights card (DESIGN.md: no paragraph over two lines). | Behind Details. |
| 27 | Today, Lots, People, Needs you, a person, a lot | Errors were a bare sentence; DESIGN.md gives errors the bead. | The bead above the error, moment size on the lot page. |
| 28 | Navigation | When the app opened signed out, tab taps popped nothing (the graph started at Sign in): tabs piled up, Back walked through every tab ever opened, and tapping Lots could bring back Needs you. | Tabs pop back to Today, the root once signed in. Checked: five tab taps, then Back lands on Today. |
| 29 | Lot | Back from Weigh, the new step did not show until the lot was opened again. | The lot reloads when you come back to it. |
| 30 | Needs you, all clear | "0 waiting. Nothing goes out without you." above "Nothing waiting". | The count shows only when something waits. |

## Seen and left as is

| Screen | What | Why it stays |
|---|---|---|
| Card headings in Indic scripts | Geist has no Indic letters, so headings fall back to the phone's Noto at SemiBold, which looks heavy in Malayalam. | DESIGN.md keeps Geist for headings; Anek is for titles and figures. Worth a look if the founder finds them heavy. |
| Lot history | "All 19 steps verified" counted the workshop's whole chain, while Details lists only this lot's events. | Changed 8 Dec: "The workshop's record checks out: 19 entries, 5 of them for this lot", in all five languages, on Android and the web (`android-lot-history.jpg`, `-ml`). |
| Avatars | Each person's initial sits on a pale tint of their own hue (green, blue, rose next to gold). | Written into DESIGN.md as is. |
| Chips | The chosen chip turns SemiBold and gains a dot, so chip widths shift on tap. | Small; the dot is the design. |
| Dialogs (Malayalam) | "Close this lot?" wraps to two lines at title size. | Reads fine; dialog buttons stack under it. |
| Titles from the server | Draft titles ("Reminder to Manoj") are English in every language. | Written by the API. |
| Weighing result | "Ref w-100" is an internal id. | It is the reference to quote when something is wrong. |
| Not reached | Empty Lots (pouches), empty People (stools), empty Today (scale-rest) need a workshop with no data; the bead needs a failed load. | Checked in code only. Hindi and Bengali screens were not visited; Tamil was spot-checked (Today, Lots, a lot). |
| Camera | Seen only with the emulator's virtual scene. | No real scale display on the emulator. |
