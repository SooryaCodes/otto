# 0003. NestJS API, PostgreSQL, Drizzle

Date: 2026-11-30. Status: accepted.

## Context
The backend handles webhooks, delayed jobs (reminders), PDF rendering, an agent's tools and a ledger that must never lose or bend a number.

## Decision
- NestJS (v12, ESM) as a separate, long-running service.
- PostgreSQL: transactions, constraints, exact integers; a document store adds nothing here.
- Drizzle ORM with drizzle-kit migrations. Prisma's current latest tag is a release candidate, and Drizzle needs no engine binary.
- BullMQ on Redis for delayed and retried jobs.
- Swagger/OpenAPI generated from the controllers; the same spec feeds Lyzr's custom tools and the app clients.

## Consequences
Hosting on Railway (API, Redis) and Supabase (Postgres, storage); not on serverless functions.
