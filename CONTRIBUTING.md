# Contributing

## Branches and commits
- Work on a branch, never straight on `main`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(api): ...`, `fix(web): ...`, `test(domain): ...`, `docs: ...`, `chore: ...`. Scopes: `api`, `web`, `android`, `domain`, `eval`, `docs`, `infra`.
- One logical change per commit. Every commit that changes behaviour also updates `CHANGELOG.md` under Unreleased.

## Before you commit
1. `pnpm -r test` passes.
2. `pnpm -r lint` and `pnpm -r typecheck` pass.
3. Search the staged diff for anything personal: `git diff --cached | grep -nE '[6-9][0-9]{9}'` must find nothing except placeholders.

## Privacy rules (hard)
- No real names, phone numbers, GSTINs, PANs, bills or photos of people in the repo, seed data, fixtures, tests or commit messages.
- Use placeholders such as `+911000000000` and sample names (Ravi, Biswajit, Ruby Jewellers).
- Real workshop data lives only in the production database, with consent.
- Scale photos used for accuracy tests stay in `eval/data/`, which is ignored. Only result summaries are committed.

## Rules the code must keep
- **Models propose, code decides, people approve.** A model never writes a stored number, never sends a message and never moves money on its own.
- Every weight is a string with exactly three decimals at the edges and an integer of milligrams inside. No floating point for gold.
- Every state change writes an event, and every event carries the hash of the one before it.
- Anything simulated (bank feed, GST portals, lender) is labelled as simulated in the API response and the UI.

## Docs to keep current
- `CHANGELOG.md`: every user-visible change.
- `docs/engineering/ARCHITECTURE.md`: when a module, service or data flow changes.
- `docs/engineering/adr/`: a new record for every decision that is hard to reverse.
- `docs/engineering/LEARNINGS.md`: anything that cost more than an hour to find out.
