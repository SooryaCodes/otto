# Mobile app spec (Android now, iOS later)

The owner's app. Same screens on any platform. All rules are in the API; the app shows data, takes photos, reads the display on the device and queues work offline. API contract: `API.md`.

Users: the owner, counter staff, the delivery person. Karigars do **not** use this app (they use WhatsApp and web links).

## Look

- Light theme: background `#F7F4EE`, text `#22170C`, gold `#7A5A16`, accent `#B8902F`, cards `#FCFAF6` and `#EEE8DD`, dark `#1C130A`. One hue family, no gradients.
- Type: system font for text; monospaced digits for every weight and amount.
- Weights always show three decimals and a unit: `62.000 g`.
- Big touch targets (at least 48 dp). Works one-handed. Works on a 5-inch entry-level phone.
- Every string comes from translation files (`en`, `ml`, `hi`, `bn`, `ta`); numbers never change with language.

## Screens

### 1. Sign in
Phone and password. Server URL setting behind a long-press on the logo (for local testing).

### 2. Home
- Top: workshop name, sync status (all sent / N waiting / offline).
- Cards: gold out (pure), open lots, lots at risk, **Needs you** (count of pending Otto AI drafts).
- Primary button: **Weigh**.
- List: lots at risk first, then recent weighings with status chips (pending, locked, blocked, disputed).

### 3. Parties
List of karigars, shops and specialists with what each holds (pure gold). Add a party: name, type, language, WhatsApp number, terms (wastage %, labour rate per gram, payment days, who hallmarks, usual scale gap, purity). Under 18: a guardian's name and own number; a 400 `GUARDIAN_NEEDED` shows each of `details.problems` under its field, in the user's language. The privacy notice: **Show the notice** opens `GET /notice?lang=` in the person's language, and **I showed this notice** sends `noticeShown: { channel: 'in_person' }`. A person whose notice is still needed has the same card on their page, which records it with `POST /parties/:id/notice`.

### 4. Lots
- List with filters (open, at risk, closed).
- New lot: karigar, item, metal, purity (22K default), occasion date or due date. If an occasion date is given, show the plan the API returns (fitting, hallmarking, due from karigar).
- Lot detail: issued, returned, scrap, loss against terms, risk, every weighing with photo and status, and a **History** tab (events with the chain check result, said as "The workshop's record checks out: 19 entries, 5 of them for this lot").
- The lot's disputes, open and closed, as a card under the steps (hidden when there are none). Each row opens the dispute.

### 5. Weigh (the core)
1. Choose lot and step: give (issue), take back (return piece, then scrap), deliver, metal in.
2. Camera with a guide frame over the display. Live on-device reading shown under the frame (ML Kit text recognition).
3. Capture: freeze the photo; compute SHA-256 of the JPEG bytes; record capture time; keep the raw on-device text.
4. Upload `POST /weighings` (or queue if offline; show "Will send when online").
5. Result:
   - **Passed:** big weight `62.000 g`, "Sent to Ravi for his OK", the two readings side by side.
   - **Blocked:** the reason in plain words (for example "The two readings disagree: 62.000 and 68.000. Retake the photo.") and a **Retake** button.
   - **Warning:** shown but allowed (for example the other scale differs more than usual).
6. Status updates live: pending, then locked when the karigar taps OK, or disputed.

### 6. Needs you (approval queue)
Otto AI drafts, newest first: reminders, re-plans, settlements, challans, labour bills, payment matches, alerts. Each card: title, the draft text or document preview, why Otto AI suggested it, which model, and **Approve**, **Edit**, **Reject**. Nothing is sent until approved. Then payments against a settlement he has not confirmed (still owed until he does), money waiting for the karigar's OK, the open disputes (each row opens its dispute; **See all** opens the list), items that resolved on their own (folded, each with its reason), and complaints with their 90-day clock; a complaint that came as a voice note plays in the answer sheet (play and pause, a gold bar, the time), with what Otto heard under it.

### 6a. Disputes
`GET /disputes`. Open first, then closed. Each row: the person, the weight as read (or the touch, for a touch dispute) and the lot, and where it stands as a dot and a word: the step for an open one ("Third scale", "Assay"), and for a closed one what became of the agreed weight ("Waiting for his OK", "Locked, both OK", "He said Problem again"). Empty: "No disputes. When a karigar says Problem, it shows here." Reached from Needs you and from a lot.

### 6b. Dispute
`GET /disputes/:id`. Shows only what the API sends; the app never works out the ladder.
- **The reading:** the scale photo, the weight as read at figure size, the touch (for a touch dispute, against the touch given), the usual gap both accept, and the weighing's status. Both readings behind "Details".
- **What both agreed** (once closed): the agreed weight (or touch) with its status, the outcome in quotes, and "The reading stays as it was. Only this one counts, once he says OK." Closed with nothing agreed: says so.
- **What each side said:** one row per side, "Owner said OK", "Manoj said Problem", with his note, how (WhatsApp, link, bench, voice) and when.
- **Steps:** the dispute's ladder as a simple vertical sequence (`ladder`, then Closed): passed steps with a green dot, the current one gold with "Now", the rest grey; under each passed step its note, who and when; the assay step names its centre and shows the assay touch; a step jumped over says "Skipped".
- **Actions:** the one primary from `actions.primary`, pinned at the foot: **Move to {next step}**, **Write the assay touch** or **Close with what both agree**; the other allowed actions as text buttons under it. Each opens a confirmation with its fields: moving on needs what happened (and the centre both named when it goes for assay; the step can be changed among `actions.advance`); the assay needs the touch from the certificate; closing needs what was decided and takes an agreed weight (weight dispute) or touch (touch dispute, filled with the assay result). Errors (`BAD_STAGE`, `ASSAY_CENTRE`, `NOT_AT_ASSAY`, `CLOSED`, `AGREED_WEIGHT_NEEDED`, `STONES_EXCEED_GROSS`, `BAD_TOUCH`) show in place, in the owner's language. Online only.
- **Open the lot** at the foot of the list.

### 7. Settings
Language, workshop details, scale profile (2 or 3 decimals, capacity), today's rate (read only, labelled from the purity it was saved for: 24K for 999, 22K for 916), sign out.

## Offline

- Every weighing gets a `clientId` (UUID) on the phone. Photos and data are stored locally and sent in order when online. Retries are safe: the API returns the first result for a repeated `clientId`.
- Lists are cached and shown with "last updated" time.

## On-device reading

- Android: ML Kit text recognition (Latin), run on the captured frame cropped to the guide.
- iOS (later): Apple Vision `VNRecognizeTextRequest`, same crop.
- The app sends the raw text; it does not decide. The API's Checker decides.
