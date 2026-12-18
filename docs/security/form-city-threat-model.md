# Form City threat model

Repo-grounded threat model for `adhamhaithameid/form-city`, branch `main` at commit 880f1f3, plus the parked share engine on branch `production`. Written 2026-12-18. Evidence anchors name repo paths and symbols. Every claim below was checked against the source on the day of writing.

> **Status after PR #30.** The text below describes `main` at 880f1f3. Two rows are now fixed: TM-001 (a CSP and security headers ship from `build/_headers`) and TM-002 (every file mode checks size before reading; paste, cell length, and table size are capped). Line numbers in the evidence anchors refer to the old commit.

## Scope and assumptions

In scope:

- Runtime on `main`: the SvelteKit static app (`apps/web`) and the pure packages (`packages/core`, `packages/city`). Deployment target: Cloudflare static assets.
- Runtime on `production` (parked, owner decision 2026-12-18): the share Worker (`apps/worker`) with D1, rate limiter bindings, and edge caching.
- Build and CI: pnpm workspace, GitHub Actions (`.github/workflows/ci.yml`).

Out of scope:

- `prototype/v0.0.1/` (frozen demo, CDN scripts, not deployed).
- `graphify-out/`, `floorplan/`, agent tooling, and this repository's own git hosting.
- Google Sheets or any live form connector: none exists on `main` (the source kinds are `csv`, `xlsx`, `paste`, `sheet`; `packages/core/src/types.ts`).

Assumptions (confirmed by the owner on 2026-12-18):

- The site deploys to Cloudflare; edge configuration lives on the `production` branch.
- The threat model must cover both the client-only app and the parked Worker.
- No authentication exists anywhere. The app is public, `noindex`, and holds no accounts.

Open questions that would change the ranking:

- If the Worker share engine returns to production, TM-005 to TM-008 move from "parked" to "live".
- If a real form connector (Google Sheets) is ever added, its OAuth scope becomes the top asset and this model needs a new boundary.

## System model

### Primary components

- `apps/web`: Svelte 5 on SvelteKit 3, with Threlte/Three.js as a static site. Import wizard (CSV, XLSX, pasted cells, `.formcity` files) in a Web Worker. City explorer, table view, timeline replay. Persistence: IndexedDB and file downloads. Telemetry: two hand-written senders, off unless build-time keys exist.
- `packages/core`: parsing, type detection, aggregation, privacy rules, snapshot build and validation. Pure TypeScript, no DOM.
- `packages/city`: deterministic city generation from a seeded RNG. Pure TypeScript.
- `apps/worker` (production branch): a Cloudflare Worker exposing `/api/cities` CRUD over D1. 1.5 MB snapshot cap, per-client and global quotas, hashed edit tokens, edge cache with ETag.

### Data flows and trust boundaries

- Person → import wizard: CSV/XLSX text, pasted cells, or `.formcity` JSON. Channel: browser file picker or drag-and-drop. Guarantees: size cap of 10 MB for XLSX (`apps/web/src/lib/wizard/xlsx.ts:6`) and text (`apps/web/src/lib/wizard/wizard.ts:32`); RFC 4180 parser; type detection; row and column caps on project files (`apps/web/src/lib/storage/saved.ts`); all text rendered through Svelte auto-escaping. Gap: the CSV and `.formcity` modes read `file.text()` with no size cap (`apps/web/src/lib/wizard/Wizard.svelte:70`), and no cap exists on a single cell's length, so one huge cell reaches the DOM.
- `.formcity` file → wizard: untrusted JSON. Guarantees: `parseSaved` rebuilds the record field by field with row, column, and length caps (`apps/web/src/lib/storage/saved.ts:40`).
- URL fragment → explorer: `#district-2/question-5`. Channel: `location.hash`. Guarantees: strict regex, stale or bad input falls back to the city view (`apps/web/src/lib/explorer/explorer.ts:20`).
- Owner's device → telemetry: Sentry envelope and PostHog capture. Channel: `fetch`, no credentials, no referrer. Guarantees: allowlist scrubber drops messages, URLs beyond origin-plus-shape, and all free text (`apps/web/src/lib/telemetry/scrub.ts`); off unless build-time keys are set (`apps/web/vite.config.ts:9`); honors Do Not Track.
- Browser edge → app: static assets from Cloudflare. Guarantees in this repo: none set (`apps/web/src/app.html` has no CSP meta; no `_headers` file exists on `main` or `production`). See TM-001.
- Owner → Worker (parked): REST with share id and edit token. Channel: HTTPS fetch. Guarantees: fail-closed CORS allowlist (`apps/worker/src/index.ts`, `allowedOrigin`), 1.5 MB streaming body cap, `parseSnapshot` plus `checkPublishable` re-validation, hashed tokens compared in constant time (`apps/worker/src/ids.ts`), D1 rate-limiter and quotas (`apps/worker/src/quota.ts`). The publish client lives on the `production` branch; the app on `main` has no publish code.
- Worker → D1: parameterized statements only; every write runs in one `DB.batch` transaction.

#### Diagram

```mermaid
flowchart LR
  owner["Owner browser"] -->|files paste hash| app["Static app on Cloudflare"]
  app -->|scrubbed events| tel["Sentry and PostHog"]
  app -->|snapshot with edit token| worker["Share Worker parked"]
  viewer["Viewer browser"] -->|share id link| worker
  worker -->|parameterized SQL| d1["D1 database"]
  worker -->|cached bodies| edge["Edge cache"]
```

## Assets and security objectives

| Asset | Why it matters | Objective |
| --- | --- | --- |
| Raw survey rows on a device (IndexedDB, open tab) | Free-text answers, names, timestamps; full PII of a survey population | Confidentiality |
| Published snapshot in D1 (parked) | The only copy of a shared city; deleting it is data loss for the owner | Integrity, availability |
| Edit token (hashed at rest) | Full write and delete power over one shared city | Confidentiality, integrity |
| Viewer privacy (small groups) | A leaked small group can out a person in a classroom survey | Confidentiality |
| Telemetry allowlist | One slip sends survey text to a third party | Confidentiality |
| Build pipeline | A poisoned dependency ships to every visitor | Integrity |

## Attacker model

### Capabilities

- A remote attacker can host or send a crafted CSV, XLSX, or `.formcity` file and convince a person to open it. This is the main attacker position: the app's whole purpose is opening other people's data files.
- A remote attacker can serve a page that links to a shared city URL (on the parked engine) and can guess nothing about 128-bit share ids.
- A network attacker can observe HTTPS-encrypted traffic only.
- A malicious or compromised npm package or CDN tarball enters through the build (Dependabot runs weekly; two bumps were open on 2026-12-18, none merged into `main` yet).

### Non-capabilities

- No attacker can reach IndexedDB or localStorage of another origin, or of another device, without local access or a separate XSS bug.
- No authenticated roles exist to escalate: there are no accounts.
- On `main` there is no server, so there is no server-side attack surface at all.
- The parked Worker stores no credentials beyond hashed edit tokens, so there is no credential database to steal.

## Entry points and attack surfaces

| Surface | How reached | Trust boundary | Notes | Evidence |
| --- | --- | --- | --- | --- |
| CSV / TSV / paste import | File picker, drag-and-drop, clipboard | Person's file → parser | Sniffed delimiter, quotes, BOM; blank rows dropped | `packages/core/src/parse.ts` |
| XLSX import | File picker | Person's file → SheetJS parser | 10 MB cap; parsed in a Web Worker | `apps/web/src/lib/wizard/xlsx.ts` |
| `.formcity` file open | File picker, drag-and-drop | Person's file → wizard | Shape-validated rebuild; unbounded pre-read | `apps/web/src/lib/wizard/Wizard.svelte:77` |
| URL fragment | Link share | Web → explorer state | Regex, stale-safe fallback | `apps/web/src/lib/explorer/explorer.ts:20` |
| Web Worker messages | Same-origin only | App ↔ worker | Own protocol, id-matched replies | `apps/web/src/lib/wizard/pipeline.ts` |
| Telemetry senders | Build-time keys only | App → third parties | Allowlist scrubber, DNT, off by default | `apps/web/src/lib/telemetry/` |
| Worker REST API (parked) | HTTPS, six routes | Internet → Worker → D1 | Fail-closed CORS, quotas, re-validation | `apps/worker/src/index.ts` |
| Build (pnpm, GitHub Actions) | Lockfile install | Internet → every visitor | Frozen lockfile, integrity hash on the SheetJS tarball, `allowBuilds` only for esbuild | `pnpm-workspace.yaml`, `pnpm-lock.yaml` |

## Top abuse paths

1. **XSS through an answer label.** Attacker crafts a CSV whose cell text is a script payload → victim imports it → labels render in tooltips, tables, and the detail sheet → impact would be script execution in the app origin. Mitigated today: Svelte escapes all text, the repo bans `{@html}` with user data (CLAUDE.md), and a repo-wide grep finds no HTML sink. Residual: no CSP is delivered, so one future sink has no second line of defense (TM-001).
2. **Tab crash by oversized project file.** Attacker sends a multi-gigabyte `.formcity` file → wizard reads it with `file.text()` unbounded → the tab runs out of memory. Self-limiting to the victim's machine; no persistence (TM-002).
3. **Full-dataset leak by sharing the project file.** Owner downloads a `.formcity` file to share a city → the file holds the raw table, including timestamps and free text, by design (`apps/web/src/lib/storage/saved.ts:14`) → whoever receives it holds every person's answers. The share dialog warns; the privacy hiding applies only to the parked publish path (TM-003).
4. **Telemetry slip.** A future change passes survey text into an event property → the scrubber's allowlist drops unknown properties, so the slip is caught unless someone edits the scrubber itself. DNT and default-off bound the exposure (TM-004).
5. **Unauthorized city edit (parked).** Attacker learns or guesses an edit token → 256 random bits, stored only as a SHA-256 hash, compared in constant time. Guessing is infeasible; leaking requires the owner's own browser (TM-005).
6. **Share-id scraping (parked).** Attacker sweeps `/api/cities/:id` → 128-bit ids give no foothold; GET has no rate limit but enumeration is computationally hopeless. Impact limited to unlisted-by-link cities, which is the documented design (TM-006).
7. **Storage or cost abuse (parked).** Attacker scripts city creation → per-client daily cap of 50 keyed by IPv4 or IPv6 /64, global cap of 500, 3 GB storage ceiling, 1.5 MB body cap, and a Cloudflare rate-limiter binding (`apps/worker/src/quota.ts`). A refused create costs almost nothing (TM-007).
8. **Privacy bypass at publish time (parked).** A modified client skips `buildSnapshot` and posts raw aggregates → the Worker re-runs `parseSnapshot` and `checkPublishable` and refuses small groups, min/max stats, and complement leaks down to k = 3 (`packages/core/src/snapshot.ts:323`) (TM-008).
9. **Build compromise.** A malicious release of a dependency, or a hijacked SheetJS CDN tarball → lockfile pins an integrity hash for the tarball; `pnpm audit` is clean today; Dependabot is on; install scripts are denied except esbuild (`pnpm-workspace.yaml`). Residual: audits cannot see a brand-new malicious package (TM-009).

## Threat model table

| Threat ID | Threat source | Prerequisites | Threat action | Impact | Impacted assets | Existing controls (evidence) | Gaps | Recommended mitigations | Detection ideas | Likelihood | Impact severity | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TM-001 | Remote file attacker | None beyond a crafted import | Inject markup through cell text | XSS in the app origin if any sink appears | Raw rows, viewer trust | Svelte auto-escaping; `{@html}` ban; pure-package lint rules (`eslint.config.js`); repo grep: zero HTML sinks | The app delivers no CSP: `app.html` has no meta policy and no `_headers` file exists on `main` or `production` | Add `_headers` with `script-src 'self'` plus a hash for the theme bootstrap script, `connect-src 'self'` plus telemetry hosts, `frame-ancestors 'none'`; verify at the edge | CSP report-uri once the policy ships | Low | High | Medium |
| TM-002 | Remote file attacker | Victim opens a giant file | Exhaust tab memory on `.text()` and `JSON.parse` | Tab hang or crash, no persistence | Availability of one session | XLSX path caps at 10 MB (`apps/web/src/lib/wizard/xlsx.ts:6`); `parseSaved` caps rows and columns after parse | CSV and `.formcity` modes read `file.text()` before any cap (`apps/web/src/lib/wizard/Wizard.svelte:70`) | Check `f.size > MAX_BYTES` before reading in every file mode; one line | None needed; e2e test with an oversized fixture | Low | Low | Low |
| TM-003 | Recipient of a shared file | Owner shares a `.formcity` file | Read the raw table inside it | Full survey leak, including free text and timestamps | Raw rows | Share dialog warning; documented manual-share decision (CLAUDE.md); privacy hiding exists for the publish path only | The open flow does not remind the receiver that raw answers ride along; no redaction option | Offer a "share without text answers" export that routes through `buildSnapshot` from `packages/core/src/snapshot.ts`, which is already built and tested but unused on `main` | None; local by design | Medium | High | Medium |
| TM-004 | Operator misconfiguration | Build-time keys set | Send survey text to Sentry or PostHog | Third-party PII exposure | Raw rows | Allowlist scrubber (`apps/web/src/lib/telemetry/scrub.ts`); no SDKs; DNT honored; off by default | The scrubber is hand-written; a rewrite could reintroduce leakage | Keep the property allowlist as the only path; add a unit test that feeds a hostile event shape | Review PostHog ingress for unexpected properties quarterly | Low | Medium | Low |
| TM-005 | Remote attacker (parked) | None | Edit or delete a city without the token | Data loss for one shared city | Published snapshot | 256-bit token, SHA-256 at rest, constant-time compare (`apps/worker/src/ids.ts:safeEqual`), versioned rows, idempotent delete | None found | None | Log unmatched auth failures per share id | Low | Medium | Low |
| TM-006 | Remote attacker (parked) | None | Enumerate share ids | View unlisted cities | Viewer privacy | 128-bit random ids (`apps/worker/src/ids.ts:newShareId`); `SHARE_ID` regex | GET endpoints have no rate limiter | Acceptable as is; add the limiter binding to GET only if abuse appears | Edge analytics on 404 bursts | Low | Low | Low |
| TM-007 | Remote attacker (parked) | None | Flood creates or updates | Cost and storage exhaustion | D1 quota, Worker bill | Client cap 50/day (IPv6 /64 keyed), global 500/day, 3 GB ceiling, 1.5 MB body cap, transactional counters (`apps/worker/src/quota.ts`), plus a Cloudflare rate-limiter binding declared in `apps/worker/wrangler.jsonc` and consumed in `apps/worker/src/cities.ts` | Global cap shared state means one noisy day for many users pauses sharing | None; the 503 message already explains | Cloudflare Worker analytics on 429 and 503 counts | Medium | Low | Low |
| TM-008 | Malicious client (parked) | Modified publish client | Publish aggregates that leak a small group | Person-level exposure in a shared city | Viewer privacy | Server-side `parseSnapshot` + `checkPublishable` (`apps/worker/src/cities.ts:readSnapshot`); complement rule; `MIN_NEW_RESPONSES = 3` blocks version-diffing | Complement rule needs exclusive kinds; multi questions sum above `answered`, which the rule handles by design | None | Snapshot validation failure counter | Low | Medium | Low |
| TM-009 | Supply chain | New malicious release or typosquat | Ship code to every visitor | Full site compromise | Build pipeline | Frozen lockfile in CI; integrity hash on the SheetJS tarball (`pnpm-lock.yaml`); `pnpm audit` clean 2026-12-18; Dependabot; `allowBuilds` limited to esbuild; CI runs lint, typecheck, tests, build on every PR | GitHub Actions pinned by tag, not SHA; `pnpm audit signatures` not run | Pin actions by full commit SHA; add a periodic `pnpm audit signatures` job | Dependabot alerts; CI green required to merge | Low | High | Medium |
| TM-010 | Local attacker | Access to the victim's device or unlocked browser | Read IndexedDB survey rows | Local data exposure | Raw rows | IndexedDB is same-origin only; nothing leaves the device | Plain, unencrypted at rest; browser profiles without OS encryption are readable | Document the expectation; do not add encryption without a real threat | None | Low | Low | Low |

## Criticality calibration

For this repository, judged against the assets above:

- **Critical** would be: script execution in the app origin from imported data; survey text reaching a third party; a way to edit or read a shared city without its token.
- **High** would be: any DOM sink reachable from import text; a privacy rule that a crafted snapshot can bypass; a build step that runs third-party install scripts.
- **Medium** would be: a missing defense-in-depth control with no reachable sink today (CSP); a designed behavior that leaks more data than a user expects (raw `.formcity` sharing).
- **Low** would be: self-inflicted tab hangs; local device exposure; missing rate limit on an endpoint whose ids cannot be enumerated.

## Focus paths for security review

| Path | Why it matters | Related Threat IDs |
| --- | --- | --- |
| `packages/core/src/parse.ts` | First code to touch every imported byte; delimiter and quote edge cases live here | TM-001 |
| `packages/core/src/snapshot.ts` | The privacy rule and the untrusted-JSON rebuild; the Worker depends on both | TM-008, TM-003 |
| `apps/web/src/lib/storage/saved.ts` | The `.formcity` file validator; the only guard on shared project files | TM-002, TM-003 |
| `apps/web/src/lib/telemetry/scrub.ts` | The single choke point between the app and third parties | TM-004 |
| `apps/web/src/lib/wizard/Wizard.svelte` | All file-reading paths, including the uncapped ones | TM-002 |
| `apps/worker/src/cities.ts` (production) | Publish, update, delete; auth, validation, and quotas meet here | TM-005 to TM-008 |
| `pnpm-lock.yaml` | Integrity pin for the one off-registry tarball | TM-009 |

## Notes on use

- The Worker findings describe the parked engine as of the `production` branch tip; re-verify them before any un-parking.
- The single-developer ownership of every file (bus factor 1, ownership map of 2026-12-18) is a project fact, not a control; the written docs are the mitigation.
