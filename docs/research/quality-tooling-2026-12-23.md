# Quality tooling research, 2026-12-23

This note chooses quality tools for the form-city monorepo. Nothing was installed. The registry data is from `npm view` on 2026-12-23.

## Result

Adopt five npm or CI tools first: `type-coverage`, StrykerJS, `dependency-cruiser`, `knip`, and `zizmor`. Add `actionlint` and `dependency-review-action` as small CI steps. Use two short scripts for CRAP and bundle size. Skip the rest.

| # | Tool | Latest version | Published | Decision | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | `type-coverage` | 2.31.3 | 2026-12-12 | Adopt | It gives a threshold for `any` and accepts TypeScript 6. |
| 1 | `typescript-coverage-report` | 2.1.2 | 2026-09-28 | Skip | It is a report layer on the same core package. |
| 2 | `@stryker-mutator/core` and `vitest-runner` | 10.2.0 | 2026-12-18 | Adopt, weekly | The runner supports Vitest 5. Run it on the two pure packages only. |
| 2 | `@stryker-mutator/typescript-checker` | 10.2.0 | 2026-12-18 | Skip for now | It is optional and adds a type check for each mutant. |
| 3 | `crap-score` | 2.0.0 | 2026-12-05 | Skip | It brings ESLint 8 and NestJS into the repository. |
| 3 | `crap4ts`, `crap4js` | 1.0.1, 1.0.1-beta.8 | 2026-03-23, 2026-11-14 | Skip | The first had no release for nine months. The second is a beta. |
| 3 | Own CRAP script | None | None | Adopt | ESLint already calculates the complexity. The script passed a test on `packages/core`. |
| 4 | `dependency-cruiser` | 18.9.1 | 2026-12-08 | Adopt | It checks cycles and layers, and it reads Svelte 5 and TypeScript 6. |
| 4 | `archunit` | 2.6.0 | 2026-12-21 | Skip | It installs its own TypeScript 5.9. |
| 4 | `tsarch` | 5.4.1 | 2024-12-23 | Skip | It had no release for two years. |
| 5 | `knip` | 6.57.0 | 2026-12-19 | Adopt | One tool finds unused files, exports, and dependencies. |
| 6 | `publint` | 0.3.25 | 2026-10-01 | Skip | The repository publishes no package. |
| 6 | `@arethetypeswrong/cli` | 0.18.6 | 2026-12-12 | Skip | The repository publishes no package. |
| 6 | `syncpack` | 15.6.0 | 2026-12-18 | Skip | Five manifests do not need a version tool. |
| 6 | `sherif` | 1.13.0 | 2026-07-04 | Skip | Same reason. It is the best choice if the repository grows. |
| 7 | `jscpd` | 5.4.4 | 2026-12-17 | Skip as a gate | Duplication is not a known problem. Run it by hand when necessary. |
| 8 | `size-limit` | 14.3.0 | 2026-10-22 | Skip | A short script gives the same check. |
| 9 | CodeQL | action v4.39.7 | 2026-12-14 | Skip until GitHub agrees | The CodeQL terms do not cover this license. See section 9. |
| 9 | `zizmor` | 1.33.1, action v0.9.2 | 2026-11-22, 2026-11-24 | Adopt | It finds security errors in workflow files. |
| 9 | `actionlint` | 1.7.12 | 2026-03-30 | Adopt | It finds syntax and expression errors that `zizmor` does not target. |
| 9 | `dependency-review-action` | v5.0.1 | 2026-11-17 | Adopt after setup | It blocks only new advisories. The dependency graph must be on first. |
| 10 | Playwright sharding | 1.66.1 | 2026-12-17 | Skip for now | Browser installation is the largest delay in recent slow runs. |

### Three points for the owner

1. **CodeQL license.** PolyForm Noncommercial is not in the set of licenses that the CodeQL terms permit. Do not enable CodeQL before GitHub confirms it.
2. **Dependency graph.** The API returns "Forbidden" for this repository, but not for other public repositories. The graph is probably off. Enable it in the repository settings.
3. **Complexity limits.** Two functions in `packages/core` have a CRAP score above 20: `parseTimestamp` (27) and `checkPublishable` (26). A limit of 30 passes today.

### Release-age gate

pnpm waits 1440 minutes (1 day) by default ([pnpm supply chain guide](https://pnpm.io/supply-chain-security)). No version in the table is younger than 1 day. `archunit` is the youngest, at about 1.5 days.

Dependencies of a tool can also be young. If pnpm writes `minimumReleaseAgeExclude`, delete the entry and pin an older version (ADR-0002).

## 1. Type coverage

- `type-coverage` 2.31.3 has no peer dependency. Its core package accepts TypeScript `2 || 3 || 4 || 5 || 6 || 7` ([registry](https://registry.npmjs.org/type-coverage-core/latest)). Our 6.0.3 is in the range.
- Two issues about TypeScript 6 are still open ([#148](https://github.com/plantain-00/type-coverage/issues/148), [#150](https://github.com/plantain-00/type-coverage/issues/150)). They describe the old range. The published range is correct now.
- `--at-least` fails the command below a threshold. `--strict` also counts `any` in type arguments, and unsafe assertions ([README](https://github.com/plantain-00/type-coverage#arguments)).
- **It does not read `.svelte` files.** It gives the `tsconfig` file list to `ts.createProgram` ([source](https://github.com/plantain-00/type-coverage/blob/master/packages/core/src/core.ts)). TypeScript does not parse Svelte files.
- For `.svelte` files, keep `svelte-check` and the ESLint rule `no-explicit-any`. The rule is in the recommended set that we use ([recommended set](https://github.com/typescript-eslint/typescript-eslint/blob/main/packages/eslint-plugin/src/configs/flat/recommended.ts)).
- `typescript-coverage-report` 2.1.2 accepts TypeScript 2 to 6. It uses `type-coverage-core` ([registry](https://registry.npmjs.org/typescript-coverage-report/latest)).

Minimal configuration in the root `package.json`:

```json
"check:types": "type-coverage -p packages/core --strict --at-least 99 && type-coverage -p packages/city --strict --at-least 99"
```

Measure the current value first. Then set the threshold to that value. The number 99 is an example, not a measurement.

Not tested: `apps/web`, because its `tsconfig.json` extends `$app/tsconfig`.

## 2. Mutation testing

- The runner accepts `vitest >=2.0.0` ([registry](https://registry.npmjs.org/@stryker-mutator/vitest-runner/latest)). Version 10.1.0 added Vitest 5 support ([changelog](https://github.com/stryker-mutator/stryker-js/blob/master/packages/vitest-runner/CHANGELOG.md)).
- The Stryker repository tests the runner with Vitest 4.1.12, not 5 ([package.json](https://github.com/stryker-mutator/stryker-js/blob/master/packages/vitest-runner/package.json)). Do a trial run before you trust the score.
- The TypeScript checker accepts `typescript >=3.6` ([registry](https://registry.npmjs.org/@stryker-mutator/typescript-checker/latest)). Stryker itself builds with TypeScript 6 ([package.json](https://github.com/stryker-mutator/stryker-js/blob/master/package.json)).
- All Stryker packages need Node 22 or later. The runner and the checker need exactly the same version of `@stryker-mutator/core`.
- The runner ignores `coverageAnalysis` and always uses `perTest`. It does not support browser mode ([runner guide](https://stryker-mutator.io/docs/stryker-js/vitest-runner/)).

Two open issues can affect a pnpm workspace:

- [#6243](https://github.com/stryker-mutator/stryker-js/issues/6243): module resolution fails through the linked `node_modules` folder when Vitest uses `test.projects`. We do not use `test.projects`.
- [#6192](https://github.com/stryker-mutator/stryker-js/issues/6192): Stryker reports a killed mutant as survived. The report uses Vitest 4 and a pnpm workspace with projects.

Run Stryker inside each package, not at the root. Then each package uses its own Vitest configuration, and `test.projects` is not necessary.

Minimal `packages/core/stryker.config.json`:

```json
{
  "testRunner": "vitest",
  "mutate": ["src/**/*.ts", "!src/**/*.test.ts", "!src/index.ts"],
  "reporters": ["clear-text", "html"],
  "incremental": true,
  "concurrency": 2,
  "thresholds": { "high": 90, "low": 80, "break": null }
}
```

Set `break` to a number after the first run ([configuration](https://stryker-mutator.io/docs/stryker-js/configuration/)). Low concurrency protects a computer with 8 GB of memory.

**Incremental mode in CI.** Stryker keeps results in `reports/stryker-incremental.json` ([guide](https://stryker-mutator.io/docs/stryker-js/incremental/)). Save this file with `actions/cache`:

```yaml
- uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0
  with:
    path: packages/*/reports/stryker-incremental.json
    key: stryker-${{ github.run_id }}
    restore-keys: stryker-
```

Incremental mode does not see changes in dependencies, in snapshots, or in other source files. Run with `--force` after a dependency update. A weekly schedule is sufficient.

## 3. CRAP metric

No npm tool is a good fit:

- `crap-score` reads `coverage-final.json` ([README](https://github.com/ahilke/js-crap-score#cli)). It depends on `eslint ^8.53.0`, `@typescript-eslint/parser ^7.13.1`, and `@nestjs/*` ([registry](https://registry.npmjs.org/crap-score/latest)). It is maintained.
- `crap4ts` has the license GPL-3.0-or-later and accepts TypeScript 5 or later ([registry](https://registry.npmjs.org/crap4ts/latest)).
- `crap4js` is a beta with the license CC-BY-NC-4.0 ([registry](https://registry.npmjs.org/crap4js/latest)).

**Method.** The ESLint rule `complexity` with a maximum of 0 reports each function and its value ([rule](https://github.com/eslint/eslint/blob/main/docs/src/rules/complexity.md)). The ESLint class can run this rule without the project configuration ([API](https://github.com/eslint/eslint/blob/main/docs/src/integrate/nodejs-api.md)). Vitest writes `coverage-final.json` with its `json` reporter, which is on by default ([docs](https://vitest.dev/config/coverage)).

Do not use `branchMap` for complexity. It is a list of coverage branches, not a complexity value.

**Test result.** The script below ran on the real coverage of `packages/core`. It paired all 182 functions, and the highest score was 27. ESLint reports the function head, but coverage uses the function body. A first version paired by the head and missed 45 functions. This version moves the ESLint location to the body.

The test used a copy with absolute import paths, because the script was outside the repository. It was not tested on `packages/city` or on `.svelte` files.

`scripts/crap.mjs`:

```js
// Usage: node scripts/crap.mjs <coverage-final.json> [max]. Run from the repository root.
import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import ts from 'typescript-eslint';

const [file, max = '30'] = process.argv.slice(2);
const cov = JSON.parse(readFileSync(file, 'utf8'));
const core = builtinRules.get('complexity');
// Report the start of the function body. It equals fnMap[].loc.start in the coverage file.
const rule = {
  ...core,
  create: (ctx) => core.create(Object.create(ctx, {
    report: { value: (d) => ctx.report({ ...d, loc: (d.node.body ?? d.node).loc }) }
  }))
};
const eslint = new ESLint({
  overrideConfigFile: true,
  allowInlineConfig: false,
  overrideConfig: [{
    files: ['**/*.ts'],
    languageOptions: { parser: ts.parser },
    plugins: { crap: { rules: { complexity: rule } } },
    rules: { 'crap/complexity': ['error', 0] }
  }]
});
const le = (a, b) => a.line < b.line || (a.line === b.line && a.column <= b.column);
const rows = [];
for (const { filePath, messages } of await eslint.lintFiles(Object.keys(cov))) {
  const c = cov[filePath];
  const left = new Map(Object.entries(c.fnMap));
  const take = (m, near) => {
    const hit = [...left].find(([, { loc: { start: s } }]) => s.line === m.line && Math.abs(s.column - (m.column - 1)) <= near);
    if (hit) left.delete(hit[0]);
    return hit;
  };
  // Exact matches first. Then allow the "(" of `=> ({...})` and the name of a method.
  const pairs = messages.map((m) => [m, take(m, 0)]).map(([m, hit]) => [m, hit ?? take(m, 12)]);
  for (const [m, hit] of pairs) {
    if (m.fatal || !hit) throw new Error(`${filePath}:${m.line} no coverage entry: ${m.message}`);
    const [id, { name, loc }] = hit;
    const comp = Number(/complexity of (\d+)/.exec(m.message)[1]);
    const ids = Object.keys(c.statementMap).filter((i) => le(loc.start, c.statementMap[i].start) && le(c.statementMap[i].end, loc.end));
    const cover = ids.length ? ids.filter((i) => c.s[i] > 0).length / ids.length : Number(c.f[id] > 0);
    rows.push({ at: `${filePath}:${m.line}`, name, comp, cover, crap: comp ** 2 * (1 - cover) ** 3 + comp });
  }
}
rows.sort((a, b) => b.crap - a.crap);
const bad = rows.filter((r) => r.crap > Number(max));
console.log(`${rows.length} functions, ${bad.length} above ${max}`);
console.table((bad.length ? bad : rows.slice(0, 5)).map((r) => ({ ...r, at: r.at.split('/').slice(-3).join('/') })));
process.exitCode = bad.length ? 1 : 0;
```

Run it after the unit tests: `node scripts/crap.mjs packages/core/coverage/coverage-final.json 30`. The `crap-score` README gives 30 as the common limit ([README](https://github.com/ahilke/js-crap-score#what-is-crap)).

Risk: `eslint/use-at-your-own-risk` is not a stable API. The script stops with an error if a function has no coverage entry, so a change cannot give a silent wrong score.

`packages/city` has no coverage configuration today. Add `@vitest/coverage-v8` there first.

## 4. Architecture and dependency tests

- `dependency-cruiser` has no peer dependency. It uses the compilers in the project ([FAQ](https://github.com/sverweij/dependency-cruiser/blob/main/doc/faq.md)).
- It supports TypeScript `>=2.0.0 <7.0.0 || >=7.1.0 <8.0.0` and Svelte `>=3.0.0 <6.0.0` ([package.json](https://github.com/sverweij/dependency-cruiser/blob/main/package.json), field `supportedTranspilers`). Our 6.0.3 and 5.61.0 are in range.
- A Svelte 5 error removed component imports. The project closed it in February 2026 ([#1045](https://github.com/sverweij/dependency-cruiser/issues/1045), [#1046](https://github.com/sverweij/dependency-cruiser/pull/1046)).
- It needs Node `^22 || ^24 || >=26` ([registry](https://registry.npmjs.org/dependency-cruiser/latest)).
- `archunit` depends on `typescript ^5.9.3` ([registry](https://registry.npmjs.org/archunit/latest)). That adds a second compiler.
- The package name `ts-arch` is not in the npm registry. The correct name is `tsarch` ([registry](https://registry.npmjs.org/tsarch)).

Minimal `.dependency-cruiser.cjs`:

```js
module.exports = {
  forbidden: [
    { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
    { name: 'core-is-the-base', severity: 'error', from: { path: '^packages/core/src' }, to: { path: '^(packages/city|apps|fixtures)/' } },
    { name: 'city-uses-core-only', severity: 'error', from: { path: '^packages/city/src' }, to: { path: '^(apps|fixtures)/' } },
    { name: 'no-app-from-lib', severity: 'error', from: { path: '^apps/web/src/lib' }, to: { path: '^apps/web/src/routes' } }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' }
  }
};
```

Command: `depcruise packages apps/web/src`. The option `tsPreCompilationDeps` also includes type-only imports ([options](https://github.com/sverweij/dependency-cruiser/blob/main/doc/options-reference.md#tsprecompilationdeps)). If type-only cycles cause noise, set it to `false`.

Keep the ESLint import rules for the pure packages. They give an error in the editor. Let `knip` find orphans, because one tool must own each check.

Not tested: resolution of the `#lib` imports of `apps/web`. Check them in the first run.

## 5. Unused files, exports, and dependencies

- `knip` has no peer dependency and does not depend on `typescript`. It needs Node `^20.19.0 || >=22.12.0` ([registry](https://registry.npmjs.org/knip/latest)).
- It reads the `packages` list in `pnpm-workspace.yaml` ([workspaces](https://knip.dev/features/monorepos-and-workspaces)).
- It has plugins for Svelte ([source](https://github.com/webpro-nl/knip/blob/main/packages/knip/src/plugins/svelte/index.ts)) and SvelteKit ([source](https://github.com/webpro-nl/knip/blob/main/packages/knip/src/plugins/sveltekit/index.ts)).
- For `.svelte` files it collects imports with regular expressions. It does not report unused exports inside those files ([compilers](https://knip.dev/features/compilers)).
- It exits with code 1 when it finds an issue ([CLI](https://knip.dev/reference/cli)).

Start with no configuration, as the guide recommends. A probable first `knip.json` is:

```json
{
  "$schema": "https://unpkg.com/knip@6/schema.json",
  "ignore": ["prototype/**"],
  "workspaces": {
    "fixtures": { "entry": ["*.test.ts"] }
  }
}
```

Run `svelte-kit sync` first, because `knip` must be able to read generated files ([guide](https://knip.dev/guides/handling-issues#missing-generated-files)). `pnpm install` already does this through the `prepare` script.

## 6. Package checks

All five manifests have `"private": true`. The two packages export `./src/index.ts` directly.

- `publint` finds packaging errors in a library ([README](https://github.com/publint/publint)). We make no package.
- `@arethetypeswrong/cli` examines the contents of an npm package ([README](https://github.com/arethetypeswrong/arethetypeswrong.github.io/tree/main/packages/cli)). We make no package.
- `sherif` and `syncpack` find different versions of one dependency in a monorepo ([sherif](https://github.com/QuiiBz/sherif#rules), [syncpack](https://github.com/JamieMason/syncpack)). Only `vitest` and the workspace packages occur in more than one manifest.

If versions start to differ, use a pnpm catalog first. It needs no new tool ([pnpm catalogs](https://pnpm.io/catalogs)). If you publish a package later, adopt `publint` and `@arethetypeswrong/cli` then.

## 7. Duplication

- `jscpd` 5 is a Rust binary with no peer dependency. It reads TypeScript and Svelte ([README](https://github.com/kucherenko/jscpd)).
- It can fail on new clones only: `jscpd . --baseline-from-ref origin/main --fail-on-new-clones 0`. This needs `fetch-depth: 0` in the checkout step ([README](https://github.com/kucherenko/jscpd#recommended-aggregator-settings)).

Skip it as a gate. The 3D models in `apps/web/src/lib/world` can repeat shapes for good reasons, and a gate can cause noise. If the owner wants a duplication gate, use the command above and not a percentage.

## 8. Bundle size

- `size-limit` 14.3.0 with `@size-limit/file` measures built files with Brotli ([README](https://github.com/ai/size-limit#js-applications)). It needs Node `^22.19.0 || ^24.5.0 || >=26.0.0` ([registry](https://registry.npmjs.org/size-limit/latest)).
- We need only one number, and Node has `zlib`. A script needs no dependency.

The script below ran on the local build of 02:49 on 2026-12-23. It found 29 files and 726.5 kB of gzip data. It gave exit code 0 with limit 900 and exit code 1 with limit 1.

The number includes the Draco decoder and the import Worker. It is the total JavaScript, not the first page load. Add 10 percent to a fresh measurement on `main`, and use that value as the limit.

`scripts/check-size.mjs`:

```js
// Usage: node scripts/check-size.mjs <build folder> <limit in kB, gzip>. Run after `pnpm build`.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const [dir, limit] = process.argv.slice(2);
const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'));
if (!files.length) throw new Error(`No JavaScript in ${dir}. Run the build first.`);
const kb = files.reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0) / 1000;
console.log(`${files.length} files, ${kb.toFixed(1)} kB gzip, limit ${limit} kB`);
process.exitCode = kb > Number(limit) ? 1 : 0;
```

Command: `node scripts/check-size.mjs apps/web/build/_app/immutable 900`.

## 9. Static security analysis in GitHub Actions

### CodeQL

The CodeQL action has an MIT license, but the CodeQL program has different terms ([README](https://github.com/github/codeql-action#license)).

- The terms permit automated analysis in CI only for an "Open Source Codebase" ([terms](https://github.com/github/codeql-cli-binaries/blob/main/LICENSE.md)).
- The terms define this as code under a license that the Open Source Initiative (OSI) approved.
- Our license is PolyForm Noncommercial 1.0.0. It forbids commercial use, and the OSI definition does not permit such a limit ([definition, point 6](https://opensource.org/osd)).
- GitHub documentation says that code scanning is available for public repositories ([docs](https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning-with-codeql)). It does not remove the license terms.

This is a reading of the terms, not legal advice. Ask GitHub support, or skip CodeQL. The default setup uses the same program, so it has the same problem. It is not configured in this repository today.

If GitHub agrees, use the default setup in the repository settings. It needs no workflow file.

Until then, these controls stay active: the ESLint rule `svelte/no-at-html-tags` ([recommended set](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/configs/flat/recommended.ts)), `pnpm audit`, and secret scanning.

### Workflow files

- `zizmor` finds security errors in workflows. The action is free for public repositories. By default it sends results to the Security tab and does **not** fail the job ([README](https://github.com/zizmorcore/zizmor-action#usage-with-github-advanced-security-recommended)).
- Set `advanced-security: false` to use it without the Security tab and without write permission.
- `actionlint` has an official Docker image ([usage](https://github.com/rhysd/actionlint/blob/main/docs/usage.md#docker)). The usage guide also shows a script from the `main` branch. Do not use that script, because it is not pinned.

```yaml
name: Workflow lint
on:
  pull_request:
    paths: ['.github/**']
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  workflows:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: docker://rhysd/actionlint@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667 # 1.7.12
        with:
          args: -color
      - uses: zizmorcore/zizmor-action@1b4550e929643b8b26a62303c6bd64814271a4f1 # v0.9.2
        with:
          advanced-security: false
```

Current workflows do not set `persist-credentials: false`. The `zizmor` examples set it. Expect findings on the first run.

### Dependency review

- The action is available for public repositories. It fails a pull request that adds a dependency with a known advisory ([README](https://github.com/actions/dependency-review-action)).
- It fills a gap. Our `audit.yml` does not block pull requests, because an old advisory must not block new work.
- The dependency graph reads `pnpm-lock.yaml` ([ecosystems](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/dependency-graph-supported-package-ecosystems)).
- **Blocker:** the comparison API returned "Forbidden" (403) for this repository. The same call returned data for `actions/cache` and `vitejs/vite`. The graph is probably off.

```yaml
- uses: actions/dependency-review-action@bbc44d14a204704ccc493733616cd1e93a0321ec # v5.0.1
  with:
    fail-on-severity: high
```

### Action SHAs

These values are from `gh api repos/<repo>/commits/<tag>` on 2026-12-23. Each link shows the releases of the action.

| Action | Tag | Published | Commit SHA |
| --- | --- | --- | --- |
| [github/codeql-action](https://github.com/github/codeql-action/releases) | v4.39.7 | 2026-12-14 | `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` |
| [zizmorcore/zizmor-action](https://github.com/zizmorcore/zizmor-action/releases) | v0.9.2 | 2026-11-24 | `1b4550e929643b8b26a62303c6bd64814271a4f1` |
| [rhysd/actionlint](https://github.com/rhysd/actionlint/releases) | v1.7.12 | 2026-03-30 | `914e7df21a07ef503a81201c76d2b11c789d3fca` |
| [actions/dependency-review-action](https://github.com/actions/dependency-review-action/releases) | v5.0.1 | 2026-11-17 | `bbc44d14a204704ccc493733616cd1e93a0321ec` |
| [actions/cache](https://github.com/actions/cache/releases) | v6.1.0 | 2026-06-26 | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` |
| [actions/download-artifact](https://github.com/actions/download-artifact/releases) | v8.0.2 | 2026-10-07 | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |
| [actions/upload-artifact](https://github.com/actions/upload-artifact/releases) | v7.0.2 | 2026-10-07 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| [actions/checkout](https://github.com/actions/checkout/releases) | v7.0.1 | 2026-07-20 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| [actions/setup-node](https://github.com/actions/setup-node/releases) | v7.2.0 | 2026-12-02 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| [pnpm/action-setup](https://github.com/pnpm/action-setup/releases) | v6.1.1 | 2026-11-03 | `73e46992e05b19abd31f2f3c20e0e7370d762115` |

The last four are already in our workflows, and all four pins are current. The "latest release" of `github/codeql-action` is a tool bundle, not an action version. Use the `v4` tag above.

## 10. Playwright sharding

**Skip it for now.** The step times of the last 11 CI runs with browser jobs show the reason ([runs](https://github.com/adhamhaithameid/form-city/actions/workflows/ci.yml)):

| Browser | Tests, shortest to longest | Browser installation, shortest to longest |
| --- | --- | --- |
| Chromium | 104 s to 543 s | 13 s to 230 s |
| Firefox | 47 s to 76 s | 13 s to 913 s |
| WebKit | 118 s to 179 s | 26 s to 1200 s |

Each shard installs the browser and builds the site again. More shards give more chances of a slow installation. In the newest run, the WebKit installation took 779 s and its tests took 175 s.

Repair the installation first. Playwright shows a job that runs in its own container image, which already has the browsers ([CI guide](https://playwright.dev/docs/ci#via-containers)). Test that image with the visual snapshots before you use it.

**Adopt sharding for Chromium only** if its tests stay above 5 minutes after that repair. Two shards are sufficient. A Free plan runs 20 jobs at the same time ([limits](https://docs.github.com/en/actions/reference/limits)).

Without `fullyParallel`, Playwright divides the work by file, so shards can have different lengths ([sharding guide](https://playwright.dev/docs/test-sharding#balancing-shards)). We do not set `fullyParallel` today.

In `playwright.config.ts`, add `reporter: process.env.CI ? 'blob' : 'list'`. Then change the workflow. This pattern is from the [sharding guide](https://playwright.dev/docs/test-sharding#github-actions-example), with our pins:

```yaml
  e2e:
    strategy:
      fail-fast: false
      matrix:
        include:
          - { browser: chromium, shard: 1, total: 2 }
          - { browser: chromium, shard: 2, total: 2 }
          - { browser: firefox, shard: 1, total: 1 }
          - { browser: webkit, shard: 1, total: 1 }
    steps:
      # checkout, pnpm, node, install, and browser steps stay the same
      - run: pnpm --filter @form-city/web test:e2e --project=${{ matrix.browser }} --shard=${{ matrix.shard }}/${{ matrix.total }}
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        if: ${{ !cancelled() }}
        with:
          name: blob-${{ matrix.browser }}-${{ matrix.shard }}
          path: apps/web/blob-report/
          retention-days: 1

  e2e-report:
    if: ${{ !cancelled() }}
    needs: e2e
    runs-on: ubuntu-latest
    steps:
      # checkout, pnpm, node, and install steps stay the same
      - uses: actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2
        with:
          path: apps/web/all-blobs
          pattern: blob-*
          merge-multiple: true
      - run: pnpm --filter @form-city/web exec playwright merge-reports --reporter html ./all-blobs
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: playwright-report
          path: apps/web/playwright-report/
          retention-days: 14
```

Blob names do not collide. The name contains a hash of `--project` and, with shards, the shard number ([reporter guide](https://playwright.dev/docs/test-reporters#blob-reporter)).

## Order of work

1. `knip` and `dependency-cruiser`, in the `check` job.
2. `type-coverage`, the CRAP script, and the size script, in the `check` job.
3. `actionlint` and `zizmor`, in a new workflow.
4. The dependency graph setting (owner), then `dependency-review-action`.
5. Stryker, in a weekly workflow.
6. The Playwright installation delay. Then decide about shards.

## What was not tested

- No tool in the table ran in this repository, because installation was not permitted.
- The YAML and JSON examples did not run. Treat them as drafts.
- The two scripts ran, with the limits that sections 3 and 8 give.
