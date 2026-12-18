# Cloudflare share engine: history and return guide

| Field | Value |
| --- | --- |
| Status | Parked. Owner decision, 2026-12-18. |
| Written | 2026-12-18 |
| Branch of record | `production`. Commit `f0a45b1` (2026-12-18) and later. |
| Epic | beads `fc-kdy` (M5 Share, v0.6.0) |
| Decisions | ADR-0001, ADR-0003, ADR-0006, ADR-0007 |

How to read this file. "Verified" means a repo file, a git commit, a bead, or a session log shows the fact. "Not verified" means no source was found. Live Cloudflare state was checked once, on 2026-12-18 (see section 5).

---

## 1 Status and why it is parked

The owner parked the Cloudflare share engine on 2026-12-18. The owner chose manual sharing by `.formcity` files for now. The code stays in the repository and can return later.

| Fact | State | Source |
| --- | --- | --- |
| Owner decision | Park the share engine. Share by `.formcity` files. | Owner brief, 2026-12-18. No repo file records it. Not verified in repo. |
| Share API in production | Not deployed. The Worker was never deployed. | Session logs 2026-12-16 and 2026-12-18. |
| D1 migrations | None applied as of 2026-12-16. | Session log 2026-12-16. |
| R2 storage | Not enabled. R2 needs a payment card. Error 10042 on the account. | Session log 2026-12-16. ADR-0007. |
| Web site | Live on Cloudflare Pages. It shows the under-construction page. | Session log 2026-12-18. `docs/ops/deploy.md`. |
| Release v0.6.0 | Not tagged. Tickets `fc-kdy.14` and `fc-kdy.15` are open. | `bd list`. |

Why the design changed:

- R2 needs a payment card, even for the free tier.
- The owner wants the service free and far from every limit.
- ADR-0007 moved snapshot storage to D1 on 2026-12-17.

---

## 2 Timeline

| Date | Event | Evidence |
| --- | --- | --- |
| 2026-12-15 | ADR-0001 (local-first) and ADR-0003 (Cloudflare for sharing) accepted. ADR-0003 plans R2 with signed upload URLs. | ADR files. |
| 2026-12-15 | Sharing spec `docs/specs/share.md` added. | Commit `17bc390`. |
| 2026-12-15 | Worker scaffold with D1, IDs and token hashing. Schema 0001. Ticket `fc-kdy.1` closed (9 Miniflare tests). | Commits `042c429`, `775cb17`. Beads. |
| 2026-12-15 | Share API with validation, tokens, and rate limits. | Commit `936fdba`. |
| 2026-12-15 | Publish and shared view in the web app. Keyword themes for text answers. | Commits `8fb3d7f`, `6384046`. |
| 2026-12-15 | Threat model Draft 1 for sharing. Ticket `fc-kdy.13` closed. | `docs/security/threat-model-share.md`, commit `1b9c066`. |
| 2026-12-15 | Review fixes on web and Worker. ADR-0006 accepted (direct POST, no signed URL). Migration 0002 (usage counters) added. | Commits `167430c`, `d56e399`. ADR-0006. |
| 2026-12-15 | Ticket `fc-kdy.4` closed under the title "Signed R2 upload". The implementation is the direct POST of ADR-0006. | Beads. Title is stale. |
| 2026-12-16 | PR #17 (M5 sharing) merged. | Commit `6e91683`. Session log. |
| 2026-12-16 | PR #18: production D1 id, CORS origin list, Workers Logs. | Commit `7042ee3`, `f6b6e04`. |
| 2026-12-16 | PRs #19 to #25 merged: M6 spec, keyword UI, monitoring, Cmd+K palette and right-to-left, timeline replay, deploy runbook, landing page. | Session log 2026-12-16. |
| 2026-12-16 | D1 database `form-city` created. Pages project `form-city` created by API. Custom domain added (DNS pending). | Session log 2026-12-16. |
| 2026-12-16 | R2 not enabled (error 10042). Worker not deployed. | Session log 2026-12-16. |
| 2026-12-16 | Under-construction home page (PR #26). | Commit `8cbc653`, merge `be8ee54`. |
| 2026-12-16 | Production deploy of `main` at `22e8afc`. | Session log 2026-12-16. |
| 2026-12-16 | Is-a.dev domain request, PR 65988, to the is-a-dev register. | Session log 2026-12-16. Current PR state not verified. |
| 2026-12-17 | Decision: snapshots move from R2 to D1 (ADR-0007). Ticket `fc-kdy.17` (P0) opened. | ADR-0007. Beads. |
| 2026-12-17 | Ticket `fc-kdy.18` (P0, bug): complement suppression and stats with hidden options not checked by the Worker. Opened. | Beads. |
| 2026-12-17 | Ticket `fc-kdy.19` (P2): share hardening batch from the engine review. Opened. Ticket `fc-kdy.10` (OG image) started. | Beads. |
| 2026-12-17 to 12-18 | Hardening batch: `If-Match` and 409, no-store on create and update, response-count delta rule, parse checks, IPv4-mapped IPv6 key, weak `If-None-Match`. | Session log 2026-12-18. Beads `fc-kdy.19`. |
| 2026-12-17 to 12-18 | Link previews for `/c/{id}` through a Pages Function. Default image kept. | Session log 2026-12-18. `apps/web/functions/`. |
| 2026-12-18 | Commit `f0a45b1` on `production`: share by D1 snapshots, privacy fixes, UI polish, landing redesign. Migrations 0003 and 0004, and ADR-0007 added here. | `git log`. |
| 2026-12-18 | Owner parks the share engine. | Owner brief. |

Review history for the threat model. The Draft 1 lists 12 gaps. Its gap list does not state a count of 19 fixes. The 2026-12-18 session log counts 10 share fixes. The number 19 is not verified. Bead `fc-kdy.19` is the hardening batch.

---

## 3 Decisions

| ID | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | Use Cloudflare for hosting and the share API. | One platform. Low cost at small scale. Plain JSON snapshots. | ADR-0003 |
| D2 | Local-first. The server stores only published snapshots. | Raw answers stay on the owner device. | ADR-0001, ADR-0003 |
| D3 | The browser POSTs the snapshot JSON to the Worker. No signed upload URL. | The server must validate what it hosts. | ADR-0006 (replaces PLAN 11.1 step 3) |
| D4 | Snapshots are text in the `body` column of `city_versions`. No R2. | R2 needs a card. D1 holds the data at this size. | ADR-0007 (supersedes R2 part of ADR-0003) |
| D5 | The Worker stores the `parseSnapshot` output, not the raw input. | Extra fields cannot ride along. | ADR-0006 |
| D6 | The Worker runs `checkPublishable` again. | A modified client can skip the browser rules. | ADR-0006, bead `fc-kdy.18` |
| D7 | Share ID: 128 random bits, base64url, 22 characters. | Links cannot be guessed. | Spec, `ids.ts` |
| D8 | Edit token: 256 random bits. D1 stores only SHA-256. Compare in constant time. | A database leak does not give edit access. | Spec, `ids.ts`, `cities.ts` |
| D9 | No accounts in v1. The edit key and a recovery link control a city. | Simple. No password data to protect. | ADR-0003, spec |
| D10 | Quotas use daily D1 counters, plus a per-minute rate limit binding. | The binding allows only 10 or 60 second periods. | ADR-0006, `wrangler.jsonc` |
| D11 | Global create cap is 500 a day. | Bounds the worst-case write volume. | ADR-0007. Newer than the 5000 value in ADR-0006. |
| D12 | Storage guard refuses creates above 3,000,000,000 stored bytes. | 60% of the 5 GB D1 free limit. | ADR-0007 |
| D13 | Keep the newest 2 versions per city. | Bounds storage. Limits difference attacks. | ADR-0006, TM-003 |
| D14 | An update must change the response count by 0 or by 3 or more. | Two versions that differ by 1 or 2 responses reveal those people. | TM-003, `cities.ts`, `publish.ts` |
| D15 | Small-group rule with k = 3. Complement suppression. | A visible total can reveal a hidden count. | Spec, `smallgroup.ts` |
| D16 | Number questions publish no `min` or `max`. Bin edges round outward. | Extremes belong to single people. | TM-002, `snapshot.ts` |
| D17 | Median is published from 10 answers or more. Mean is always allowed. | One answer is one person. | `snapshot.ts` (`MIN_MEDIAN_ANSWERS`) |
| D18 | Text and date questions publish counts only. No keyword themes. | Free text stays on the device. | Spec, TM controls table |
| D19 | Fail closed on CORS. No `ALLOWED_ORIGIN` means no allowed origin. | Safe default. | ADR-0006, `index.ts` |
| D20 | Worker logs hold method, route pattern, status, duration, and error name only. Workers Logs invocation log is off. | The automatic log holds the share ID. | `docs/ops/monitoring.md`, `wrangler.jsonc` |
| D21 | No Sentry or PostHog inside the Worker. | Worker logs are the only server signal. | `docs/ops/monitoring.md` |
| D22 | Edge cache with a D1 version check first. The cache does not work on `workers.dev`. | A take-down or update shows at once. | ADR-0007 |
| D23 | Link previews through a Pages Function that reads `/api/cities/:id/meta`. | Crawlers need a title. The shell is static. | `docs/ops/deploy.md`, `apps/web/functions/` |
| D24 | Park the engine. Share by `.formcity` files for now. | Owner choice. | Owner brief, 2026-12-18 |

---

## 4 Architecture

### 4.1 Parts

```text
Owner browser (SvelteKit, static)
  Publish dialog -> prepare() -> buildSnapshot() -> POST /api/cities
  IndexedDB: projects, edit keys
        |
        v
Share Worker (form-city-worker)            D1 (form-city)
  index.ts  route, CORS, log   ----------> cities, city_versions,
  cities.ts create/get/update/delete       usage, counters
  quota.ts  daily caps, storage guard
  ids.ts    IDs, token hash
  meta.ts   title for previews

Viewer browser: GET /c/:shareId (static shell) -> GET /api/cities/:id
Pages Function (functions/c/[id].ts): asks /meta, adds og:title to the shell
```

### 4.2 Worker routes

| Method | Path | Handler | Result |
| --- | --- | --- | --- |
| GET | `/api/health` | inline | `{ ok: true }` |
| POST | `/api/cities` | `createCity` | 201 `{ shareId, editToken, version: 1 }` |
| GET | `/api/cities/:shareId` | `getCity` | Snapshot JSON, ETag, `no-cache` |
| GET | `/api/cities/:shareId/meta` | `getCityMeta` | `{ title }`, `public, max-age=300` |
| PUT | `/api/cities/:shareId` | `updateCity` | 200 `{ version }`, needs bearer token |
| DELETE | `/api/cities/:shareId` | `deleteCity` | 204, needs bearer token. Idempotent. |
| OPTIONS | any | inline | 204 preflight |
| any | other | inline | 404 `not_found`. Logged as `unmatched`. |

### 4.3 Worker source files

| File | What it does |
| --- | --- |
| `apps/worker/src/index.ts` | Router. CORS (`withCors`, `allowedOrigin`). Preflight. Catches errors and returns a generic 500. Writes one JSON log line per request. |
| `apps/worker/src/cities.ts` | Create, get, update, delete. Body cap of 1,500,000 bytes. `readSnapshot` runs `parseSnapshot` and `checkPublishable`. `If-Match` and 409. Response-count rule. Prune to 2 versions. |
| `apps/worker/src/quota.ts` | Daily create caps per client, global cap, storage counter, `clientKey` (IPv4, IPv6 `/64`, or a no-IP bucket). |
| `apps/worker/src/ids.ts` | Share ID, edit token, SHA-256, `safeEqual` (constant time). |
| `apps/worker/src/meta.ts` | Title only, for link previews. Returns 404 for removed cities. |
| `apps/worker/src/http.ts` | `Env` type, `json`, `errorResponse`. |
| `apps/worker/test/*.test.ts` | Tests: `cities`, `hardening`, `ids`, `meta`, `monitoring`, `og`, `worker`. Helper `apply-migrations.ts`. |

### 4.4 D1 tables and migrations

| Migration | Date | What it does |
| --- | --- | --- |
| `0001_init.sql` | 2026-12-15 | Creates `cities` (share ID, title, visibility, current version, token hash, timestamps, `removed_at`) and `city_versions` (version, `r2_key`, bytes, sha256). |
| `0002_usage.sql` | 2026-12-15 | Creates `usage` (day, key, count). Daily create counters per client and global (`*`). |
| `0003_snapshots_in_d1.sql` | 2026-12-18 | Drops `r2_key`. Adds `body TEXT` to `city_versions`. Creates `counters` and seeds `stored_bytes` from the sum of `bytes`. |
| `0004_response_count.sql` | 2026-12-18 | Adds `cities.response_count`. Fills it from the `responseCount` in the current body. |

Apply all four in order on a new database. Migration 0001 creates `r2_key`, and 0003 drops it. Do not skip 0001 or 0002.

Tables at the end of 0004:

| Table | Key | Holds |
| --- | --- | --- |
| `cities` | `share_id` | Title, visibility, current version, response count, token hash, timestamps, `removed_at`. |
| `city_versions` | `(share_id, version)` | Snapshot JSON in `body`, `bytes`, `sha256`, `created_at`. At most 2 rows per city. |
| `usage` | `(day, key)` | Create count per UTC day for each client key and for `*`. |
| `counters` | `name` | `stored_bytes`: total bytes of all stored versions. |

### 4.5 Quotas and caps

| Limit | Value | Where |
| --- | --- | --- |
| Creates per client per UTC day | 50 | `CLIENT_DAILY_CAP`, `quota.ts`. Client = IPv4, or IPv6 `/64`. |
| Creates per day with no `CF-Connecting-IP` | 20, one shared bucket | `NO_IP_DAILY_CAP` |
| Creates per UTC day, whole service | 500 | `GLOBAL_DAILY_CAP` (ADR-0007) |
| Storage guard | Creates refused above 3,000,000,000 bytes (503 `storage_full`) | `STORAGE_LIMIT_BYTES` |
| Per-minute creates | 10 per client per 60 s (429 `rate_limited`, `Retry-After: 60`) | `CREATE_LIMITER` |
| Per-minute updates and deletes | 60 per client per 60 s | `UPDATE_LIMITER` |
| Body size | 1,500,000 bytes (413 `too_large`) | `MAX_BYTES`, `cities.ts` |
| Versions per city | 2 | `KEEP_VERSIONS` |
| Response-count change between versions | 0, or 3 or more (400 `invalid_snapshot`) | `MIN_NEW_RESPONSES` |
| Questions, options, title, label, ID lengths | 500, 200, 300, 200, 64 | `LIMITS`, `snapshot.ts` |

A refused client does not use up the global cap. Rows of earlier days are deleted on each create.

Not built: hourly caps. The spec asked for them. `wrangler.jsonc` says the binding cannot do longer windows. Ticket `fc-kdy.16` is closed, but the code has no hourly cap (verified in code).

### 4.6 CORS

| Setting | Value |
| --- | --- |
| `ALLOWED_ORIGIN` (`wrangler.jsonc` vars) | `https://form-city.adhamhaithameid.is-a.dev,https://form-city.pages.dev` |
| Echo rule | With one origin in the list, always send it. With two or more, echo the request origin only when it is in the list. |
| Allowed methods | GET, POST, PUT, DELETE, OPTIONS |
| Allowed headers | Authorization, Content-Type, If-Match |
| Vary | Origin |
| Local dev | `apps/worker/.dev.vars` |

The threat model says the default is `http://localhost:5173`. That is out of date. Commit `f6b6e04` put the production origins in `wrangler.jsonc`.

### 4.7 Snapshot format and privacy rules

The snapshot is plain JSON. It holds: a schema version, a title, the dataset shape (questions, kinds, sections, response count), the aggregates after privacy rules, the city config (seed, scale mode, tiers), and the theme. It holds no raw rows, no timestamps, and no free text. Source: spec section 2, `snapshot.ts`.

Privacy rules, applied in the browser by `buildSnapshot` and again in the Worker by `checkPublishable`:

| Rule | Effect |
| --- | --- |
| Personal columns | Email, phone, and name columns are left out by default. The owner can keep one. |
| Small groups (k = 3) | An option with 0 < count < 3 is hidden. Its label becomes "Hidden for privacy". |
| Complement | Next-smallest options are also hidden until the hidden total reaches k. A hidden option is flagged `complement`. |
| Stats with hidden options | No stats are published for a question with a hidden option. |
| Number `min` and `max` | Never published. |
| Number bin edges | Rounded to a step of 1, 2, or 5 times a power of ten. First and last edge move outward. |
| Median | Published only from 10 or more answers. |
| Mean | Published when stats are allowed. |
| Text and date questions | Counts only. Keyword themes are not published. |
| Worker refusal | 400 `invalid_snapshot` when: text or date has options; a visible count is 1 or 2; `min` or `max` is present; a hidden option has a count above 0; complement leaves fewer than k; stats or median break the rules above. |

The Worker keeps the rebuilt snapshot. The stored bytes are `JSON.stringify(parseSnapshot output)`.

### 4.8 Concurrency: If-Match and 409

| Case | Result |
| --- | --- |
| `If-Match` absent | Update overwrites the current version. |
| `If-Match: <n>` with `n` equal to the current version | Update applies. Accepts quoted, unquoted, and `W/` forms. |
| `If-Match` with another number | 409 `conflict`. Nothing is written. |
| `If-Match` not a number | 400 `invalid_snapshot`. |
| Race between two writers | Insert and update both need `current_version` to match the value read. The loser changes no row. The Worker answers 409. |

### 4.9 Identifiers, token, and removal

| Item | Rule |
| --- | --- |
| Share ID | 128 bits, base64url, 22 characters. Must match `^[A-Za-z0-9_-]{22}$` before any query. |
| Edit token | 256 bits, base64url, 43 characters. Sent as `Authorization: Bearer`. |
| Token at rest | SHA-256 as lowercase hex in `cities.edit_token_hash`. |
| Check | Hash the token, then compare in constant time. The token check runs before the body is read on PUT. |
| Take-down | `DELETE` sets `removed_at` and drops all version bodies in one batch. |
| Removed city | GET, PUT, and DELETE without the key return 404. With the key, DELETE returns 204 again. |

### 4.10 GET path and cache

1. Check the share ID shape.
2. One D1 query reads the current version and its SHA-256, only when `removed_at` is null.
3. If `If-None-Match` matches the ETag (`"sha256"`), return 304.
4. Look up the Cache API by share ID and version. On a hit, return the cached body.
5. On a miss, read `body` from D1, store it in the cache with `immutable`, and return it.

The response header is `Cache-Control: public, no-cache` with the ETag. Every view checks with the Worker. The cache write is best effort.

### 4.11 Web app files

| File | What it does |
| --- | --- |
| `apps/web/src/lib/share/Publish.svelte` | Publish dialog. Privacy report, unlisted note, link, copy, recovery link. |
| `apps/web/src/lib/share/publish.ts` | `prepare` (personal columns, `buildSnapshot`), `recoveryLink`, `keyFromHash`, `updateCheck` (client side of TM-003). |
| `apps/web/src/lib/share/api.ts` | Typed client for the four routes. Plain-English `MESSAGES` for each error code. Every response is validated. Server text is never shown. |
| `apps/web/src/lib/share/config.ts` | `API_URL` from `PUBLIC_API_URL`. Empty means same origin (dev proxy). |
| `apps/web/src/lib/share/ids.ts` | Client shape checks for share ID and token. |
| `apps/web/src/routes/c/[shareId]/` | Read-only viewer. Validates the snapshot. Saves the recovery key from `#key=`, then clears the fragment. |
| `apps/web/src/lib/storage/` | IndexedDB stores projects and edit keys (`shares`). Keys are stored as plain tokens. |
| `apps/web/e2e-live/share-live.test.ts` | Live test against local `wrangler dev` and local D1. Two tests. |

### 4.12 Pages Function and link previews

| File | What it does |
| --- | --- |
| `apps/web/functions/c/[id].ts` | Gets the static shell from `/200`. Calls `fetchTitle`. Adds `og:title`, `twitter:title`, `og:url`, and the title. Logs nothing. |
| `apps/web/functions/_lib/og.ts` | `cleanTitle` (control characters removed, 120 characters). `fetchTitle` (1 second timeout, empty on any error). `applyTitle` (HTMLRewriter, escaped). |
| `apps/web/static/_redirects` | Sends `/c/*` to the shell. |
| Pages variable `SHARE_API_URL` | Worker origin. Must be set in the Production environment (not verified in the Pages dashboard). |

Default image: `apps/web/static/og-default.png`. A per-city image does not exist. Ticket `fc-kdy.10` is still in progress.

### 4.13 Worker configuration (`apps/worker/wrangler.jsonc`)

| Key | Value |
| --- | --- |
| `name` | `form-city-worker` |
| `main` | `src/index.ts` |
| `compatibility_date` | `2026-12-15` |
| D1 binding | `DB` to database `form-city`, id `c0063078-a341-4bde-be1d-738c0481bc12`, migrations in `migrations` |
| Rate limit bindings | `CREATE_LIMITER` (namespace 1001, 10 per 60 s), `UPDATE_LIMITER` (namespace 1002, 60 per 60 s) |
| Observability | Enabled. `invocation_logs: false`. |
| `workers_dev` | `true` |
| R2 binding | None. |
| Secrets | None in config. The Worker has no secret bindings (TM control table). |

---

## 5 Cloudflare resources

| Resource | Name or ID | State | Source |
| --- | --- | --- | --- |
| D1 database | `form-city`, id `c0063078-a341-4bde-be1d-738c0481bc12` | Created 2026-12-16. Checked on 2026-12-18 through the Cloudflare API: the database has no tables, so no migration was ever applied. | `wrangler.jsonc`, session log 2026-12-16, live check 2026-12-18. |
| Worker | `form-city-worker`. URL `https://form-city-worker.adhamhaithameid.workers.dev` | Never deployed, per session logs. | `docs/ops/deploy.md`, session logs. |
| Rate limit namespaces | 1001 (create), 1002 (update) | In config. Account state not verified. | `wrangler.jsonc` |
| Pages project | `form-city`. URL `https://form-city.pages.dev` | Live. Under-construction page. | `docs/ops/deploy.md`, session log 2026-12-18. |
| Custom domain | `form-city.adhamhaithameid.is-a.dev` | Added to Pages. DNS pending on 2026-12-16. Current state not verified. | Session log 2026-12-16. |
| is-a.dev register PR | 65988 | Open on 2026-12-16. Current state not verified. | Session log 2026-12-16. |
| R2 | None | Not enabled (error 10042). | Session log 2026-12-16. |
| Worker `cqd-analytics` | Not ours. Do not touch. | Not in any source read. | Owner brief. |

No secrets, tokens, or edit keys appear in the repository or in this file.

---

### Live check on 2026-12-18

| Item | Result |
| --- | --- |
| Workers in the account | Only `cqd-analytics`, which belongs to another project. `form-city-worker` was never deployed. |
| D1 database `form-city` | No tables. Migrations 0001 to 0004 were never applied. |
| R2 | Not enabled. The API answers "Please enable R2 through the Cloudflare Dashboard". R2 needs a payment card. |
| Pages project `form-city` | Exists at `form-city.pages.dev` and serves the web site only. |

## 6 Free-tier limits and headroom

Figures come from ADR-0007, which says they were checked in the Cloudflare docs on 2026-12-17. Current limits were not re-checked for this file.

| Resource (free plan) | Limit | Our worst case | Share used |
| --- | --- | --- | --- |
| D1 rows written per day | 100,000 | 500 creates x 6 rows = 3,000 | 3% |
| D1 rows read per day | 5,000,000 | 2 to 3 rows per read, a few thousand reads | Under 1% at normal use |
| D1 storage, all data | 5 GB | Guard stops creates at 3 GB | 60% |
| D1 size of one row, string, or BLOB | 2,000,000 bytes | Cap is 1,500,000 bytes | 75% |
| D1 queries per Worker call | 50 | At most 5 | 10% |
| Worker requests per day | 100,000 | Not changed by ADR-0007 | Not computed |
| KV writes per day | 1,000 | Not used. No KV binding. | 0%. Limit from owner brief, not verified in sources. |
| R2 | Needs a payment card | Not used | Not applicable |

Headroom math (ADR-0007):

- Worst case per day: 500 creates x 1.5 MB = 750 MB.
- The guard at 3 GB stops creates after about 4 days of worst-case creates.
- A typical snapshot is tens of kilobytes. Real use is far below the worst case.
- One city keeps at most 2 versions, so at most about 3 MB per city.
- Updates are not stopped by the storage guard. Each update adds one version and prunes to 2.
- A create writes about 6 rows: `cities`, `city_versions`, `counters`, two `usage` rows, and the old-day delete.

---

## 7 Test evidence and known gaps

### 7.1 Gate on the integrated tree (2026-12-18 session log)

The gate ran on the integrated working tree before commit `f0a45b1`. Node 24. One package at a time.

| Check | Result |
| --- | --- |
| Lint, typecheck, build | Pass |
| Core unit tests | 199 pass |
| City unit tests | 42 pass |
| Worker unit tests | 80 pass |
| Web unit tests | 258 pass |
| Fixture tests | 22 pass |
| End-to-end (Playwright, macOS) | 75 pass |
| Live share end-to-end (local Wrangler and local D1) | 2 pass |

Other evidence in the same log:

- Ticket `fc-kdy.18`: 20 new core tests. Four mutations were caught.
- Two end-to-end tests timed out under full load. Ticket `fc-tbe`. They pass alone (24 of 24). No timeout was raised.
- Earlier session (2026-12-16): each feature had a two-axis code review. All findings were fixed before merge.

Not done by this file: the tests were not re-run. The tree was not re-checked.

### 7.2 Curl matrix and live tests

| Item | State |
| --- | --- |
| Curl matrix against the production Worker | Not verified. No matrix file was found in the repo. |
| Live Worker test | Runs against local `wrangler dev` and local D1 only. No production test. |
| Health check | Documented in `docs/ops/deploy.md`. Not run for this file. |
| Link preview check | Documented: `curl -s -A Twitterbot https://form-city.pages.dev/c/<id> \| grep og:title`. Not run for this file. |

### 7.3 Known gaps

Status comes from the threat model (Draft 1, 2026-12-15) and the session logs. Later code may close some items. Each item says what the sources show.

| Gap | Threat ID | Status in sources |
| --- | --- | --- |
| Durable daily quotas | TM-001 | Built (`quota.ts`, `usage`). Tests not verified. |
| Version pruning | TM-001, TM-003 | Built (keep 2). |
| Number `min` and `max` | TM-002 | Not published in `snapshot.ts`. Test not verified. |
| Response-count rule across versions | TM-003 | Built in Worker and web. |
| Worker re-runs privacy rules | TM-004 | Built (`checkPublishable`). Complement fix in `fc-kdy.18`. |
| CSP and `_headers` file | TM-005, TM-007 | Not built. No `_headers` file and no CSP in repo (grep). |
| Key hygiene: forget key, rotate token | TM-005 | Not built (not found in code). |
| Operator take-down tool | TM-006 | Not built. No script found in `scripts/`. |
| Abuse report path and abuse contact | TM-006 | Not built. No contact in repo. |
| `X-Robots-Tag` header | TM-007 | Not built (grep). |
| Total options cap | TM-008 | Not verified. |
| Hostile label XSS test in shared view | Test gap | Not verified. |
| Log test for share ID and token | Spec story 20 | Log fields tested (session log). Share ID absence not verified. |
| Secrets check for web build | Test gap | Not verified. |
| Hourly rate caps | Spec | Not built. Ticket `fc-kdy.16` closed. |
| OG image per city | Spec | Not built. Ticket `fc-kdy.10` in progress. |
| QR code and embed code | Spec | Out of scope in spec. Ticket `fc-kdy.7` text mentions them. Not verified. |

---

## 8 How to bring it back

### 8.1 Owner approvals needed

Ask the owner before each step. Global rules require approval for deploy, migrate, and publish.

| Approval | Why |
| --- | --- |
| Deploy the Worker | Outward facing. Session review section 7. |
| Apply D1 migrations on production | Changes the production database. |
| Deploy the web app to Pages | Outward facing. |
| Domain and name (Q7, bead `fc-5wx`) | Blocks `fc-kdy.14`. Default in PLAN section 14 is "Form City". |
| Billing alert or spend cap | Threat model Q1. Not in sources as set. |
| Abuse contact and take-down runbook | Threat model Q3. Not in sources as set. |
| Git commit, push, or pull request | Owner must say "commit" or "push". |

### 8.2 Steps

1. Check out `production`. Run `git status`. Keep unrelated changes.
2. Confirm the tests pass on that tree. Use Node 24. Run one package at a time (8 GB RAM). Commands: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.
3. Merge to `main` through a pull request. Wait for CI. (`docs/ops/deploy.md`, order step 1.)
4. Check which migrations are applied: `cd apps/worker && npx wrangler d1 migrations list form-city --remote`. Do not assume none or all are applied.
5. Apply pending migrations in order: `npx wrangler d1 migrations apply form-city --remote`. This applies 0001 to 0004 when none are applied. The user brief named only 0003 and 0004. Sources show no migration applied on 2026-12-16.
6. Deploy the Worker: `npx wrangler deploy` (from `apps/worker`, Node 24).
7. Check the Worker: `curl https://form-city-worker.adhamhaithameid.workers.dev/api/health`. Expect `{"ok":true}`.
8. Set Pages variable `SHARE_API_URL` to the Worker origin (Production).
9. Build the web app: `cd apps/web && PUBLIC_API_URL=https://form-city-worker.adhamhaithameid.workers.dev pnpm build`.
10. Deploy the web app: `../worker/node_modules/.bin/wrangler pages deploy build --project-name form-city --branch main`. Do not use `npx wrangler` in `apps/web`.
11. Smoke test: publish the sample city in the app. Open the link in a new browser profile. Update once. Take it down with the key.
12. Check the link preview: `curl -s -A Twitterbot https://form-city.pages.dev/c/<id> | grep og:title`.

### 8.3 Verification

| Check | Expected |
| --- | --- |
| `/api/health` | 200 `{"ok":true}` |
| POST then GET one city | 201 then 200. Snapshot matches. |
| PUT with wrong key | 401. Nothing written. |
| PUT with stale `If-Match` | 409 |
| DELETE then GET | 204 then 404 |
| Link preview | `og:title` shows the city title |
| D1 rows | Only token hashes. No raw token. |

These checks are documented in the spec and tests. They have not been run against production.

### 8.4 Rollback

| Part | Rollback |
| --- | --- |
| Pages | Pages dashboard, Deployments, roll back to the previous one. The noted previous deployment was `e5485f3e` (session log 2026-12-16). |
| Worker | `npx wrangler rollback` from `apps/worker`. |
| D1 | Migrations do not roll back by themselves. Write a new migration (for example 0005) to undo a change. Test it first. |
| Code | Revert the merge commit with `git revert -m 1 <sha>`. Owner must approve. |
| Domain | Close is-a.dev PR 65988, or remove the custom domain from the Pages project. |
| Database | An empty database can be deleted: `wrangler d1 delete form-city`. Owner must approve. |

### 8.5 Estimated effort

Not estimated in the sources. The epic description estimates 25 to 35 hours for all of M5 (bead `fc-kdy`). That figure includes work already done. The remaining steps are short. The main delay is owner decisions.

### 8.6 Open questions

| ID | Question | State |
| --- | --- | --- |
| Q7 | App name and domain. | Open (`fc-5wx`). Default "Form City". Is-a.dev PR 65988 open on 2026-12-16. |
| Q1 (threat model) | Billing alert or spend cap on the Cloudflare account? | Not answered in sources. |
| Q2 (threat model) | Will the owner update while responses still arrive? | Not answered. Affects TM-003 risk. |
| Q3 (threat model) | Abuse contact and take-down runbook before launch? | Not answered. |
| Q5, Q8, Q9 | Lit windows at night, Arabic UI at launch, AI provider. | Not for sharing. Listed in session review. |
| Hourly caps | Build them, or keep daily caps only? | Not decided in sources. |
| Version history | Restore an old version? Rotate the edit token? | Not decided. |

---

## 9 Beads tickets (`fc-kdy`)

State from `bd list --parent fc-kdy` and `bd show` (read only, 2026-12-18).

| ID | Title (short) | Priority | Status | Note |
| --- | --- | --- | --- | --- |
| fc-kdy | M5 Share (v0.6.0) epic | P3 | Open | Owner: build M5 before M4 release. |
| fc-kdy.1 | Worker scaffold | P1 | Closed | 9 Miniflare tests. |
| fc-kdy.2 | D1 schema and migrations | P1 | Closed | |
| fc-kdy.3 | shareId and editToken hash | P1 | Closed | |
| fc-kdy.4 | "Signed R2 upload with a 5 MB limit" | P1 | Closed | Title is stale. Built as direct POST (ADR-0006). |
| fc-kdy.5 | Snapshot builder | P1 | Closed | |
| fc-kdy.6 | Personal column detection | P1 | Closed | |
| fc-kdy.7 | Publish dialog | P1 | Closed | Description also names QR and embed code. |
| fc-kdy.8 | Shared view `/c/{shareId}` | P1 | Closed | |
| fc-kdy.9 | Update flow, recovery link | P2 | Closed | |
| fc-kdy.10 | OG image with sanitized text | P3 | In progress | Link previews done. Per-city image not built. |
| fc-kdy.11 | Rate limit and quotas | P2 | Closed | |
| fc-kdy.12 | Sentry and PostHog, no content | P2 | Closed | |
| fc-kdy.13 | Threat table review | P1 | Closed | |
| fc-kdy.14 | Production deploy and domain | P1 | Open | Blocked by `fc-5wx`. Acceptance: live URL and rollback step. |
| fc-kdy.15 | Release v0.6.0 | P1 | Open | Blocked by `fc-kdy.14`. |
| fc-kdy.16 | Hourly rate caps | P3 | Closed | Hourly caps not in code. Check before reuse. |
| fc-kdy.17 | Snapshots from R2 to D1 | P0 | In progress | Code on `production`. Bead not updated. Lease expired. |
| fc-kdy.18 | Bug: complement and stats with hidden options | P0 | In progress | Code on `production`. Bead not updated. Lease expired. |
| fc-kdy.19 | Share hardening batch | P2 | In progress | Lease expired. |
| fc-5wx | Q7 app name and domain | P2 | Open | Decision. |

---

## 10 Lessons learned

| Lesson | What happened |
| --- | --- |
| Check free-tier limits and account features before design. | The R2 plan (ADR-0003) needed a payment card. Enabling R2 failed (error 10042). The design changed to D1 (ADR-0007). |
| Check each design against the platform price. | Snapshots in R2 were free in the design, but the account needed a card. |
| Do not trust the browser for privacy rules. | The Worker had to run `checkPublishable`. A forged snapshot passed the first version (bead `fc-kdy.18`). |
| Threat models find real gaps. | Draft 1 found 12 gaps. Several were fixed before merge. Some remain open. |
| Test with mutations. | Four mutations were caught in `fc-kdy.18`. |
| Use Node 24 for Wrangler and Worker tests. | Documented in `docs/ops/deploy.md` and the 2026-12-18 log. |
| Run packages one at a time on 8 GB RAM. | The 2026-12-18 gate ran one package at a time. |
| Keep migration state visible. | The 2026-12-16 deploy had no migration applied. Check with `migrations list` before any apply. |
| Keep older ADR tables in step with newer ADRs. | ADR-0006 says 5000 global creates. ADR-0007 says 500. The newer value applies. |
| Keep bead status current. | Three P0 and P2 beads show "in progress" with expired leases after the code landed. |
| Hydration timeouts show up under full load. | Two end-to-end tests timed out (bead `fc-tbe`). Fixed by waiting for hydration, not by raising timeouts. |
| Cache only data with a version check first. | The edge cache is safe because D1 is checked first. The cache does not work on `workers.dev`. |

---

## 11 Source conflicts

| Topic | Conflict | Current answer |
| --- | --- | --- |
| Global daily creates | ADR-0006 says 5000. ADR-0007 says 500. | 500 (`GLOBAL_DAILY_CAP`). ADR-0007 is newer. |
| Storage | ADR-0003 and threat model say R2 and 5 MB. | D1 and 1.5 MB (ADR-0007). |
| Hourly caps | Spec and bead `fc-kdy.16` say hourly. | Code has per-minute limits and daily caps. |
| CORS default | Threat model says `http://localhost:5173`. | Production origins in `wrangler.jsonc`. |
| Migrations | User brief says apply 0003 and 0004. | Sources show none applied on 2026-12-16. Apply all pending. |
| Fix count | User brief says 19 fixes. Threat model has 12 gaps. Session log says 10 share fixes. | 19 not verified. |
| Park decision | Owner brief only. | Not in any repo file. |
| Snapshot source name | Threat model says no source file name. `snapshot.ts` has a `source.name` field. | Not verified which values are stored. Check `buildSnapshot` before reuse. |

---

## Sources used

Repository (branch `production`, read-only):

- `docs/decisions/ADR-0001-local-first.md`, `ADR-0003-cloudflare-for-share.md`, `ADR-0006-direct-snapshot-upload.md`, `ADR-0007-snapshots-in-d1.md`
- `docs/specs/share.md`, `docs/security/threat-model-share.md`
- `docs/ops/deploy.md`, `docs/ops/monitoring.md`
- `docs/PLAN.md` section 11 and section 14
- `CHANGELOG.md`
- `apps/worker/wrangler.jsonc`, `apps/worker/migrations/0001` to `0004`, `apps/worker/src/*.ts`, `apps/worker/test/` (names)
- `apps/web/functions/c/[id].ts`, `apps/web/functions/_lib/og.ts`
- `apps/web/src/lib/share/` (api, config, publish, ids, Publish.svelte names)
- `packages/core/src/snapshot.ts` (limits, median rule, checks), `smallgroup.ts` (k)
- `apps/web/e2e-live/share-live.test.ts` (name only)
- Session logs in `/Users/adhamhaithameid/Desktop/form-city/docs/session-logs/`: `2026-12-16-mvp-deploy.md`, `2026-12-18-mvp-review.md`

Git (read-only): `git log --all`, `git branch --contains`, `git log --diff-filter=A` for migrations and ADR-0007.

Beads (read-only): `bd list --parent fc-kdy`, `bd show fc-kdy`, `bd show fc-kdy.N`, `bd show fc-5wx`.

Owner brief: park decision, Cloudflare resource list, `cqd-analytics` exclusion, KV figure.

## Not verified

- Live Cloudflare state (D1, Worker, Pages, DNS, rate limit namespaces). No Cloudflare calls were made.
- Current Cloudflare free-tier limits. Figures are from ADR-0007.
- KV limit of 1,000 writes a day. From owner brief only.
- Park decision text. Owner brief only.
- The "19 fixes" count.
- Curl matrix. No file found.
- Test results after 2026-12-18. No tests were re-run.
- Whether tests cover number `min` and `max`, daily quotas, and the version rule.
- Whether `SHARE_API_URL` is set in the Pages dashboard.
- Whether is-a.dev PR 65988 is still open or merged.
- Whether the sample city or any production city exists.
- Snapshot `source.name` value handling.
- Effort estimate for return. None in sources.
- Content of `cqd-analytics`. Not checked. Not ours. Not touched.
