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

// The browser loads one language at a time, so each file has its own limit (ADR-0013).
const LANGUAGE_LIMIT = 12;
const heavy = readdirSync(join(dir, 'assets')).filter((f) => f.endsWith('.json')).map((f) => ({ f, kb: gzipSync(readFileSync(join(dir, 'assets', f))).length / 1000 })).filter((x) => x.kb > LANGUAGE_LIMIT);
for (const { f, kb: size } of heavy) console.error(`${f} is ${size.toFixed(1)} kB, limit ${LANGUAGE_LIMIT} kB`);
if (heavy.length) process.exitCode = 1;
