# ADR-0001: Local-first

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

Form City reads results that already exist: CSV, Excel, pasted cells. These files often hold personal answers from real people. A server that stores raw rows adds privacy risk, cost, and accounts. The product needs none of this to show a city.

## Decision

1. The browser parses files, computes aggregates, generates the city, and renders it. Heavy steps run in Web Workers.
2. Raw rows stay on the owner's device (IndexedDB). They never go to a server by default.
3. A server stores only a **published snapshot**: `Aggregates` + `CityConfig` + theme ID. A viewer regenerates the city locally.
4. `packages/core` and `packages/city` are pure TypeScript with no DOM, so they run in Node tests and in Workers.
5. Publishing raw rows needs a separate, explicit choice that does not exist in v1.

## Consequences

- Good: small privacy surface, no accounts for the first share release, cheap hosting, easy offline use.
- Good: the pipeline stages are pure functions. We can snapshot-test every stage.
- Cost: a clear browser limit on file size. Plan section 7.4 sets the budget at 10,000 rows in under 3 seconds.
- Cost: a lost device means lost raw data. The `.formcity` export file is the backup.
- Cost: the AI text feature sends text to a provider. It must stay opt-in per question (plan section 10).

## Alternatives rejected

- **Server-side parsing and storage.** Adds a raw-data store, accounts, and a larger breach risk.
- **Hybrid with raw sync.** Same risk, more code. Revisit only if users ask for team projects.

## Rollback

Not applicable. This ADR sets the direction. A change needs a new ADR.
