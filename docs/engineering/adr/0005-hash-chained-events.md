# 0005. Hash-chained event log

Date: 2026-11-30. Status: accepted.

## Context
Both sides must trust the record. A row that an admin can quietly edit is not enough.

## Decision
Every state change is an event. Its hash is SHA-256 over canonical JSON (RFC 8785) of the previous hash, a sequence number and the payload. Events are append-only; a verify endpoint recomputes the chain.

## Consequences
Corrections are new events. Any change to a past event is detectable and reported with its sequence number.
