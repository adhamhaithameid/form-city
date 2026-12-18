# ADR-0002: Stack and versions

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

`docs/PLAN.md` section 3.3 names the stack. It asks us to pin each dependency to its latest stable version on setup day. This file records the versions.

## Decision

Monorepo with `pnpm` workspaces. TypeScript `strict` everywhere. Versions below are the resolved versions in `pnpm-lock.yaml` on 2026-12-15.

| Area | Package | Version |
| --- | --- | --- |
| Package manager | pnpm | 12.15.0 |
| Runtime (dev and CI) | Node.js | 24 (`.nvmrc`). The Workers test pool needs 22.15 or later. |
| Language | typescript | 6.0.3 |
| App | svelte | 5.61.0 |
| App | @sveltejs/kit | 3.5.3 |
| App | @sveltejs/adapter-static | 4.0.1 |
| App | @sveltejs/vite-plugin-svelte | 7.3.3 |
| Build | vite | 8.4.3 |
| Styles | tailwindcss, @tailwindcss/vite | 4.3.5 |
| 3D | three | 0.187.0 |
| 3D | @threlte/core | 8.7.0 |
| 3D | @threlte/extras | 9.23.0 |
| Unit tests | vitest | 5.1.2 |
| E2E tests | @playwright/test | 1.66.0 |
| Lint | eslint | 10.17.0 |
| Lint | typescript-eslint | 8.76.0 |
| Lint | eslint-plugin-svelte, @eslint/js, globals | 3.24.1, 10.0.1, 17.15.0 |
| XLSX import | xlsx (SheetJS) | 0.20.3, from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` |
| Types | @types/three | 0.187.0 |
| Svelte check | svelte-check | 4.8.0 |

Choices that depart from "latest":

- **@threlte/extras 9.23.0, not 9.25.0.** Same reason: 9.24 and 9.25 are inside the release-age gate. pnpm writes the exclusion itself when you install a young package. Delete that `minimumReleaseAgeExclude` entry and pin an older version.
- **typescript-eslint 8.76.0.** The ADR first pinned 8.75.0 because pnpm's release-age gate blocked the 1-day-old 8.76.0 on 2026-12-15. The gate passed on 2026-12-18 and the pin moved to 8.76.0, as this note always planned. Do not add the package to `minimumReleaseAgeExclude`.
- **TypeScript 6.0.3, not 7.0.2.** The SvelteKit scaffolder pins TypeScript 6 for `svelte-check` and `typescript-eslint`. Move to 7 when both support it.

- **xlsx 0.20.3 from the SheetJS CDN, not npm.** The npm `xlsx` package stops at 0.18.5 and has known security advisories. SheetJS publishes fixes only on its own CDN. It lives in `apps/web` only and runs in the import Worker. `packages/core` stays free of dependencies. 0.20.3 is the newest tarball the CDN served on 2026-12-15.

Departures from the plan table (section 3.3):

- **No @types/node.** Node is 24 (`.nvmrc`). No package installs `@types/node`: `tsconfig.base.json` sets `types: []`, and each package lists the types it needs. The old row said 22. It was wrong.
- **No PapaParse.** `packages/core` has its own 60-line RFC 4180 parser (`parse.ts`). `@types/papaparse` pulls Node types into a package that must stay pure, and the parser has full test coverage. Revisit if a real file breaks it.
- **No `idb`.** `apps/web/src/lib/storage/idb.ts` is about 30 lines of native IndexedDB for one key. A dependency would add more than it saves. Revisit when we store a list of projects.
- **Coverage:** `@vitest/coverage-v8` 5.1.2 enforces 90 percent in `packages/core` (plan section 12.2, criterion 5).

Added later, when a ticket needs them: `@threlte/extras`, `bits-ui`, `idb`, `@sentry/*`, `posthog-js`.

Rules that tooling enforces (ESLint):

- `packages/core` and `packages/city` cannot import `three`, `@threlte/*`, Svelte, or use `window` and `document`.
- `packages/city` cannot use `Math.random()`.

## Consequences

- A static adapter serves milestones 1 to 4. Milestone 5 adds a Worker (ADR-0003).
- Library docs may differ from our training data. Read current docs before use.
- Dependabot (ticket `fc-axl.10`) keeps the versions current. Update this table in the pull request that changes a major version.

## Rollback

Revert the lockfile and `package.json` files to the previous commit.
