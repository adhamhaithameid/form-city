// The texts of the app, read from the source: every t('…'), tn('…', '…'), and msg('…'), and the errors of the parser.
// `node scripts/messages.mjs` shows what each language still needs. src/lib/i18n/messages.test.ts uses the same list.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const LOCALES = join(root, 'src/lib/i18n/locales');
const OUT_OF_SCOPE = /landing|studio|\.test\./; // the home page and the tool for developers are in English

/** Texts without a count, and texts with one. A text with a count is known by its plural form. */
function messages() {
  const src = join(root, 'src');
  const files = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(ts|svelte)$/.test(f) && !OUT_OF_SCOPE.test(f)).map((f) => join(src, f));
  const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const core = readFileSync(join(root, '../../packages/core/src/parse.ts'), 'utf8');
  /** @param {RegExp} re @param {string} text */
  const all = (re, text) => [...text.matchAll(re)];
  const single = new Set([...all(/\b(?:t|msg)\('([^']+)'/g, code), ...all(/ParseError\('([^']+)'/g, core)].map((m) => m[1]));
  const plural = new Map(all(/\btn\('([^']+)', '([^']+)'/g, code).map((m) => [m[2], m[1]]));
  return { single: [...single].sort(), plural };
}

/** @returns {{ id: string, words: Record<string, string | Record<string, string>> }[]} */
export const locales = () => readdirSync(LOCALES).filter((f) => f.endsWith('.json')).map((f) => ({ id: basename(f, '.json'), words: /** @type {Record<string, string | Record<string, string>>} */ (JSON.parse(readFileSync(join(LOCALES, f), 'utf8'))) }));

/** @param {string} text */
const holes = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join();

/**
 * What is wrong with one language: texts that are missing, not used, empty, or that lost a {name}.
 * @param {{ id: string, words: Record<string, string | Record<string, string>> }} locale
 */
export function problems({ id, words }) {
  const { single, plural } = messages();
  /** @type {string[]} */
  const out = [];
  for (const text of single) {
    const v = words[text];
    if (typeof v !== 'string' || !v.trim()) out.push(`missing: ${text}`);
    else if (holes(v) !== holes(text)) out.push(`other names in {}: ${text}`);
  }
  const forms = new Intl.PluralRules(id).resolvedOptions().pluralCategories;
  for (const text of plural.keys()) {
    const v = words[text];
    if (typeof v !== 'object' || v === null) out.push(`missing: ${text}`);
    else {
      if (Object.keys(v).sort().join() !== [...forms].sort().join()) out.push(`needs the forms ${forms}: ${text}`);
      // A form for exactly one, two, or zero may say the number as a word.
      for (const [form, s] of Object.entries(v)) if (!s.trim() || (holes(s) !== holes(text) && !['zero', 'one', 'two'].includes(form))) out.push(`${form} is wrong: ${text}`);
    }
  }
  for (const text of Object.keys(words)) if (!single.includes(text) && !plural.has(text)) out.push(`not used: ${text}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { single, plural } = messages();
  console.log(`${single.length} texts, and ${plural.size} with a count`);
  for (const l of locales()) {
    const list = problems(l);
    console.log(`${l.id}: ${list.length ? `${list.length} problems\n  ${list.join('\n  ')}` : 'complete'}`);
  }
}
