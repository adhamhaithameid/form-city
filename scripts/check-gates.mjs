// Small rules that no other tool holds. Runs with `pnpm lint`.
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const problems = [];

// pnpm waits one day before it installs a new release (ADR-0002). Nothing may switch that off.
if (/minimumReleaseAge/.test(read('pnpm-workspace.yaml'))) problems.push('pnpm-workspace.yaml changes the release-age gate. Delete the entry and pin an older version.');

// The browsers in CI must be the ones that the tests expect.
const wanted = /'@playwright\/test@([\d.]+)'/.exec(read('pnpm-lock.yaml'))?.[1];
for (const [, tag] of read('.github/workflows/ci.yml').matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g))
  if (tag !== wanted) problems.push(`ci.yml uses the Playwright ${tag} image, but pnpm-lock.yaml has ${wanted}. Change the tag and the digest.`);

for (const p of problems) console.error(p);
process.exitCode = problems.length ? 1 : 0;
