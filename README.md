<h1 align="center">Otto</h1>

<p align="center"><b>Every gram of gold, signed by both sides.</b><br>A ledger for gold job work in India, for the jeweller, the workshop and the karigar.</p>

It is 9 PM in a Thrissur workshop. Biswajit, a karigar from Bengal, has 124.300 g of a jeweller's gold on his bench and a bridal necklace due in ten days. The only record of that gold is a line in the jeweller's notebook. If the numbers ever disagree, it is his word against theirs, and he is the one with less power.

Otto turns that line into a weighing both sides signed. The owner photographs the scale, the phone and a cloud model must read the same weight, the karigar says OK in his own language, and the entry locks in a hash chain that nobody can change alone. *(Every name and number in this repo is a sample placeholder.)*

<p align="center">
  <a href="https://otto.zevora.io"><b>Open the live sample workshop</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/SooryaCodes/otto/releases/latest"><b>Download the Android app</b></a>
  &nbsp;·&nbsp;
  <a href="https://otto.zevora.io/accuracy">How we test</a>
</p>

![Otto on the owner's Android phone, the workshop board on the web, and the karigar's confirm page in Malayalam](docs/images/hero.jpg)

The website opens on a sample workshop with no sign-up. The Android demo build (`otto-0.1.0-demo.apk`, about 28 MB) installs next to the real app: tap **Use the sample workshop** and it works on the same live sample.

## One weighing, on the real app

![Step 1, weigh: pick the lot and photograph the scale. Step 2, check: the phone read and the cloud read agree. Step 3, his OK: the karigar checks the weight in Malayalam and taps OK](docs/images/flow-weigh-check-ok.jpg)

![Step 4, locked: the workshop's record checks out, every step hashed with the one before. Step 5, settle: labour on confirmed returns, less only money he signed for. Step 6, papers: a delivery challan drafted from signed entries](docs/images/flow-locked-settle-papers.jpg)

Screens from the Android app and the web app on a phone, in the live sample workshop.

## How it works

![One weighing: a photo, two independent readings, the Checker in plain code, the karigar's OK, then locked in a hash chain. A failed check blocks it; a Problem opens a dispute](docs/images/weighing-flow.png)

1. **Photograph the scale.** The phone reads the display on the device, and a cloud vision model reads the same photo.
2. **Plain code checks it.** Both readings agree to the last digit, the format is right, the photo is fresh and not reused, the steps are in order, and the gap between two scales is within what both agreed. No model can override it.
3. **The other side confirms** in their own language: one tap on WhatsApp (a voice reply is read back for the tap), a PIN at the workshop bench, or a link. Nothing to install.
4. **Locked.** Nobody can change it alone. A correction is a new entry both sides sign.

From those signed entries the jeweller sees every karigar on one board, the karigar sees his own account in his language, settlements are drafted for both to approve, papers are drafted to the paisa, and the karigar's signed history becomes **his own record**, shared with a lender only with his consent and only until a date he sets.

## What is live, and what is simulated

| Part | At [otto.zevora.io](https://otto.zevora.io) |
| - | - |
| The cloud reading of the scale (OpenAI `gpt-4.1-mini`) | Live |
| Voice: Sarvam speech to text for replies, and spoken receipts | Live |
| The Checker, the ledger, the hash chain, settlements and papers | Live, all in plain code |
| Website on Vercel, API on Railway, Postgres and file storage on Supabase | Live |
| Android demo build ([v0.1.0](https://github.com/SooryaCodes/otto/releases/latest)) | Live, signed in to the same sample workshop |
| WhatsApp sending | Simulated. The karigar's OK is a button on the sample workshop page. The templates are not registered with Meta yet. |
| Otto AI on Lyzr | Simulated, and labelled where it appears |
| The bank feed, the GST, e-way and IRN portals, and the lender connection | Simulated, and labelled where they appear |

Translations are drafts until native speakers from the trade check them. Legal texts are drafts until a lawyer checks them.

**What we have measured so far**, both on test inputs, not real workshop data:

- **0 false OKs in 50 test replies in 5 languages.** No reply that was not an OK was read as one. The replies were written by our team.
- **8 of 8 generated scale photos read right.** These are generated test images, not photos from a real workshop, so they say nothing yet about accuracy in the field.

Method and results: [How we test](https://otto.zevora.io/accuracy) and [eval/README.md](eval/README.md).

## Architecture

![Android app and the Next.js web on Vercel call the NestJS API on Railway with Redis. The API holds the Checker and ledger rules, the hash-chained log, the send policy and the papers, keeps data in Postgres and storage on Supabase, and calls OpenAI vision and Sarvam voice (live), WhatsApp Cloud API and Otto AI on Lyzr (simulated)](docs/images/architecture.png)

- **Models propose, code decides, people approve.** Models read displays, understand replies and draft text. Code computes every number and decides whether a weighing goes forward. A person approves anything that leaves the system or moves money.
- **Integers only.** Weights are integer milligrams, money is integer paise.
- **Locked means locked.** Database triggers refuse any change to a locked weighing, money entry or signature.
- **One hash chain.** Every change is an event whose hash covers its payload and the hash before it, so any order replays and verifies.
- **Thin apps.** All rules live in the API and `packages/domain`, so a new platform never re-implements them.

Diagram sources: [architecture.svg](docs/images/architecture.svg), [weighing-flow.svg](docs/images/weighing-flow.svg). Full design: [ARCHITECTURE.md](docs/engineering/ARCHITECTURE.md).

## We live this problem

Our family runs a gold and silver job-work unit in Kerala: 15 to 20 karigars at our benches, plus outside specialists, making ornaments for big jewellery shops. From our field interview with its founder, who worked as a karigar for years before starting the unit, so he has stood on both sides of the scale (paraphrased and translated from Malayalam):

- "We use our own gold. The shop gives back exactly the same weight, nothing extra."
- "There is no wastage deal. What is lost in making is our loss, at most half a gram in 100."
- "We are paid labour only, ₹350 a gram, by bank, and the shop cuts 1% TDS."
- "The gold comes back in about a week. The money takes about two."
- "Every delivery needs a challan and a labour bill, or a sale bill. Who hallmarks decides which."
- "We also give gold and orders to independent specialists, like chain makers."

Published research agrees: wastage is the karigar's wage (IIMA and XLRI, 2023, 123 karigars); new karigars are trusted with only 100 to 250 g; about 8.1 kg of gold vanished with karigars in 8 Mumbai-area cases in two years with no written record (Free Press Journal); and no jewellery software lets a karigar see his own balance or confirm a weight.

All ten statements, ten research findings, and what each one changed: [docs/FIELD-INTERVIEW.md](docs/FIELD-INTERVIEW.md).

## Otto AI, the agent crew

Otto AI is not a chatbot. One orchestrator holds a goal for every open order (*delivered on time, settled by both sides, papers filed, nobody owed*) and nine specialists do the work.

| Agent | Job | Model or code |
| - | - | - |
| Reader | Reads the scale, order sheets, receipts, old notebook pages | Vision model |
| Checker | Format, order, fresh photo, scale gap, totals | Plain code only |
| Messenger | Asks each side to confirm, by text or voice, in 11 languages | Speech models |
| Planner | Works back from the wedding date; spots a late piece early; proposes re-plans | Model and date solver |
| Settler | Drafts settlements: fine gold, wastage against terms, labour, TDS | Code does the sums |
| Papers | Challan, labour bill, sale bill with HUIDs, job-work register, ITC-04 | Code and templates |
| Payments | Matches money to bills after TDS; late pay shows on both sides | Code |
| Watcher | Spots drift (wastage, limits, gold away near one year) and asks, never accuses | Code and anomaly scores |
| Record keeper | Builds the karigar's record; shares it only with his consent | Code |

Otto AI asks a person before money moves, a bill goes out, a date changes for someone else, a record is shared, or a dispute closes. Every step is written to one log, so any order replays from the first gram to the last rupee. Full design: [docs/AGENT-DESIGN.md](docs/AGENT-DESIGN.md).

| | |
| - | - |
| ![Otto AI's desk](screens/5-otto-agent/01-AgentDesk.png) | ![Needs you](screens/5-otto-agent/02-NeedsYou.png) |

## Fair when it is hard

| A jeweller who never signs | Numbers that do not agree | Where every gram went |
| - | - | - |
| ![His own entry stays, marked one-sided](screens/1-handover/10-KarigarLog.png) | ![Third scale, then a neutral person both named](screens/1-handover/11-DisputeResolve.png) | ![Piece, scrap and loss, to the milligram](screens/1-handover/12-ScrapReturn.png) |
| The karigar logs it himself with both photos; it stays in his record as one-sided until they confirm. | The usual scale gap first, then a third scale both named, then a neutral person. Every weighing is kept. | Scrap is weighed back with the piece; the refiner's recovery is credited to him. |

## What is built

**Weighing and proof**
- A scale photo read on the phone and in the cloud; the Checker accepts it only when both readings agree.
- The other side confirms by a WhatsApp tap, a link or a bench PIN. A voice reply is read back and only a tap locks.
- Touch on every weighing, with a photo of the testing slip; fine gold is worked out at each weighing's own touch.
- Stone-set, kundan and enamel work: stones in grams or carats, gross and net kept.
- Gold and silver are separate accounts.
- A hash-chained log with a live replay, and an evidence file and PDF per lot or per karigar whose SHA-256 anyone can recompute.

**Owner**
- The board, lots, people, and Otto AI drafts to approve.
- Settlements both sides approve, taking off only the advances and part payments the karigar signed for.
- Disputes: the usual scale gap, a third scale, melt and fire assay for touch, then a neutral person.
- A WhatsApp number change waits for the karigar's tap from his old number or his bench PIN.
- The Planner uses each hallmarking centre's measured turnaround and the karigar's away dates.
- Papers: delivery challan, labour bill, sale bill with HUIDs, the Kerala e-way check with Part A, gold held and entrusted, ITC-04 and Tally exports, each marked for a CA's check.

**Karigar**
- His account in five languages: gold and silver he holds, money he got, settlements to approve.
- His away dates, receipts as voice notes if he wants them, and complaints with a 90-day clock.
- His record shared until a date he sets and stopped in one tap, and a copy of his data.

**Trust**
- A privacy notice read before his first OK, a guardian's OK for a helper under 18, and a WhatsApp opt-in kept with the exact words shown: [PRIVACY.md](docs/engineering/PRIVACY.md) and [BREACH-RUNBOOK.md](docs/engineering/BREACH-RUNBOOK.md), both drafts for a lawyer.
- Messages follow one policy: free-form inside WhatsApp's 24-hour window, otherwise templates only to numbers that opted in. A cost meter per lot and per month.

**Apps**
- Web: the owner's pages, the karigar's account, the confirm, bench, guardian and lender pages, and the landing page.
- Android: the owner's app, with an offline queue and an on-device reading. The demo build ([download](https://github.com/SooryaCodes/otto/releases/latest), or `./gradlew :app:assembleDemo`) signs in to the live sample workshop.
- One design for both ([DESIGN.md](docs/engineering/DESIGN.md)), audited screen by screen ([web](docs/engineering/DESIGN-AUDIT.md), [Android](docs/engineering/DESIGN-AUDIT-ANDROID.md)), with ten painted illustrations ([ART.md](docs/engineering/ART.md)).

## Every party, any phone

Jewellers and counter staff, karigars and their helpers, head karigars, workshops like ours, customers with occasion dates, refiners, hallmarking centres, the CA, lenders and assisted kiosks each get their own way in: the app, bench mode at the workshop scale, WhatsApp, or a link. It fits a solo karigar at home and a national chain alike. Details: [docs/PRODUCT.md](docs/PRODUCT.md).

Voice first in 11 languages · one tap or a PIN for low literacy · WhatsApp or a link on an entry-level Android phone · photos wait offline and sync later · an assisted path at a kiosk for people without smartphones · consent that expires.

## Screen designs and sample papers

The product on one page: [assets/overview.png](assets/overview.png). The designed walkthrough, 22 pages of device mockups and bentos: [screens/screen-designs.pdf](screens/screen-designs.pdf) (each page also as an image in [screens/showcase](screens/showcase)). All 47 screens on their own, grouped by who uses them, in [screens/](screens/).

| Folder | Screens |
| - | - |
| [1-handover](screens/1-handover) | Weighing, confirming, bench mode, take-back, disputes and the way out, rejections, his own one-sided entries, scrap weighed back |
| [2-workshop-owner](screens/2-workshop-owner) | Set-up, orders, splitting work, deliveries, papers, payments, approvals |
| [3-jeweller](screens/3-jeweller) | Board of every karigar, a wedding order at risk, settlements, job-work register |
| [4-karigar](screens/4-karigar) | His own account in four languages, his record, a head karigar's two sides |
| [5-otto-agent](screens/5-otto-agent) | Otto AI's desk, what needs you, one order's full history |
| [6-customer-refiner-bank-cafe](screens/6-customer-refiner-bank-cafe) | Customer updates, refiner batch, bank view with consent, assisted kiosk |
| [7-overview-boards](screens/7-overview-boards) | Everyone on one record, every size and model, every language, field research |

Sample papers, drafted from signed entries with every number computed in code: [delivery challan](papers/lot19-delivery-challan.pdf), [labour bill](papers/lot19-labour-bill.pdf), [sale bill](papers/tax-invoice-sale.pdf), [monthly statement](papers/statement.pdf). Compliance papers (evidence PDFs, e-way Part A, gold held, ITC-04, Tally vouchers, a hallmarked sale bill): [papers/compliance](papers/compliance). All names, GSTINs and phone numbers are placeholders.

## What we will measure next

| Measure | Target |
| - | - |
| Scale readings right on real photos from our workshop | 98% or more |
| Wrong readings reaching anyone who signs | 0 |
| Voice replies understood in Malayalam, Bengali, Hindi, Tamil | 90% or more |
| Real lots tracked live in our workshop | grams, confirmations, papers, disputes |

## Run it

```
apps/api        NestJS API, PostgreSQL (Drizzle)
apps/web        Next.js web
apps/android    Kotlin and Compose app
packages/domain the rules, shared: Checker, hash chain, ledger, papers, planner
```

Every external service has a simulated driver, so it runs on your machine with no keys. First run, tests, switching on real services and deployment: [docs/engineering/DEVELOPMENT.md](docs/engineering/DEVELOPMENT.md).

## Docs

- Product: [PRODUCT.md](docs/PRODUCT.md) · [AGENT-DESIGN.md](docs/AGENT-DESIGN.md) · [FIELD-INTERVIEW.md](docs/FIELD-INTERVIEW.md)
- Engineering: [ARCHITECTURE.md](docs/engineering/ARCHITECTURE.md) · [API.md](docs/engineering/API.md) · [WHATSAPP.md](docs/engineering/WHATSAPP.md) · [OTTO-AI.md](docs/engineering/OTTO-AI.md) · [DEVELOPMENT.md](docs/engineering/DEVELOPMENT.md) · [decision records](docs/engineering/adr) · [CHANGELOG.md](CHANGELOG.md)
- Design: [DESIGN.md](docs/engineering/DESIGN.md) · [web audit](docs/engineering/DESIGN-AUDIT.md) · [Android audit](docs/engineering/DESIGN-AUDIT-ANDROID.md) · [ART.md](docs/engineering/ART.md)
- Trust: [PRIVACY.md](docs/engineering/PRIVACY.md) · [BREACH-RUNBOOK.md](docs/engineering/BREACH-RUNBOOK.md)
- Research: [Every party in gold job work](docs/research/RESEARCH-PARTIES.md) · [Rules and credit](docs/research/RESEARCH-RULES-CREDIT.md) · [What to improve next](docs/research/IMPROVEMENTS.md)
- Sources: NCAER for GJEPC, Cluster Mapping Study (2020) · IIMA and XLRI (2023) · Free Press Journal (2024 to 2026) · Kerala Trade Circular 1/2025 · CGST Act s.143 · RBI gold metal loans (2026) · PM Vishwakarma.

## Team

**Zevora Labs**

- Soorya Krishna P R
- Jyothis Mariya Joy
- Bharath Krishna A B
- Navami Jith
