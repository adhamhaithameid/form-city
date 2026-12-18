# Form City security best practices report

Full security scan of 2026-12-18, branch `main` at 880f1f3, with the parked share engine on branch `production`. Languages and frameworks: TypeScript, SvelteKit 5 (static), Three.js/Threlte, a Cloudflare Worker (parked), pnpm workspaces, GitHub Actions. Guidance applied: the JavaScript/TypeScript frontend and web-server security specs, the hardening checklist, and the repo's own rules in CLAUDE.md. Companion document: [form-city-threat-model.md](form-city-threat-model.md).

> **Status after PR #30.** This report describes `main` at 880f1f3, before the fixes. Evidence lines and paths below are from that commit.
>
> | Finding | Status |
> |---|---|
> | SBP-1 CSP | Fixed. `apps/web/scripts/make-headers.mjs` writes `build/_headers` after every build. Not yet checked on the deployed host. |
> | SBP-2 Off-registry dependency | Open. Needs an owner decision. |
> | SBP-3 File-size cap | Fixed on every open path. Paste, cell length, XLSX rows, and table size are also capped. |
> | SBP-4 Action tags | Fixed. Actions are pinned to commit SHAs. |
> | SBP-5 Shared file carries raw table | Open by design. |

## Executive summary

No critical or high findings. The codebase handles untrusted input better than most production apps: every external surface validates and rebuilds input field by field, telemetry is allowlist-scrubbed and off by default, no secrets exist in the tree or the 114-commit history, and `pnpm audit` reports no known vulnerabilities. The findings below are one missing defense-in-depth control (CSP), one inconsistent input cap, two supply-chain hygiene items, and one designed privacy behavior worth a second thought.

## Medium

### SBP-1: No Content Security Policy is delivered by the app

- Severity: Medium
- Location: `apps/web/src/app.html` (no `meta` policy), `apps/web/static/` (no `_headers` file), `production` branch (`apps/web/static/` also has no `_headers`).
- Evidence: The app shell contains one inline script (the pre-paint theme bootstrap, `app.html:6-12`) and no CSP meta tag. Cloudflare static assets serve headers from a `_headers` file, which does not exist on either branch.
- Impact: CSP is the second line of defense against XSS. No sink is reachable today (see SBP-5), but one future regression would land with no mitigation behind it.
- Fix: Add `apps/web/static/_headers` with a policy such as `default-src 'self'; script-src 'self' 'sha256-<hash of the theme script>'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' <telemetry hosts when enabled>; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`, plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. SvelteKit injects inline styles for transitions, hence `unsafe-inline` limited to styles; prefer nonces if that offends. Verify in the deployed site's DevTools, since the edge owns the final headers.

### SBP-2: The one off-registry dependency cannot be audited by tooling

- Severity: Medium
- Location: `apps/web/package.json:47` (`"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"`).
- Evidence: The package installs from the SheetJS CDN, not npm. `pnpm audit` and Dependabot cover npm advisories; this tarball sits outside that loop. The lockfile does pin its SHA-512 integrity (`pnpm-lock.yaml`, `resolution: {integrity: sha512-oLDq3...}`), so a silent CDN swap fails the install. Version 0.20.3 contains the fixes for the known SheetJS advisories (prototype pollution CVE-2023-30533, ReDoS GHSA-...-4w26).
- Impact: Reduced supply-chain visibility for the dependency that parses the least-trusted file format (XLSX).
- Fix: Acceptable as pinned. Track SheetJS releases manually or move to an npm mirror of 0.20.3 if one is published; re-check the integrity pin at each bump.

## Low

### SBP-3: File-size cap missing on two of the three file-open paths

- Severity: Low
- Location: `apps/web/src/lib/wizard/Wizard.svelte:70` and `:77`.
- Evidence: The XLSX path checks `f.size > MAX_BYTES` before reading (`Wizard.svelte:106`, `apps/web/src/lib/wizard/xlsx.ts:6`). The CSV path (`Wizard.svelte:70`) and the `.formcity` path (`Wizard.svelte:77`, via `fromFile` in `apps/web/src/lib/storage/saved.ts:61`) call `file.text()` with no cap; `parseSaved` enforces its row and column limits only after the full read and `JSON.parse`.
- Impact: A multi-gigabyte file hangs or crashes the tab, and no per-cell length limit exists on the import paths, so one multi-megabyte cell reaches the DOM (tooltips, tables, detail sheet). Self-inflicted or a prank; no persistence, no data exposure.
- Fix: One line in the shared file handler: reject `f.size > MAX_BYTES` (10 MB) before reading, for every mode. A per-cell cap (for example 1,000 characters) belongs in `packages/core/src/parse.ts`, applied after parsing.

### SBP-4: GitHub Actions pinned by tag, not by commit SHA

- Severity: Low
- Location: `.github/workflows/ci.yml` (`actions/checkout@v7`, `actions/setup-node@v7`, `pnpm/action-setup@v6`, `actions/upload-artifact@v7`).
- Impact: A compromised action tag would run in CI with the workflow's token. Permissions are already minimal (`contents: read`), which bounds the blast radius.
- Fix: Pin each action to a full commit SHA; Dependabot keeps SHAs current the same way it handles tags.

### SBP-5: Designed behavior — a shared `.formcity` file carries the raw table

- Severity: Low (by design; documented here so it stays a decision)
- Location: `apps/web/src/lib/storage/saved.ts:15-23` (`SavedProject` holds `table: RawTable`).
- Evidence: Share-by-file sends the full raw table, including timestamps and free-text answers, to whoever receives the file. The privacy rules in `packages/core/src/snapshot.ts` (`buildSnapshot`, `checkPublishable`) apply only to the parked publish path and have no caller on `main`.
- Impact: A recipient of a shared city holds every person's answers, not just the aggregate view. The share dialog warns; that is the entire control.
- Fix, when share work resumes: route "share a city" through `buildSnapshot` with `detectPersonalColumns`, which already exists and is fully tested. The raw-table file remains appropriate as a personal save format.

## Verified clean

- **Secrets**: no key-shaped strings in the tracked tree or in the full history of all branches; `apps/worker/.dev.vars` on `production` holds only `ALLOWED_ORIGIN`, documented as non-secret.
- **Dependencies**: `pnpm audit` clean (prod and dev); `allowBuilds` limited to esbuild; frozen-lockfile installs in CI.
- **XSS sinks**: zero uses of `{@html}`, `innerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or `new Function` in app and package source; all user text renders through Svelte auto-escaping as required by CLAUDE.md.
- **Telemetry**: two hand-written senders, no third-party SDK; allowlist scrubber drops error messages, query strings, fragments, and unknown properties; `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`; off unless build-time keys exist; honors DNT.
- **Parked Worker**: fail-closed CORS, 1.5 MB streaming body cap, `parseSnapshot` + `checkPublishable` re-validation server-side, SHA-256-hashed edit tokens with constant-time compare, 128-bit share ids, per-client (IPv6 /64) and global quotas, transactional D1 batches with parameterized statements only, no raw paths in logs.
- **CI**: runs lint, typecheck, unit tests, build, and Playwright on three browsers on every PR; e2e includes axe accessibility checks and a monitoring test that asserts what telemetry may send.

## Ownership (git history, 12-month window)

One developer owns every file (593 of 593 touches). Bus factor is 1 across the whole repo; the sensitivity-tagged sections of the ownership map (auth, crypto, secrets patterns) return no orphaned files and no hidden owners. For a solo project this is expected; the written decisions (CLAUDE.md, ADRs, this report) are the mitigation. Artifacts: `ownership-map-out/` (untracked; delete or gitignore after use).
