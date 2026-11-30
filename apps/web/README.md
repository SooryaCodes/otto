# Otto web (`@otto/web`)

The web side of Otto: the karigar's account and confirm link, the bench tablet, the owner's board, lot replay and Otto AI approvals, the lender view, the accuracy page and the sample workshop. Next.js 16 (App Router), TypeScript, Tailwind 4, shadcn/ui (Radix), next-intl.

The spec is `docs/engineering/WEB-SPEC.md`; the API contract is `docs/engineering/API.md`. The web holds no rules: it shows what the API returns. `@otto/domain` is used only for display helpers (`formatRupees`), for re-checking the hash chain in the browser (`eventHash`) and for the landing page's "Try the Checker" (`checkWeighing`).

## Run

From the repo root:

```sh
pnpm install
pnpm --filter @otto/domain build          # the web imports its built output

# Sample data, no API needed
OTTO_FAKE_API=1 pnpm --filter @otto/web dev      # http://localhost:3001

# Against the API (apps/api on port 4000)
NEXT_PUBLIC_API_URL=http://localhost:4000/v1 pnpm --filter @otto/web dev
```

Checks:

```sh
OTTO_FAKE_API=1 pnpm --filter @otto/web build
pnpm --filter @otto/web typecheck     # next typegen, then tsc
pnpm --filter @otto/web lint
```

The dev server runs on port 3001 because the API's `PUBLIC_WEB_URL` points there (and 3000 is often taken).

## Environment

| Variable | Where | What |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | server and client | API base. `/v1` is added if missing. Default `http://localhost:4000`. |
| `OTTO_FAKE_API` | server | `1` switches to fixtures mode (sample data, in memory). |
| `OTTO_BENCH_WORKSHOP_ID` | server | Optional. The workshop a bench tablet belongs to when nobody is signed in on it. |
| `OTTO_SAMPLE_ACCOUNT_PATH`, `OTTO_SAMPLE_CONFIRM_PATH`, `OTTO_SAMPLE_RECORD_PATH` | server | Optional overrides. Without them the landing and demo pages use fixtures tokens in fixtures mode, and signed links from the API's `GET /demo/links` otherwise. |

Copy `.env.example` to `.env.local` to set them.

## Fixtures mode

`OTTO_FAKE_API=1` swaps the HTTP client for `src/lib/api/fixtures.ts`, a stand-in for the API with a sample workshop: karigars Biswajit (Bengali), Manoj, Shafeeq, Ravi (Malayalam), Selvam (Tamil), Ramesh (Hindi), the shop Ruby Jewellers, and lots such as a 22K bridal necklace of 62.000 g. Phones are `+9110000000xx` placeholders. Every name and number is made up.

The fixtures play the API's part, so they use `@otto/domain` (ledger, loss, `appendEvent`) to keep numbers consistent and to build hash chains that verify. The store lives in memory for the life of the server process; "Start over" on `/demo` resets it.

Useful sample links in fixtures mode:

| Page | Link |
|---|---|
| Sample workshop and board | `/demo`, `/board` |
| Lot with replay and the one-gram tamper check | `/lots/lot-17` |
| Otto AI approvals | `/approvals` |
| Karigar account (Malayalam, with a settlement) | `/a?t=demo-manoj` |
| Karigar account (Bengali) | `/a?t=demo-biswajit` |
| Confirm link | `/c/demo-w120` |
| Bench tablet (PIN 1234 for everyone) | `/bench` |
| Lender view, valid and ended | `/records/demo-record-biswajit`, `/records/demo-record-ended` |

Owner pages need a session in real mode (`/login`, or `/demo` which signs in through `POST /demo/session`). In fixtures mode the sample owner is always signed in.

## Structure

```
src/
  app/
    page.tsx                 landing page: the promise, the live Checker, pricing (pieces in components/landing)
    opengraph-image.tsx      share card (next/og); also twitter-image, sitemap.ts, robots.ts, icon.png
    (owner)/                 board, lots/[id], approvals, demo (shared top bar and demo strip)
    a/                       karigar account (?t=, ?lang=)
    c/[token]/               confirm one weighing
    bench/                   names, PIN pad, waiting weighings
    records/[token]/         lender view (simulated lender connection)
    accuracy/                scale-reading accuracy (from src/data/accuracy.json)
    login/                   phone and password
    sample-photo/            drawn stand-in photos for fixtures
    actions.ts               server actions (forms work without JavaScript)
  components/
    landing/                 landing sections and fragments; plain CSS with an lp- prefix (CSS modules do not run here)
    otto/                    Otto pieces: Grams, Money, Simulated, Replay, BenchPin, BoardView...
    ui/                      shadcn/ui
  i18n/                      locales, next-intl request config, translators
  messages/                  en, ml, bn, hi, ta
  lib/
    api/                     types.ts, client.ts (HTTP), fixtures.ts, index.ts (picks one)
    session.ts, demo.ts, format.ts, labels.ts, load.ts, accuracy.ts
  data/accuracy.json         eval summary (counts only), empty until a real run
docs/screenshots/            screenshots taken in fixtures mode
```

## Languages

`en`, `ml`, `bn`, `hi`, `ta` for the karigar, confirm and bench pages (owner pages are English). The karigar's own language is the default; `?lang=` switches it. Non-English text shows the English line under headings and on main buttons. Every non-English file carries a `_note`: these are drafts that need a native speaker's review before real users see them.

## Notes for whoever works on this next

- Next.js 16.4 differs from older versions. Read `node_modules/next/dist/docs/` before changing framework code. Cache Components is off on purpose (see `next.config.ts`).
- Types follow `API.md`. Where the running API already returns a more specific shape (confirm view, account entries, confirmations, lot loss, board alerts, bench waiting), the type follows the running API and says so in a comment.
- Anything simulated carries a visible "Simulated" label.
