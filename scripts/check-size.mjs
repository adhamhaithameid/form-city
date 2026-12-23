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
