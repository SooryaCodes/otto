# Otto design system

One look for the web, Android and later iOS. Written 30 Nov 2026 after a review that found the first build too wordy, too ruled and too gridded.

## Principles
1. **One question per screen, answered by the biggest thing on it.** The board answers "how much of our gold is out, and what needs me?"; a karigar's account answers "how much do I hold?"; a confirm page answers "is this weight right?".
2. **Say less.** One title, one short sentence at most, then the content. Explanations go behind a "Why?" or "Details" disclosure. No paragraph longer than two lines on a phone.
3. **Surfaces, not lines.** Separate things with space and a step in tone. No grid backgrounds, no hairline dividers, no outlined boxes, no rule under headings. Tables are aligned rows with generous spacing; the only line allowed is a faint one between table rows when there are more than five.
4. **Colour means something.** One gold hue for the main data element (gold held, the chosen state). Status colours only for status. Everything else is ink on warm neutrals.
5. **Big touch targets, big numbers.** Weights are the product: they get the largest type on every screen they appear on.

## Tokens

| Role | Value | Use |
|---|---|---|
| ground | `#F6F3EE` | page background |
| surface | `#FFFFFF` | cards, sheets |
| surface-2 | `#EFEAE2` | sidebar, secondary panels, inputs, pressed states |
| surface-3 | `#E6DFD3` | selected rows, chips |
| ink | `#1C140B` | text, primary button |
| ink-2 | `#5F574D` | secondary text only (notes, dates) |
| ink-3 | `#948B7F` | disabled, decorative icons |
| ink-hint | `#70675C` | placeholder text (4.6:1 on surface-2; ink-3 was 2.8:1) |
| gold | `#A8812A` | the one data hue: gold held, progress, the active item's mark |
| gold-deep | `#7A5A16` | gold text links on light grounds |
| gold-wash | `#F3EAD6` | gold-tinted fields (the karigar's balance card) |
| good | `#3E7A55` | confirmed, on track |
| watch | `#B07A12` | due soon |
| bad | `#B4412F` | late, blocked, over terms |

Radius: 20px for cards and sheets, 14px for inputs and list rows, full round for buttons and avatars. No shadows at rest; a sheet or menu that floats gets one soft shadow (`0 12px 32px rgba(28,20,11,0.10)`).

Spacing: 4px base. Cards pad 24px (20px on phones). Sections 48px apart on desktop, 32px on phones.

## Type

Changed 2 December 2026: the serif (Instrument Serif) was ruled out for this audience. No serif anywhere.

- **Figures and titles:** Anek (Ek Type, Google Fonts, OFL), made for Indian scripts. Anek Latin, weight 600, for the screen's big figure, page titles and a person's name; Anek Malayalam, Bangla, Devanagari and Tamil take over glyph by glyph when the title is in that script. Big figures use tabular digits so weights line up, and stay the largest thing on the screen. Never for body text or tables. Web: the `figure`, `title` and `display` utilities in `globals.css`; only Anek Latin is preloaded, each script's Anek loads when its script appears.
- **Everything else:** Geist, with Noto Sans Malayalam, Bengali, Devanagari and Tamil as fallbacks for each script.
- **Numbers in lists and tables:** Geist with tabular figures. No monospace anywhere.
- **Indian scripts:** body lines at 1.6 and titles at 1.35 in Malayalam, Tamil, Bengali and Hindi (Latin: 1.5 and 1.15), so conjuncts never touch. Long words break rather than push the page sideways.
- **Android:** the same fonts, bundled as `res/font/anek_*.ttf` (Latin, Malayalam, Tamil, Bangla, Devanagari) and `geist.ttf`, OFL, licences in `apps/android/third_party/fonts`. The big figure is always Anek Latin; a title takes the Anek for the app's language. Title line height is 40 sp in Indian scripts and 34 sp in Latin.

| Step | Size | Font | Use |
|---|---|---|---|
| figure | 56px desktop, 48px phone, 48 sp Android; 600 | Anek Latin, tabular figures | the screen's one big number |
| title | 36px desktop, 30px phone, 28 sp Android; 600 | Anek | page title, person's name |
| heading | 18px, 600 | Geist | card and section headings |
| body | 16px, 400 | Geist | everything readable |
| note | 14px | Geist, ink-2 | dates, secondary notes |

Weights always show three decimals, then the unit after a narrow no-break space (U+202F), so the unit never wraps onto a line alone: `62.000 g`. The unit is ink-2 and smaller than the figure. The web (`Grams`, and every weight written into a sentence) and Android both use U+202F.

## Components

- **Primary button:** ink fill, ivory text, full round, 48px tall (52px on phones). One per screen.
- **Button labels** stay on one line. On Android a label that would wrap steps down from 16 sp to 12 sp first, with 16 dp side padding.
- **Bilingual button (web):** his language on the first line, the English under it at 13 px (`DualLabel`). Two lines on purpose, so a long Malayalam, Tamil or Bengali label never breaks at a random word. One line when the page is in English. Headings and links keep the inline form ("എന്റെ രേഖ · My record").
- **Round icon buttons** (back, settings, "?"): 48 dp on Android, 44 px at least on the web.
- **Secondary button:** surface-2 fill, ink text, full round. No outlines.
- **Text button:** gold-deep text, no fill, for "See all", "Why?", "Edit".
- **Status:** an 8px dot in the status colour followed by the word in ink ("Late", "Due Thu", "Confirmed"). No pill outlines. A status word may wrap to two lines but is never clipped.
- **Person:** a round avatar with their initial on a pale tint of their own hue (stable per person), name in ink, role or language in ink-2.
- **Weighing:** photo thumbnail (rounded 14px), the weight at heading size, what and when in ink-2, status on the right.
- **Voice note (Android):** a round play and pause button, a 4 px gold bar on a surface-3 track for how far it has played, and the time in ink-2. What Otto heard sits under it on surface-2, under a "What Otto heard" note, because a transcript can be wrong.
- **Card:** surface, 20px radius, no border, no shadow. Its heading is 18px 600 with an optional text button on the right. When the heading and its action do not both fit (a long Malayalam or Tamil heading), the action drops below the heading.
- **Switch:** gold when on; when off, an ink-3 thumb on a surface-3 track, so it still reads as a switch on a white card.
- **List row:** 64px tall minimum, avatar or thumbnail on the left, one main line and one note line, a value or action on the right. Hover and press: surface-2.
- **Disclosure:** "Why?" or "Details" as a text button that opens the explanation in place.
- **Owner shell (web):** on wide screens a full-height sticky sidebar on surface-2: the Otto mark and the workshop's name at the top; Today, Lots, People, Otto AI; then a "Records" group (Disputes, Hallmarking, Papers, Complaints); at the foot the sample marker (only in the sample workshop), the bench tablet and the signed-in person (name, then role; the role is never said twice). On phones and tablets, a top bar with the workshop and "?", and a light tab bar at the bottom: Today, Lots, People, Otto AI and More (the records, the bench tablet, the person).
- **Android bottom bar:** Today, Lots, Needs you, People. A tab tap pops back to Today, the root once signed in, so Back and tab taps stay true.
- **Link bar (web, pages opened from a link):** the Otto mark on the left, the "?" and the language on the right, and under them one full-width line with a lock: the secure-link sentence. Used on the confirm, money, guardian, notice and account pages (`LinkBar`).
- **Resolved items:** an alert or draft whose subject was decided elsewhere leaves the list on its own. It is never shown as a draft to approve; the web Otto AI page and Android Needs you keep them folded under "Resolved (n)", each with its reason in ink-2, and nothing to tap.
- **Paid and left:** a settlement he approved shows two figures side by side on gold-wash, "Paid, he said OK" and "Left to pay", with what waits for his OK as one ink-2 line under them. A payment waiting for his OK is never counted as paid anywhere.
- **Waiting for OK:** metal weighed but not yet OK'd by the other side is not in the ledger, so it never counts in a balance; it is shown as a note beside the balance ("35.000 g waits for OK") on the owner's side, and as "Waiting for you" with a "Check this weight" button at the top of the karigar's account.
- **Selection and focus:** selected text on a pale gold (`#EAD9AD`), focus a 2 px gold ring; on the landing's gold field the ring takes the ink so it shows.
- **Sample marker:** made-up data is marked with a gold dot and the word "Sample", never "simulated", "fixtures" or "placeholder".
- **Form fields:** a 14px ink-2 label over a filled surface-2 field, 48px tall; buttons beside a field are 48px too, so a row of field and buttons lines up. No white fields inside grey panels.
- **Empty state:** one sentence of what will appear here, and the action that makes it appear.
- **Steps (a dispute's ladder):** a vertical list of 12 px dots and step names, no connecting line. Done steps a good dot with what was said there in quotes, then who and when in ink-2; the current step a gold dot with "Now" in gold-deep; steps ahead an ink-3 name on a surface-3 dot. Under it, on surface-2, one sentence of what this step means, the one primary move, and the other allowed moves as text buttons. A move opens in place with its fields and its own button, so nothing is sent on the first tap.

## Screens (what is biggest)

| Screen | The question | Biggest thing | Then |
|---|---|---|---|
| Board (owner) | How much gold is out, and what needs me? | Pure gold out, with a bar split by karigar in gold tones | Needs you (up to 3, each with its action), then karigars as list rows |
| Lot | Where is this gold and is it on time? | Issued and returned weights, and the status | The steps as a simple vertical sequence with photos; the chain check as one line ("The workshop's record checks out: 214 entries, 9 of them for this lot"); the event list behind "Details" |
| Otto AI | What do I need to approve? | The next draft, its title and its effect | Approve (primary), Edit, Reject; reason behind "Why?" |
| Karigar account (phone) | How much do I hold? | Gold held, in a gold-wash card | Waiting for you (weights to check, each with its button, then settlements), open lots, recent entries, settlements |
| Confirm (phone) | Is this weight right? | The weight, and the photo | OK (primary) and Problem (secondary), full width. On a short phone (under 740 px tall) the photo sits beside the weight, so both buttons are on the first screen of a 360 by 640 phone |
| Bench (tablet) | Who am I, and what is waiting for me? | Name tiles, then a PIN pad | The weighings waiting, each with OK |
| Dispute (owner) | Where does this dispute stand, and what do I do next? | The weight as read, beside its photo | What each side said; the steps with the current one marked; the one next move. Closed: the agreed weighing on gold-wash with its status |
| Record (lender) | Can I trust this karigar? | Gold handled and on-time share | Wastage against terms, disputes, consent end date |
| Landing | What is Otto, and why would I use it? | "Know where all your gold is." and one sentence over the bench with the app standing on it | The owner's problem as a bento of sourced numbers, the three steps on their real screens, the workshop features as a bento with phones, the karigar's side with his confirm page in the language you pick, the reply test on ink, the honest limits, one closing tile into the sample |

**Landing.** A bento page, problem first. Centred headline and sentence, then the hero stage: a generated photograph of a goldsmith's bench with two phones standing on it (the owner's Today screen and the karigar's confirm page). Every section opens with a centred heading and one sentence, then tiles on a 12-column grid: white, surface-2, gold wash or ink, separated only by the ground, 28px corners, no borders or shadows. App screens sit in a plain ink phone frame (punch-hole camera, screen clipped to its radius, no device chrome) cut by the tile's lower edge. Pictures are made for the page with OpenAI's image model: three photographs (the bench, an old weight notebook, a karigar reading his phone) and three gold objects cut out to transparent PNGs (padlock, papers with a stamp, bangles on a scale). Problem tiles carry one real number each with its source under it. The live confirm card is the page's one interactive piece. The sign-in, 404, error and How we test pages use the same top row and type. Styles live in `apps/web/src/components/landing/landing.css`; the pictures in `apps/web/public/landing/`.

## Illustrations

Ten painted pieces in one series: gouache and gold leaf, one gold hue and ink brown, on a transparent ground, so they sit on the page ground or a white card alike. How they were made, and the prompts: `ART.md`. Web: `Art` and `EmptyState` in `apps/web/src/components/otto`. Android: `Art`, `ArtPiece` and the `art` slot on `EmptyState` in `ui/components`.

**When to use art**
- Empty: a list or section with nothing in it yet. The piece sits above the one sentence and its action.
- Done: the moment a weighing locks (the confirm page after OK, the Weigh result once the other side says OK, the sample workshop after Reply OK).
- All clear: nothing needs you.
- Sign-in: one piece to open on.
- A link that does not work: the bead.

**When not to**
- Never next to a weight a person is checking: not on the confirm page before OK, not on the Weigh result while it waits, not beside the Checker.
- Never above the screen's main number if it would push that number below the fold on a phone. Put it below, or make it a spot.
- One piece per screen. When two empty states meet, the bigger one gets the art and the other stays a sentence.
- Never as a background, a border or a pattern, never cropped (contain, not cover), never with new colours or a frame around it.
- Decoration has an empty alt on the web and a null contentDescription on Android. Only a piece that says something the words do not gets a short alt, from the `art` messages in the reader's language. Today that is only the landing hero.

**Sizes**

| Step | Phone | 640 px and up | Android | Use |
|---|---|---|---|---|
| spot | 80 px | 96 px | 72 dp | beside one line: an all-clear row, the evidence card, the lender record |
| empty | 168 px | 208 px | 160 dp | empty states, the confirm page after OK, the Weigh result once locked |
| moment | 224 px | 288 px | 220 dp | Android errors |
| hero | full width, up to 520 px, under the live card | the right half from 1024 px, 420 to 620 px wide by the screen's height | 82% of the width, up to 300 dp | Android sign-in |

**Which piece**

| Piece | Where |
|---|---|
| hero-scale | Android sign-in |
| scale-rest | Board with no karigars yet, Android home with no weighings yet |
| pouches | No lots (web and Android) |
| slips | Otto AI with nothing to approve (web) |
| chai | Nothing needs you (board), Needs you all clear (Android), bench and a karigar's account with nothing waiting |
| stools | People with no one yet (Android) |
| handover | Confirm page after OK, Weigh result once locked (Android) |
| bead | A link that does not work |
| touchstone | Lot evidence download, the lender's record |

**Motion.** Fade in and rise 10 px over 280 ms, ease out. Off for prefers-reduced-motion on the web, and when the phone has animations off on Android. Art never loops or moves after it lands.

## Copy
- Plain words, short sentences, sentence case. No em dashes, no double hyphens.
- Name things the way the trade does: "Gold out", "Given", "Back", "Scrap", "Due", "Settled".
- Numbers do not change with language. Non-English text is a draft until a native speaker checks it.
