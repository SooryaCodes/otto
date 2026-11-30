# 0006. External services behind adapters, simulated ones labelled

Date: 2026-11-30. Status: accepted.

## Context
Some services need accounts we may not have on day one (WhatsApp, OpenAI, Lyzr, Sarvam), and some cannot be connected at all in this version (bank feed, GST and e-way portals, lenders).

## Decision
Each external service sits behind an adapter interface with a real and a simulated implementation, chosen by configuration. Anything simulated is labelled `simulated: true` in API responses and shown as simulated in every screen.

## Consequences
Development and demos work without every key. Nothing simulated can be mistaken for real.
