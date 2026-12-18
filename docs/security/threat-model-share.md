> Parked on 2026-12-18. The share engine lives on the `production` branch. See docs/history/cloudflare-sharing.md.

# Threat model: Form City sharing (Milestone 5)

> Update 2026-12-17 (ADR-0007): snapshots are now stored in D1. R2 is gone, the size cap is 1.5 MB, and the global create cap is 500 a day. A storage guard stops creates at 3 GB. Read every "R2" and "5 MB" below with that in mind. Orphan objects (item 12) can no longer happen.

| Field | Value |
| --- | --- |
| Status | Draft 1 |
| Date | 2026-12-15 |
| Ticket | beads `fc-kdy.13` |
| Branch | `feat/m5-share` |
| Method | Repository-grounded AppSec threat model (skill `security-threat-model`) |

## Executive summary

The sharing design is sound at its core. IDs and tokens are strong. The Worker stores only a rebuilt, validated snapshot. Only the token hash is in D1.

The main risks are in three areas:

1. **Cost and abuse.** Anyone can create cities with no account. The only guard is a per-minute, per-IP limit. Old versions are never pruned.
2. **Privacy leaks inside "safe" aggregates.** Number questions publish the exact minimum and maximum. These values belong to single respondents.
3. **Privacy rules run only in the browser.** The Worker accepts any well-formed snapshot. It does not check the small-group rule. Repeated versions also allow a difference attack.

No critical issue was found. Four issues are high or medium-high. None blocks local development. Fix the high ones before the first public deploy (`fc-kdy.14`).

## Scope and assumptions

### In scope

- `apps/worker/**` (router, handlers, IDs, D1 migration, Wrangler config, tests).
- `packages/core/src/snapshot.ts`, `personal.ts`, `smallgroup.ts`.
- `apps/web/src/lib/share/**`, `apps/web/src/routes/c/**`, `apps/web/src/lib/storage/**`.

### Out of scope

- Import parsing (CSV, XLSX), the city engine, and the 3D renderer, except where a shared snapshot reaches them.
- OG images, QR codes, embeds, accounts, AI keys. These do not exist yet.
- CI, build, and dependency supply chain. They are noted only when they affect a runtime control.
- Tests and fixtures. They are cited as evidence only.

### Assumptions

The owner did not answer questions for this model. These assumptions stand in for answers.

- A1. The Worker runs on Cloudflare Workers, with D1 and R2. It is not deployed yet (`wrangler.jsonc` has a placeholder `database_id`).
- A2. The web app is static (adapter-static, `200.html` fallback) on a separate origin. Cloudflare Pages is likely.
- A3. There are no accounts. Possession of the edit token is the only authority.
- A4. Owners are students and clubs. Most are honest but not security experts. Many use shared lab computers.
- A5. Respondents are the main party at risk. They did not agree to have their answers shared.
- A6. Typical datasets have 10 to 500 responses. Small classes make re-identification easy.
- A7. The repository is public. Attackers can read all code and limits.
- A8. Cloudflare sets `CF-Connecting-IP`. Clients cannot forge it in production.
- A9. Workers Logs is on, but the automatic request log (full URLs) is off: `wrangler.jsonc` sets `invocation_logs` to `false`. Only our own JSON line is kept. See `docs/ops/monitoring.md`.

### Open questions that change the ranking

- Q1. Will the Cloudflare account have a billing alert or a spend cap? If not, abuse cost is higher.
- Q2. Will the owner update cities while responses still arrive? If yes, the difference attack is more likely.
- Q3. Will there be an operator abuse contact and a take-down runbook before launch?

## System model

### Primary components

| Component | Role | Evidence |
| --- | --- | --- |
| Owner browser app | Builds the snapshot, shows the privacy check, calls the API, keeps the edit key. | `apps/web/src/lib/share/Publish.svelte`, `publish.ts`, `api.ts` |
| Privacy core | Pure functions: personal column detection, small-group rule, snapshot builder and validator. | `packages/core/src/personal.ts`, `smallgroup.ts`, `snapshot.ts` |
| Device storage | IndexedDB stores `projects` (raw table) and `shares` (edit keys). | `apps/web/src/lib/storage/idb.ts` |
| Share Worker | Four JSON routes under `/api/cities`, plus `/api/health`. CORS, rate limits, logging. | `apps/worker/src/index.ts`, `cities.ts` |
| D1 | Tables `cities` and `city_versions`. Holds title, token hash, R2 keys, hashes. | `apps/worker/migrations/0001_init.sql` |
| R2 | Bucket `form-city-snapshots`. One object per version. Not public; read only through the Worker. | `apps/worker/wrangler.jsonc` (`r2_buckets`) |
| Viewer page | `/c/[shareId]`. Client-only. Fetches, validates, and renders the snapshot. Saves a recovery key. | `apps/web/src/routes/c/[shareId]/+page.svelte`, `+page.ts` |

### Data flows and trust boundaries

- **Owner device -> privacy core (in-browser).**
  - Data: the raw table, including personal answers.
  - Channel: function calls in the same page.
  - Guarantees: `prepare()` runs `detectPersonalColumns` and `buildSnapshot`. Personal columns are left out unless the owner keeps them.
  - Validation: none on the owner side. This boundary is a policy boundary, not a security boundary. The owner controls the code.
- **Owner browser -> Worker (`POST`, `PUT`, `DELETE /api/cities`).**
  - Data: snapshot JSON (aggregates, titles, labels), bearer edit token.
  - Channel: HTTPS (assumed, A1). Cross-origin `fetch` with JSON.
  - Guarantees: per-IP rate limit (`limited()`), bearer token hash compare (`authorize()`), CORS to one origin (`withCors()`).
  - Validation: `Content-Type` must be JSON. Body cap 5 MB by header and by stream (`readBody()`). `parseSnapshot` rebuilds known fields only (`readSnapshot()`).
- **Any internet client -> Worker (`GET /api/cities/:shareId`).**
  - Data: share ID in the path. Snapshot JSON out.
  - Guarantees: ID shape check (`SHARE_ID` regex). Removed cities return 404. No rate limit. No auth (by design).
- **Worker -> D1 and R2.**
  - Data: title, token hash, R2 key, sha256, snapshot bytes.
  - Channel: Worker bindings (no network credentials in code).
  - Guarantees: parameterized SQL (`prepare(...).bind(...)`). Unique R2 key per write. D1 batch rolls back on conflict.
- **Viewer browser <- Worker (`GET`).**
  - Data: untrusted snapshot JSON.
  - Validation: `parseSnapshot` again in `createApi().get()`. Svelte text interpolation only. No `{@html}` in `apps/web/src` (grep result: none).
- **Recovery link -> viewer page -> IndexedDB.**
  - Data: edit token in the URL fragment `#key=`.
  - Guarantees: the fragment never reaches the server. `keyFromHash()` checks the shape. `replaceState()` removes it from the URL. The key is saved with `current = false`.

#### Diagram

```mermaid
flowchart LR
  subgraph Owner_device["Owner device"]
    RAW["Raw table in IndexedDB"]
    CORE["Privacy core"]
    DLG["Publish dialog"]
    KEYS["Edit keys in IndexedDB"]
  end
  subgraph Internet["Internet"]
    VIEW["Viewer page"]
    ATT["Anonymous client"]
  end
  subgraph Cloudflare["Cloudflare"]
    W["Share Worker"]
    D1["D1 metadata"]
    R2["R2 snapshots"]
  end
  RAW --> CORE
  CORE --> DLG
  DLG -->|snapshot and token| W
  DLG --> KEYS
  ATT -->|create or get| W
  VIEW -->|get by share id| W
  W --> D1
  W --> R2
```

## Assets and security objectives

| Asset | Why it matters | Objective |
| --- | --- | --- |
| Respondent answers (raw table) | Personal data. It must never leave the owner device. | C |
| Published aggregates | Can still identify a respondent in a small class. | C |
| Edit token | Full control of one city: replace content or take it down. | C, I |
| Token hash in D1 | Offline guessing is not feasible (256-bit token), but a leak still exposes metadata. | C |
| Share ID (unlisted link) | Possession equals read access. | C |
| Snapshot integrity | Viewers trust that the city shows the real results of a known club or class. | I |
| R2 storage and Worker quota | Billed to the owner. Abuse costs money and can stop the service. | A |
| Form City domain reputation | Hosted abuse content can get the domain blocked. | I, A |

## Attacker model

### Capabilities

- Any internet user can call all four API routes with no account.
- The attacker can read the public source and every limit in it.
- The attacker can use many IPs. IPv6 gives one client millions of addresses.
- A viewer can save every version of a city they can open.
- A viewer can know the class roster and who answered last.
- A person who shares a lab computer can open the browser profile of a previous user.
- An owner can run a modified client and send any JSON that passes `parseSnapshot`.

### Non-capabilities

- Nobody can guess a share ID (128 bits) or an edit token (256 bits) by brute force.
- Nobody can read R2 directly. The bucket has no public binding in config.
- Nobody can run SQL injection. All queries use bound parameters.
- Nobody can forge `CF-Connecting-IP` in production (A8).
- A viewer cannot read the raw table. It never leaves the owner device.

## Entry points and attack surfaces

| Surface | How reached | Trust boundary | Notes | Evidence |
| --- | --- | --- | --- | --- |
| `POST /api/cities` | Anonymous HTTPS | Internet -> Worker | Creates a city. 10 per minute per IP. No daily cap. | `cities.ts` `createCity`, `wrangler.jsonc` `CREATE_LIMITER` |
| `GET /api/cities/:shareId` | Anonymous HTTPS | Internet -> Worker | No rate limit. ETag and `no-cache`. | `cities.ts` `getCity` |
| `PUT /api/cities/:shareId` | Bearer token | Internet -> Worker | Adds a version. Old versions stay in R2. | `cities.ts` `updateCity` |
| `DELETE /api/cities/:shareId` | Bearer token | Internet -> Worker | Soft delete in D1, hard delete in R2. | `cities.ts` `deleteCity` |
| `OPTIONS *` | Anonymous | Internet -> Worker | Fixed preflight answer. Origin is set by `withCors`. | `index.ts` `fetch` |
| JSON body parser | Request body | Internet -> Worker | 5 MB cap, then `JSON.parse`, then `parseSnapshot`. | `cities.ts` `readBody`, `readSnapshot` |
| Snapshot validator | Worker and viewer | Untrusted JSON -> app | Limits: 500 questions, 200 options, 300 or 200 characters. | `snapshot.ts` `parseSnapshot`, `LIMITS` |
| Viewer route | Shared link | Worker -> viewer browser | Renders labels and titles as text. | `routes/c/[shareId]/+page.svelte` |
| Recovery fragment | Link in chat or email | Link -> viewer -> IndexedDB | Saves a key with no prompt. | `+page.svelte` `afterNavigate`, `publish.ts` `keyFromHash` |
| IndexedDB `shares` store | Same-origin script | Device -> app | Stores plain edit tokens. | `storage/idb.ts` `saveShareKey` |
| Worker logs | Cloudflare logs | Worker -> operator | Method, route pattern, status, duration only. | `index.ts` `console.log` |

## Top abuse paths

Each path gives the goal, the steps, and the impact. Likelihood (L), impact (I), and priority (P) follow the calibration below.

### AP-1. Fill R2 and run up cost (TM-001)

Goal: make the owner pay, or exhaust the free tier.

1. The attacker reads the 5 MB limit and the per-minute limiter in the public repo.
2. A script posts valid 5 MB snapshots at 10 per minute per IP.
3. The script rotates IPv6 addresses. Each address gets a new budget.
4. The script also sends 60 `PUT` per minute to its own cities. Each `PUT` keeps a new 5 MB object.
5. Impact: one IP alone can store about 72 GB per day. Storage cost grows with no end. No expiry exists.

L: high. The endpoint is anonymous and the code is public. I: medium. Cost and outage, but no data leak. **P: high.**

### AP-2. Read one person's value from a number question (TM-002)

Goal: learn the exact value of one respondent, for example the oldest student's age.

1. The owner publishes a city with a number question ("Age", "GPA", "Income").
2. No bin has fewer than 3 people, so `applySmallGroupRule` keeps `stats`.
3. The viewer reads `stats.min` and `stats.max` in the snapshot JSON.
4. The bin labels also start at the exact minimum and end at the exact maximum (`aggregate.ts`, `labelAt`).
5. Impact: the extreme values belong to single people. In a class, others often know who they are.

L: high. This happens by default on every number question. I: medium. One attribute of one person. **P: high.**

### AP-3. Difference two versions to read the last respondent (TM-003)

Goal: learn the answers of one known person.

1. The owner publishes version 1 with 20 responses.
2. A viewer saves the snapshot JSON.
3. One more person answers. The viewer knows who it is.
4. The owner publishes version 2 with 21 responses.
5. The viewer subtracts version 1 from version 2. Each count that grew by 1 is that person's answer.
6. Impact: the small-group rule works per snapshot. It does not protect across versions.

L: medium. It needs an update after few new responses (Q2). I: high. All answers of one known person. **P: high.**

### AP-4. Publish data that the privacy rules would block (TM-004)

Goal: publish small groups or free text, by mistake or on purpose.

1. An owner uses a modified client, an old client, or a script.
2. The snapshot has counts of 1 and 2 without `hidden`. It has options on `text` questions.
3. `parseSnapshot` checks shape only. It does not run `applySmallGroupRule`. It does not check that `text` and `date` questions have no options.
4. The Worker stores and serves the snapshot.
5. Impact: the Worker serves small groups and free text under the Form City name.

L: low to medium. Honest owners use the real client. I: high. Respondent data is exposed. **P: medium.**

### AP-5. Steal an edit key and change a trusted city (TM-005)

Goal: replace a class city with false or abusive content, or take it down.

1. A student publishes on a shared lab computer. The key stays in IndexedDB.
2. The next user opens the same browser profile. They read the key in developer tools or reopen the app.
3. Other routes: the owner pastes the recovery link in a group chat. Or a future XSS reads IndexedDB, because no CSP exists.
4. The attacker sends `PUT` with new content, or `DELETE`.
5. Impact: viewers see false results under a link they trust. There is no key rotation and no version rollback.

L: medium. Shared computers are common for students (A4). I: medium. Integrity and availability of one city. **P: medium.**

### AP-6. Host abusive or phishing text on the Form City domain (TM-006)

Goal: use Form City as free, anonymous hosting.

1. The attacker posts a valid snapshot. Titles and labels hold insults about a named student, or a phishing message.
2. The attacker sends the unlisted link to the targets.
3. Only the edit token holder can take it down. There is no report button and no operator tool.
4. Impact: harassment of a minor, or domain reputation loss. The operator must edit D1 by hand.

L: medium. Anonymous text hosting attracts abuse. I: medium. Harm to a person and to the domain. **P: medium.**

### AP-7. Unlisted link reaches the wrong people (TM-007)

Goal: read aggregates that were meant for one class.

1. A viewer forwards the link, or posts it on a public page.
2. A crawler follows it. The page adds `noindex` only after JavaScript runs.
3. The API responses have no `X-Robots-Tag`. `robots.txt` allows everything.
4. Impact: aggregates become public. The dialog warns that unlisted is not private.

L: medium. Links spread. I: low. Data is already aggregated and k-protected. **P: low.**

### AP-8. Freeze viewers with a heavy snapshot (TM-008)

Goal: hang the browser of anyone who opens a link.

1. The attacker posts a valid snapshot with 500 questions and 200 options each. That is about 4.5 MB.
2. The viewer page calls `generateCity` and renders about 100,000 units.
3. Impact: the tab freezes on low-end phones. No data is exposed.

L: low. It harms only people who open the attacker's link. I: low. **P: low.**

## Threat model table

| Threat ID | Threat source | Prerequisites | Threat action | Impact | Impacted assets | Existing controls (evidence) | Gaps | Recommended mitigations | Detection ideas | Likelihood | Impact severity | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TM-001 | Anonymous script | Network access. | Mass create and update of 5 MB snapshots from many IPs. | Storage cost, quota outage. | R2 and Worker quota | 5 MB cap (`cities.ts` `MAX_BYTES`, `readBody`). Per-minute IP limit (`wrangler.jsonc` `ratelimits`, `limited()`). | No hourly or daily cap (ADR-0006 follow-up). Full IPv6 address as key. No global cap. Old versions never pruned. No expiry. | Add a D1 counter per IP per day and a global daily create cap. Key IPv6 on the `/64` prefix. Keep only the last 2 versions in R2. Lower `MAX_BYTES` to the real 99th percentile size. Expire cities with no views after N days. | Log a daily count of creates and total bytes. Alert on R2 size growth. Set a Cloudflare billing alert. | high | medium | high |
| TM-002 | Viewer | A number question in the snapshot. | Read `stats.min`, `stats.max`, and edge bin labels. | One person's exact value. | Published aggregates | Stats drop when a bin is hidden (`smallgroup.ts`). | Exact min and max are kept when no bin is hidden. Bin labels expose them too (`aggregate.ts` `labelAt`). | In `buildSnapshot`, drop `min` and `max` from `stats`. Round bin edges to a coarse step. Keep `mean` and `median` only when `answered >= k`. | Add a test: no single respondent value appears in a number question's snapshot. | high | medium | high |
| TM-003 | Viewer | Two saved versions. Few new responses between them. | Subtract counts between versions. | All answers of one known person. | Published aggregates | k-rule per snapshot (`smallgroup.ts`). Complement suppression (`smallgroup.ts`). | No rule across versions. Old R2 versions are kept. | Store the last published `responseCount` with the key. Block an update when the change is between 1 and k-1, unless the owner confirms. Delete old R2 objects. | Count updates with a small response change. | medium | high | high |
| TM-004 | Owner with a modified or old client | Ability to send JSON. | Post counts below k, or options on text questions. | Small groups or free text published. | Published aggregates | `parseSnapshot` rebuilds known fields and checks shapes (`snapshot.ts`). | The Worker does not re-apply the privacy rules. | In `readSnapshot`, run `applySmallGroupRule` on the parsed aggregates. Reject options for `text` and `date` questions. Reject visible counts in 1..k-1. | Count `invalid_snapshot` rejections by reason (no content). | low | high | medium |
| TM-005 | Person with device or link access | Shared computer, leaked recovery link, or XSS. | Read the edit key, then `PUT` or `DELETE`. | City content replaced or removed. | Edit token, snapshot integrity | 256-bit token, hash at rest, constant-time compare (`ids.ts`). Fragment removed from URL (`+page.svelte`). Text-only rendering. | No CSP. No "forget this key" control. No key rotation. No restore of an older version. | Add a CSP through a `_headers` file (`script-src 'self'`, `frame-ancestors 'none'`). Add "Remove the edit key from this device". Add a rotate-token route. Allow restore of the previous version. | Log updates per city per hour (counts only). | medium | medium | medium |
| TM-006 | Anonymous abuser | Network access. | Host abusive or phishing text in titles and labels. | Harm to a person, domain block. | Domain reputation | Label and title length limits (`LIMITS`). Text-only rendering. | No report path. No operator take-down tool. | Add an operator script that sets `removed_at` by share ID. Add a "Report this city" link and an abuse email. | Watch abuse reports. | medium | medium | medium |
| TM-007 | Viewer or crawler | A forwarded link. | Open or index an unlisted city. | Wider audience than planned. | Share ID, aggregates | 128-bit IDs (`ids.ts`). Dialog note (`Publish.svelte` `unlisted-note`). Client `noindex` meta. | API sends no `X-Robots-Tag`. `noindex` needs JavaScript. | Add `X-Robots-Tag: noindex` to Worker responses. Add `Referrer-Policy: no-referrer` to the static site. | none needed | medium | low | low |
| TM-008 | Anonymous abuser | Network access. | Post a valid, very large city. | Viewer tab freezes. | Viewer availability | `LIMITS` caps questions and options. | No total cap on units (questions times options). | Cap total options per snapshot in `parseSnapshot`, for example 5,000. | none needed | low | low | low |

## Existing controls with evidence

| Control | Evidence |
| --- | --- |
| Share ID is 128 random bits, base64url, 22 characters. | `apps/worker/src/ids.ts` `newShareId` |
| Edit token is 256 random bits. D1 keeps only SHA-256. | `ids.ts` `newEditToken`, `hashToken`; `cities.ts` `createCity` |
| Constant-time compare of fixed-length hashes. | `ids.ts` `safeEqual`; `cities.ts` `authorize` |
| Removed cities return 404 for read, update, and delete. | `cities.ts` `getCity` (`removed_at IS NULL`), `authorize` |
| Share ID shape check before any query. | `cities.ts` `SHARE_ID` |
| Parameterized SQL everywhere. | `cities.ts` (`prepare(...).bind(...)`) |
| Body cap by header and by stream. | `cities.ts` `readBody` |
| JSON content type forces a CORS preflight. A foreign site cannot post blind. | `cities.ts` `readBody`; `index.ts` `withCors` |
| Server stores the rebuilt snapshot, not raw input. | `cities.ts` `readSnapshot`; ADR-0006 |
| Token check happens before the body is read on `PUT`. | `cities.ts` `updateCity` |
| Unique R2 key per write. Conflicts give 409. | `cities.ts` `r2Key`, `updateCity` |
| Generic 500 message. No stack trace leaves the Worker. | `index.ts` `fetch` |
| Logs hold method, route pattern, status, and duration only. | `index.ts` `console.log`, `match` |
| Client shows fixed messages, never server text. | `apps/web/src/lib/share/api.ts` `MESSAGES`, `failure` |
| Client validates every response, including `get`. | `api.ts` `createApi` |
| Personal columns are left out by default. | `publish.ts` `prepare`; `core/src/personal.ts` |
| Small-group rule with complement suppression. Hidden labels and IDs are replaced. | `core/src/smallgroup.ts`; `core/src/snapshot.ts` `buildSnapshot` |
| Text and date questions publish counts only. Keyword themes are never published. | `snapshot.ts` `COUNT_ONLY`, `buildSnapshot` |
| No timestamp column and no source file name. | `snapshot.ts` `buildSnapshot` |
| Recovery key travels in the fragment and leaves the URL at once. | `publish.ts` `recoveryLink`, `keyFromHash`; `+page.svelte` `afterNavigate` |
| Damaged storage records are ignored. | `storage/share.ts` `parseShareKey`; `storage/saved.ts` `parseSaved` |
| No `{@html}` or `innerHTML` in the web app or packages. | grep of `apps/web/src`, `packages/*/src` |

## Gaps and concrete fixes

Ordered by priority. Each fix names the file to change.

1. **Durable quotas (TM-001).** Add a `quotas` table in a new D1 migration. Count creates per IP prefix per day in `cities.ts`. Add a global daily cap from an env var. Key IPv6 on `/64` in `limited()`.
2. **Version pruning (TM-001, TM-003).** In `updateCity`, delete R2 objects older than the previous version. Keep D1 rows for audit.
3. **Number stats leak (TM-002).** In `buildSnapshot`, remove `min` and `max`. Round number bin edges in `aggregate.ts`. Add a test.
4. **Difference attack (TM-003).** Save the published `responseCount` in `ShareKey`. In `Publish.svelte`, warn or block when the change is 1 to k-1.
5. **Server-side privacy rules (TM-004).** In `readSnapshot`, apply `applySmallGroupRule` and reject options on `text` and `date` questions. Keep the rule in `packages/core`.
6. **CSP and headers (TM-005, TM-007).** Add `apps/web/static/_headers` with a CSP, `frame-ancestors 'none'`, and `Referrer-Policy: no-referrer`. The inline theme script needs a hash in `script-src`.
7. **Key hygiene (TM-005).** Add "Remove the edit key from this device" to the dialog. Add `POST /api/cities/:id/rotate`. Warn about shared computers in the dialog.
8. **Operator take-down (TM-006).** Add a script that sets `removed_at` and deletes R2 objects by share ID. Add an abuse contact.
9. **Robots header (TM-007).** Add `X-Robots-Tag: noindex` and `X-Content-Type-Options: nosniff` in `withCors()`.
10. **Total size cap (TM-008).** Cap total options in `parseSnapshot`.
11. **Deploy config.** `ALLOWED_ORIGIN` defaults to `http://localhost:5173` in `wrangler.jsonc`. Set the real origin in the production environment. If observability is turned on, check that request URLs with share IDs are not kept.
12. **Orphan objects (low).** A `PUT` that races a `DELETE` can leave one R2 object for a removed city. A crash between the R2 put and the D1 batch can do the same. Add a periodic sweep.

## PLAN 11.3 coverage by tests

| PLAN 11.3 row | Test? | Test file and name |
| --- | --- | --- |
| Raw data leaks | Yes | `packages/core/src/snapshot.test.ts`: "no text cell appears in the snapshot JSON", "no timestamp column, no source file name, no raw text", "strips unknown fields". `apps/worker/test/cities.test.ts`: "round trips: the stored snapshot equals the parseSnapshot output". `apps/web/e2e/share.test.ts`: "publish shows the link, saves the key, then updates and takes down" (body does not contain a name). |
| Small groups identify people | Partial | `packages/core/src/smallgroup.test.ts`: "hides options with 0 < count < 3 and flags them", "a visible total minus visible counts never reveals a hidden count below k", "drops numeric stats only when a bucket is hidden". `snapshot.test.ts`: "hides small groups and replaces their label and id". `share.test.ts` checks `report-hidden`. Not tested: number min and max (TM-002), versions (TM-003), Worker enforcement (TM-004). |
| Personal data columns | Yes | `packages/core/src/personal.test.ts`: "finds email, phone, and name by header", "finds Arabic headers", "finds a phone column by cells, with Arabic digits and separators". `snapshot.test.ts`: "removes personal columns and reports why". `apps/web/src/lib/share/publish.test.ts`: "personal columns are left out by default, with a reason". |
| Guessable links | Yes | `apps/worker/test/ids.test.ts`: "makes 22 character base64url share ids that do not repeat". `share.test.ts` checks `unlisted-note` text. |
| Unauthorized edits | Yes | `cities.test.ts`: "answers 401 for a wrong token and writes nothing", "answers 401 with no token", "needs the right token" (delete), "keeps only the token hash in D1". `ids.test.ts`: "compares strings with safeEqual". `apps/web/e2e-live/share-live.test.ts`: "the real Worker refuses a wrong edit key". |
| Abuse (size, rate, quotas) | Partial | `cities.test.ts`: "rejects a body over 5 MB by Content-Length", "rejects a body over 5 MB by actual bytes", "answers 429 with Retry-After on create, keyed by client IP", "limits updates and deletes with the update limiter". Not tested: quotas. They are not built (ADR-0006 follow-up). |
| XSS through labels | No | No test renders a hostile label in the shared view. `apps/web/src/lib/storage/saved.test.ts` "a script in a title stays plain text and is not executed anywhere in this module" covers only the file module. OG images do not exist yet. |
| Secrets in the frontend | No | No test. No secret exists yet: the Worker has no secret bindings. Add a CI check that the web build holds no `PUBLIC_` secret and no key pattern. |

Spec story 20 (no rows, answers, or tokens in logs) also has no test. A Worker test can spy on `console.log` and assert that no share ID or token appears.

## Criticality calibration

- **Critical:** raw responses or edit tokens leave the device or the Worker in bulk. Examples: a bug that uploads the raw table; a route that returns `edit_token_hash` for any city; R2 made public with a listing.
- **High:** one respondent's answer is exposed by default, or cost can grow with no bound. Examples: TM-002 number extremes; TM-003 version difference; TM-001 unbounded storage.
- **Medium:** exposure needs owner action, device access, or a modified client. Examples: TM-004 rules skipped by a script; TM-005 key theft on a shared computer; TM-006 abuse hosting.
- **Low:** limited data or limited victims. Examples: TM-007 link indexing of aggregates; TM-008 viewer tab freeze; orphan R2 objects.

## Focus paths for security review

| Path | Why it matters | Related Threat IDs |
| --- | --- | --- |
| `apps/worker/src/cities.ts` | All handlers, body cap, auth, rate limits, storage. | TM-001, TM-004, TM-005 |
| `apps/worker/wrangler.jsonc` | Limiter windows, CORS origin, bindings. | TM-001 |
| `packages/core/src/snapshot.ts` | Builder decides what leaves the device. Validator gates the Worker. | TM-002, TM-004, TM-008 |
| `packages/core/src/smallgroup.ts` | k-rule and when stats survive. | TM-002, TM-003 |
| `packages/core/src/aggregate.ts` | Number bin labels carry exact extremes. | TM-002 |
| `apps/web/src/lib/share/Publish.svelte` | Owner choices, key display, update flow. | TM-003, TM-005 |
| `apps/web/src/routes/c/[shareId]/+page.svelte` | Renders untrusted data. Saves recovery keys. | TM-005, TM-007, TM-008 |
| `apps/web/src/lib/storage/idb.ts` | Plain edit tokens at rest. | TM-005 |

## Quality check

- All entry points found are in the entry point table: four routes, health, preflight, parser, viewer, fragment, storage, logs.
- Each trust boundary appears in at least one threat.
- Runtime is separate from CI and tests. Tests are cited only as evidence.
- The owner gave no answers. Assumptions A1 to A9 and questions Q1 to Q3 stand in.
- No code was changed. No secrets were found or printed.
