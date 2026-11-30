# Development

## Needs
- Node 24 or newer (the NestJS CLI needs 22.22.3+, 24.15+ or 26+), pnpm 9.12
- PostgreSQL 17 or newer
- Chrome or Chromium is downloaded by Puppeteer on install (for PDFs)
- Android: Android Studio, JDK 17, an emulator or a phone (see `apps/android/README.md`)

## First run
```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # simulated drivers by default; no keys needed
createdb otto && createdb otto_test           # or: pnpm db:up (docker compose)
pnpm --filter @otto/domain build
pnpm --filter @otto/api build
pnpm --filter @otto/api db:migrate
cd apps/api && node --env-file=.env dist/main.js
```
- API: http://localhost:4000/v1 (OpenAPI UI at http://localhost:4000/docs)
- Sample workshop (placeholder data): `POST /v1/demo/reset`, then `POST /v1/demo/session` for an owner token. Set `DEMO_ENABLED=true`.
- Web: `pnpm --filter @otto/web dev` on http://localhost:3001 (see `apps/web/README.md`).

## Tests
```bash
pnpm --filter @otto/domain test        # rules: weights, Checker, hash chain, ledger, papers, planner
pnpm --filter @otto/api test:e2e       # API against a real Postgres (otto_test)
pnpm -r typecheck
```

## Switching on real services
Each driver is independent (`apps/api/.env`):

| Service | Set | Docs |
|---|---|---|
| Cloud scale reading | `VISION_DRIVER=openai`, `OPENAI_API_KEY`, `OPENAI_VISION_MODEL` | |
| WhatsApp | `MESSAGING_DRIVER=whatsapp` and the `WHATSAPP_*` values | `WHATSAPP.md` |
| Otto AI on Lyzr | `AGENT_DRIVER=lyzr`, `LYZR_API_KEY`, `LYZR_AGENT_ID` | `OTTO-AI.md` |
| Files on Supabase | `STORAGE_DRIVER=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | |

`GET /v1/health` shows which drivers are real and which are simulated.

## Deploy
- **API** on Railway: `apps/api/railway.json` builds `apps/api/Dockerfile` from the repo root; migrations run on start. Set the environment from `.env.example`.
- **Database and files** on Supabase: use its Postgres connection string as `DATABASE_URL`, and a private bucket for `SUPABASE_BUCKET`.
- **Web** on Vercel: root directory `apps/web`, `NEXT_PUBLIC_API_URL` set to the API's public URL.
- **Android**: a release APK attached to a GitHub Release.

## Conventions
See `CONTRIBUTING.md`: conventional commits, changelog on every change, no personal data anywhere, integers for gold and money.
