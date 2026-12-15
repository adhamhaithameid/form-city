# ADR-0006: Direct snapshot upload

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

ADR-0003 said the browser uploads snapshots to R2 with a signed URL. The Worker would never see the body. That makes validation hard: the server would host data it did not check.

## Decision

The browser posts the snapshot JSON to the Worker. The Worker does these steps:

1. Check the size (5 MB) and the content type.
2. Validate the body with `parseSnapshot` from `@form-city/core`.
3. Store the rebuilt snapshot in R2 and the metadata in D1.

The Worker stores the output of `parseSnapshot`, not the raw input. Extra fields cannot ride along.

This replaces the signed-URL step in the plan (section 11.1, step 3). The rest of ADR-0003 stands.

## Consequences

- Good: the server never hosts unchecked data. One request, no signed URL to expire.
- Good: the browser and the Worker use the same validator.
- Cost: snapshot bytes pass through the Worker. The 5 MB cap keeps this small.
- Cost: the rate-limiting binding allows only 10 or 60 second periods. The binding gives per-minute guards, not the hourly caps in the spec. An hourly cap needs a D1 counter. This is a follow-up.

## Concurrent updates

Each write uses a unique R2 key with a random suffix. D1 records the live key per version. Two updates at the same time can never overwrite each other. The loser gets 409 `conflict`, because the D1 batch fails on the primary key and rolls back.
