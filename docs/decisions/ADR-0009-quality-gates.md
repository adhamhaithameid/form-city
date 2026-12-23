# ADR-0009: Quality gates

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-23 |

## Context

The owner asked for the best pipeline and the best test suite for this project: types, lint, tests, coverage, architecture, dependencies, CRAP, duplication, mutation tests, and package checks. `docs/research/quality-tooling-2026-12-23.md` compares the tools.

## Decision

One command runs every local gate: `pnpm check`. CI runs the same scripts, so CI and a computer always agree.

| Gate | Command | Tool | Limit |
| --- | --- | --- | --- |
| Lint, no `any`, safe promises | `pnpm lint` | ESLint with the strict typed rules | 0 errors. Complexity 30 at most |
| Types | `pnpm typecheck` | `tsc`, `svelte-check` | 0 errors |
| Type coverage | `pnpm check:types` | `type-coverage` | 100% in `core` and `city`, 99.98% in `web` |
| Architecture and imports | `pnpm check:arch` | `dependency-cruiser` | 0 broken rules in `.dependency-cruiser.cjs` |
| Unused files, exports, packages | `pnpm check:unused` | `knip` | 0 |
| Copied code | `pnpm check:copies` | `jscpd` | 1% at most |
| Unit, snapshot, and speed tests | `pnpm test` | Vitest | All pass |
| Coverage | `pnpm test:coverage` | Vitest with V8 | Floors in each `vitest.config.ts` |
| CRAP | `pnpm check:crap` | `scripts/crap.mjs` | 30 at most for each function |
| Size of the site | `pnpm check:size` | `scripts/check-size.mjs` | 800 kB of JavaScript, gzip. It was 900 kB until 0.1.6, with 180 kB of decoders that no page used |
| Browsers and phones | `pnpm test:e2e` | Playwright, axe | All pass: Chrome, Firefox, Safari, Pixel 7, iPhone 15 |
| Mutation tests | `pnpm test:mutation` | Stryker, `core` and `city` only | 78% in `core` (80% now), 95% in `city` (99% now) |
| Workflow files | CI only | actionlint, zizmor | 0 findings |
| Known security problems | CI only, weekly | `pnpm audit` | None of level high |

- **Every gate fails the build, except two.** The audit on a pull request only informs, because an old problem must not stop new work. Mutation tests are slow, so they run weekly and for changes in `packages/`.
- **CI builds the site once.** Each browser job tests that build. All jobs give one report, `playwright-report`.
- **The browser jobs use the Playwright image.** Before, a browser installation took up to 20 minutes. `pnpm lint` checks that the image fits the lockfile.

## Limits of these numbers

- Unit coverage of `apps/web` is near 60%. The rest is code that draws. Node cannot run it, and the browser tests do. The floors stop a decrease.
- The home page is frozen (owner, 2026-12-23). The CRAP script shows its functions and does not fail on them. The rules that ask for a rewrite are off there, and the rules for unsafe types are on.
- One `any` in the frozen home page keeps the web type coverage below 100%. `type-coverage` does not read `.svelte` files. `svelte-check` and `no-explicit-any` do.

## Not used

- **CodeQL.** Its terms permit CI analysis only for code with an OSI license. PolyForm Noncommercial is not one. Ask GitHub first.
- **dependency-review-action.** It needs the dependency graph, and that setting looks off in this repository. The owner can turn it on.
- **publint, are-the-types-wrong.** The repository publishes no package.

## Rollback

Each gate is one script and one line in `.github/workflows/ci.yml`. Delete both. The names `check` and `e2e (…)` must stay, because branch protection asks for them.
