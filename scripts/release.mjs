// Prepare a release: `pnpm release:next <weight>`. It changes files only. The merge to main makes the tag and the GitHub
// release (.github/workflows/release.yml). Every pull request is one release, and its weight says how much nearer it
// brings us to 1.0.0 (owner decision, 2026-12-23): 1 or 2 for a small one, 3 to 5 for a heavy and necessary one.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const file = (f) => new URL(`../${f}`, import.meta.url);
const weight = Number(process.argv[2]);
if (![1, 2, 3, 4, 5].includes(weight)) throw new Error('Give the weight of this pull request, from 1 (small) to 5 (heavy and necessary).');
/** Each place holds one digit, as on a counter: 0.5.8 with a weight of 3 is 0.6.1. */
const points = JSON.parse(readFileSync(file('package.json'), 'utf8')).version.split('.').reduce((sum, part) => sum * 10 + Number(part), 0) + weight;
// 1.0.0 is the public release. Only the owner opens it, so the counter stops before it.
if (points >= 100 && process.argv[3] !== '--public') throw new Error('This step reaches 1.0.0, the public release. Ask the owner first, then add --public.');
const next = `${Math.floor(points / 100)}.${Math.floor(points / 10) % 10}.${points % 10}`;
const change = (f, from, to) => {
  const text = readFileSync(file(f), 'utf8');
  if (!from.test(text)) throw new Error(`${f} has no place for the version.`);
  writeFileSync(file(f), text.replace(from, to));
};

const packages = ['package.json', 'apps/web/package.json', ...readdirSync(file('packages')).map((p) => `packages/${p}/package.json`)];
for (const p of packages) change(p, /"version": "[^"]+"/, `"version": "${next}"`);
const today = new Date().toISOString().slice(0, 10);
change('CHANGELOG.md', /## \[Unreleased\]\n/, `## [Unreleased]\n\n## [${next}] - ${today}\n\nWeight: ${weight} of 5. ${Math.max(0, 100 - points)} to go to 1.0.0.\n`);
change('CLAUDE.md', /- Version [\d.]+ \(tag `v[\d.]+`\)\./, `- Version ${next} (tag \`v${next}\`).`);
console.log(`Version ${next}. Write the notes under it in CHANGELOG.md, then commit.`);
