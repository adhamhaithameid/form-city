> Parked on 2026-12-18. The share engine lives on the `production` branch. See docs/history/cloudflare-sharing.md.

# ADR-0007: Snapshots in D1, not R2

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-17 |
| Supersedes | The R2 part of ADR-0003. The R2 parts of ADR-0006 (unique key, R2 cleanup). |

## Context

R2 needs a payment card, even for the free tier. The owner wants the service free forever and far from every limit. A snapshot is small JSON. D1 can hold it.

## Decision

Store each snapshot as text in the `body` column of `city_versions`. Remove the R2 binding.

- **Size cap.** A snapshot is at most 1,500,000 bytes. The D1 row limit is 2,000,000 bytes.
- **Atomic writes.** Create, update, prune, and delete each run as one `DB.batch`. One batch is one transaction. No orphan objects can exist, so no cleanup code remains.
- **Daily create cap.** The global cap is 500 creates per UTC day. The per-client caps stay.
- **Storage guard.** The table `counters` has a row `stored_bytes`. Each batch updates it. A create reads that one row. It answers `503 storage_full` when the total is above 3,000,000,000 bytes (60% of 5 GB).
- **Edge cache.** `GET` reads one small D1 row first (version, hash, removed or not). It then reads the body from the Cache API, keyed by share id and version. On a miss, it reads the body from D1 and stores it. A take-down or an update shows at once, because the D1 row is checked first and the version is in the key. The cache does not work on `workers.dev`. There the Worker reads D1 every time. That still fits the limits.
- **ETag.** The ETag stays the sha256 of the body. An unchanged city answers 304.

## Limits (checked in the Cloudflare docs on 2026-12-17)

| Limit (free plan) | Value | Our worst case | Share used |
| --- | --- | --- | --- |
| D1 rows written per day | 100,000 | 500 creates x 6 rows = 3,000 | 3% |
| D1 rows read per day | 5,000,000 | 2 to 3 rows per read, a few thousand reads | under 1% at normal use |
| D1 storage, all data | 5 GB | Guard stops creates at 3 GB | 60% |
| D1 bytes per string, BLOB, or row | 2,000,000 | Cap is 1,500,000 | 75% |
| D1 queries per Worker call | 50 | At most 5 | 10% |
| Worker requests per day | 100,000 | Not changed by this ADR | n/a |

## Headroom math

- Worst case per day: 500 creates x 1.5 MB = 750 MB.
- The guard stops creates at 3 GB. That is 4 days of worst-case creates. Real snapshots are far smaller: a typical one is tens of kilobytes.
- Each city keeps at most 2 versions, so one city holds at most 3 MB.
- A create writes about 6 rows: `cities`, `city_versions`, `counters`, two `usage` rows (client and global), and the old-day delete.
- Updates are not guarded by the storage total. An update adds one version and prunes down to 2, so it cannot grow a city beyond 3 MB. The per-minute update limiter bounds the write rate.

## Consequences

- Good: no card, no R2, one fewer binding. Writes are atomic.
- Good: less code. The R2 orphan and retry paths are gone.
- Cost: the limit per snapshot drops from 5 MB to 1.5 MB. The web client message says so.
- Cost: when stored data passes 3 GB, new shares stop until the owner deletes data or moves to paid storage.
- Cost: the 5 GB limit covers the whole database, so a runaway table elsewhere also counts.

## Alternatives rejected

- **R2.** Needs a card.
- **Compress the body.** More code. Not needed at this size.
- **A full `SUM(bytes)` scan on each create.** It reads every row, so it burns the read budget. The counter costs one row.

## Rollback

Add R2 later with a new ADR and a migration that copies `body` to R2. The snapshot format is plain JSON, so this needs no format change. Migration 0003 drops `r2_key`. It does not roll back by itself. Write a new migration to undo it.
