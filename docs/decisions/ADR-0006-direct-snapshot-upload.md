> Parked on 2026-12-18. The share engine lives on the `production` branch. See docs/history/cloudflare-sharing.md.

# ADR-0006: Direct snapshot upload

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

ADR-0003 said the browser uploads snapshots to R2 with a signed URL. The Worker would never see the body. That makes validation hard: the server would host data it did not check.

## Decision

The browser posts the snapshot JSON to the Worker. The Worker does these steps:

1. Check the size (1.5 MB; it was 5 MB before ADR-0007) and the content type.
2. Validate the body with `parseSnapshot` from `@form-city/core`.
3. Check the privacy rules again with `checkPublishable` (see Privacy re-check).
4. Store the rebuilt snapshot and the metadata in D1. (ADR-0007 replaced R2 with D1.)

The Worker stores the output of `parseSnapshot`, not the raw input. Extra fields cannot ride along.

This replaces the signed-URL step in the plan (section 11.1, step 3). The rest of ADR-0003 stands.

## Consequences

- Good: the server never hosts unchecked data. One request, no signed URL to expire.
- Good: the browser and the Worker use the same validator.
- Cost: snapshot bytes pass through the Worker. The 1.5 MB cap keeps this small.
- Cost: the rate-limiting binding allows only 10 or 60 second periods. It gives per-minute guards only. Daily caps use a D1 counter (see Quotas).

## Concurrent updates

Superseded by ADR-0007: there is no R2 key. Each version is its own D1 row, so two updates at the same time can never overwrite each other.

An update writes only while the city is still at the version it read. The version insert and the `UPDATE ... WHERE current_version = <read version>` both carry that condition. A request that lost the race changes no row. The Worker checks `meta.changes`, deletes its R2 object, and answers 409 `conflict`. No error message is parsed.

## Quotas

Anyone can create a city. These limits bound storage cost (threat model TM-001). The counters live in the D1 table `usage` (migration 0002), one row per UTC day and key. A create increments its counter before the body is read.

| Limit | Value | Key |
| --- | --- | --- |
| Creates per client per day | 50 | IPv4 address, or IPv6 `/64` prefix |
| Creates per day, requests with no `CF-Connecting-IP` | 20, one shared bucket | `no-ip` |
| Creates per day, whole service | 5000 | `*` |
| Per-minute guard (rate-limit binding) | 10 creates, 60 updates | same client key |

A refused client does not count against the global total. Rows of earlier days are deleted on the next create. Over a cap the Worker answers 429 `rate_limited` with `Retry-After`. The numbers are constants in `apps/worker/src/quota.ts`. They are a guess for a small launch: change them when real traffic is known.

## Retention

A city keeps its newest 2 versions. The update batch deletes older versions in the same D1 transaction, so no cleanup retry is needed. Fewer versions also mean fewer snapshots to difference (TM-003).

A take-down marks the city removed and deletes the version rows in one D1 batch. The owner can send the same DELETE again with the same key: a removed city accepts it and the call is idempotent (204). Without the key a removed city answers 404.

## Privacy re-check

The browser applies the privacy rules in `buildSnapshot`. A modified client can skip them. The Worker therefore runs `checkPublishable(snapshot)` from `@form-city/core` and answers 400 `invalid_snapshot` when:

- a text or date question has options,
- a visible option has a count above 0 and below 3,
- a question has `stats.min` or `stats.max`,
- a hidden option has a count or share above 0.

The Worker cannot prove that an option was hidden for a good reason. It refuses every shape that publishes a small group or an exact answer. Number questions publish mean and median only, with bin labels rounded outward past the extremes (TM-002).

## CORS

`ALLOWED_ORIGIN` is a Worker variable. When it is not set, the Worker sends no `Access-Control-Allow-Origin` header: it fails closed. Local development sets the variable in `apps/worker/.dev.vars`.
