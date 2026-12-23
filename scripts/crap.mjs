// CRAP score: complexity squared times the cube of the untested part, plus complexity.
// A high score is a function that is hard to follow and that no test holds. Simplify it, or test it.
// Usage: node scripts/crap.mjs <max> <coverage-final.json>... Run from the repository root, after `pnpm test:coverage`.
import { readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import ts from 'typescript-eslint';

// Node cannot run this code, so unit coverage says nothing about it. The Playwright tests draw it.
// The home page is also frozen (owner, 2026-12-23): the script shows its worst functions and does not fail on them.
const BROWSER_ONLY = /apps\/web\/src\/lib\/(landing\/|city\/stage\.ts|world\/(signs|post)\.ts)/;

const [max, ...files] = process.argv.slice(2);
const cov = Object.assign({}, ...files.map((f) => JSON.parse(readFileSync(f, 'utf8'))));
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
  const pairs = messages.map((m) => [m, take(m, 0)]).map(([m, hit]) => [m, hit ?? take(m, 12)]).map(([m, hit]) => [m, hit ?? take(m, Infinity)]);
  for (const [m, hit] of pairs) {
    // A one-step function can miss an entry (complexity 1 gives a score of 2 at most). A real one must not.
    if (!m.fatal && !hit && / of 1\./.test(m.message)) continue;
    if (m.fatal || !hit) throw new Error(`${filePath}:${m.line} no coverage entry: ${m.message}`);
    const [id, { name, loc }] = hit;
    const comp = Number(/complexity of (\d+)/.exec(m.message)[1]);
    const ids = Object.keys(c.statementMap).filter((i) => le(loc.start, c.statementMap[i].start) && le(c.statementMap[i].end, loc.end));
    const cover = ids.length ? ids.filter((i) => c.s[i] > 0).length / ids.length : Number(c.f[id] > 0);
    rows.push({ at: `${filePath}:${m.line}`, name, comp, cover, crap: comp ** 2 * (1 - cover) ** 3 + comp });
  }
}
rows.sort((a, b) => b.crap - a.crap);
const over = rows.filter((r) => r.crap > Number(max));
const bad = over.filter((r) => !BROWSER_ONLY.test(r.at));
console.log(`${rows.length} functions, ${bad.length} above ${max}. Browser-only code, not a gate: ${over.length - bad.length} above ${max}.`);
console.table((bad.length ? bad : rows.filter((r) => !BROWSER_ONLY.test(r.at)).slice(0, 5)).map((r) => ({ ...r, at: r.at.split('/').slice(-3).join('/'), cover: `${Math.round(r.cover * 100)}%`, crap: Math.round(r.crap) })));
process.exitCode = bad.length ? 1 : 0;
