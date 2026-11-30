# 0007. A scheduler before a queue

Date: 2026-11-30. Status: accepted. Changes part of 0003.

## Context
0003 planned BullMQ on Redis for delayed jobs. The only delayed work so far is the reminder ladder and Otto AI's runs, both of which can be found from the database at any time (a pending weighing's age, a lot's due date).

## Decision
Use `@nestjs/schedule` to run Otto AI every 15 minutes. Each run reads the state from Postgres and acts idempotently (each draft and reminder rung carries a key and is never repeated). No Redis is needed.

## Consequences
One less service to host. Reminders can be up to 15 minutes late, which is fine for a 2-hour rung. If we later need many workers or exact timing, BullMQ can be added behind the same runner.
