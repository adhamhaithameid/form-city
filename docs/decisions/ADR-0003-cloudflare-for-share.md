> Parked on 2026-12-18. The share engine lives on the `production` branch. See docs/history/cloudflare-sharing.md.

# ADR-0003: Cloudflare for sharing

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

Milestone 5 adds sharing. The design is local-first (ADR-0001), so the server stores only published snapshots and checks permissions. The blueprint offered Cloudflare or Supabase.

## Decision

Use Cloudflare for hosting and sharing.

- **Workers static assets** host the app.
- ~~**R2** stores snapshots. The browser uploads directly with a signed URL.~~ **Superseded by ADR-0006 (upload) and ADR-0007 (storage): snapshots are stored in D1.**
- **D1** stores metadata: `cities` and `city_versions` (plan section 11.2).
- **Worker** issues `shareId` (128-bit, random) and `editToken`. D1 keeps only a hash of the token.
- No accounts in the first share release. The owner keeps the edit token and a recovery link.
- All secrets (AI keys) live in Worker secrets. Never in `apps/web`.

## Consequences

- Good: object storage fits snapshot files. One platform for app and API. Low cost at small scale.
- Good: no password or account data to protect in v1.
- Cost: lock-in to Cloudflare APIs. Keep the Worker thin and the snapshot format plain JSON.
- Cost: a lost edit token means no edit access. The recovery link is the only fix.
- Open: the domain and name (Q7) must be decided before the production deploy.

## Alternatives rejected

- **Supabase.** Strong for accounts and SQL, but v1 has neither. It adds a raw-data store we do not want.
- **Self-hosted server.** More operations work for a part-time project.

## Rollback

Before M5 ships, nothing depends on this ADR. After M5, snapshots are plain JSON files and can move to another object store.
