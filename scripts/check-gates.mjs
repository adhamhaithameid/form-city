// Small rules that no other tool holds. Runs with `pnpm lint`.
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const problems = [];

// pnpm waits one day before it installs a new release (ADR-0002). Nothing may switch that off.
if (/minimumReleaseAge/.test(read('pnpm-workspace.yaml'))) problems.push('pnpm-workspace.yaml changes the release-age gate. Delete the entry and pin an older version.');

// The browsers in CI must be the ones that the tests expect.
const wanted = /'@playwright\/test@([\d.]+)'/.exec(read('pnpm-lock.yaml'))?.[1];
for (const [, tag] of read('.github/workflows/ci.yml').matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g))
  if (tag !== wanted) problems.push(`ci.yml uses the Playwright ${tag} image, but pnpm-lock.yaml has ${wanted}. Change the tag and the digest.`);

// Every pull request is one release: one version everywhere, with notes.
const { version } = JSON.parse(read('package.json'));
for (const f of ['apps/web', ...readdirSync(new URL('../packages', import.meta.url)).map((p) => `packages/${p}`)])
  if (JSON.parse(read(`${f}/package.json`)).version !== version) problems.push(`${f}/package.json is not at version ${version}. Run pnpm release:next.`);
if (!/^\d+\.\d\.\d$/.test(version)) problems.push(`${version} has two digits in one place. After 0.0.9 comes 0.1.0. Run pnpm release:next.`);
const notes = read('CHANGELOG.md').split(`## [${version}]`)[1]?.split('\n## [')[0];
if (!notes) problems.push(`CHANGELOG.md has no notes for ${version}.`);
else if (!/^Weight: [1-5] of 5\./m.test(notes)) problems.push(`The notes for ${version} have no weight. Run pnpm release:next <1 to 5>.`);

for (const p of problems) console.error(p);
process.exitCode = problems.length ? 1 : 0;
