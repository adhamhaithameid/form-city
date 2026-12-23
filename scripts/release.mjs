// Prepare a release: `pnpm release:next`. It changes files only. The merge to main makes the tag and the
// GitHub release (.github/workflows/release.yml). Every pull request is one release (docs/WORKFLOW.md).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const file = (f) => new URL(`../${f}`, import.meta.url);
/** Each place holds one digit, as on a counter: 0.0.9, 0.1.0, 0.1.1 … 0.9.9, 1.0.0 (owner decision, 2026-12-23). */
const after = (version) => {
  const n = version.split('.').reduce((sum, part) => sum * 10 + Number(part), 0) + 1;
  return `${Math.floor(n / 100)}.${Math.floor(n / 10) % 10}.${n % 10}`;
};
const next = process.argv[2] ?? after(JSON.parse(readFileSync(file('package.json'), 'utf8')).version);
if (!/^\d+\.\d\.\d$/.test(next)) throw new Error('Give a version with one digit in each place after the first, such as 0.1.6.');
const change = (f, from, to) => {
  const text = readFileSync(file(f), 'utf8');
  if (!from.test(text)) throw new Error(`${f} has no place for the version.`);
  writeFileSync(file(f), text.replace(from, to));
};

const packages = ['package.json', 'apps/web/package.json', ...readdirSync(file('packages')).map((p) => `packages/${p}/package.json`)];
for (const p of packages) change(p, /"version": "[^"]+"/, `"version": "${next}"`);
const today = new Date().toISOString().slice(0, 10);
change('CHANGELOG.md', /## \[Unreleased\]\n/, `## [Unreleased]\n\n## [${next}] - ${today}\n`);
change('CLAUDE.md', /- Version [\d.]+ \(tag `v[\d.]+`\)\./, `- Version ${next} (tag \`v${next}\`).`);
console.log(`Version ${next}. Write the notes under it in CHANGELOG.md, then commit.`);
