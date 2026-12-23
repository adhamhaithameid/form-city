/**
 * The words of the app in the language of the reader. The English text is the key, so the source stays readable and a
 * missing translation shows English. Use `t` for a text, `tn` for a text with a count, and `msg` to mark a text that
 * another place translates. A word that can mean two things has a note for the translators after a bar: 'Clear|weather'. A test reads the source and checks that every language has every text (messages.test.ts).
 */
import { directionOf, pickLanguage, type Language } from './languages';

type Forms = Partial<Record<Intl.LDMLPluralRule, string>>;
export type Catalog = Record<string, string | Forms>;
type Params = Record<string, string | number>;

const FILES = import.meta.glob<string>('./locales/*.json', { query: '?url', import: 'default', eager: true });
const KEY = 'formcity.language';

let language = $state<Language>('en');
let catalog = $state.raw<Catalog>({});
let wanted: Language = 'en';

export const currentLanguage = (): Language => language;
export const direction = () => directionOf(language);

/** Latin digits in every language, so a number in a panel looks the same as on a sign in the city. */
const numbers = (options: Intl.NumberFormatOptions = {}) => new Intl.NumberFormat(language, { numberingSystem: 'latn', ...options });
export const num = (n: number, digits = 2): string => numbers({ maximumFractionDigits: digits }).format(n);
/** A share from 0 to 1 as a percentage. */
export const pct = (share: number, digits = 1): string => numbers({ style: 'percent', maximumFractionDigits: digits }).format(share);
export const day = (time: number): string => new Intl.DateTimeFormat(language, { dateStyle: 'medium', numberingSystem: 'latn' }).format(time);
/** A day, a month, or a month with its year, as short as the language can say it. */
export const shortDate = (time: number, parts: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(language, { timeZone: 'UTC', numberingSystem: 'latn', ...parts }).format(time);
/** "A, B, and C" in the way of the language. */
export const together = (items: string[], type: 'conjunction' | 'unit' = 'conjunction'): string => new Intl.ListFormat(language, { type, style: type === 'unit' ? 'short' : 'long' }).format(items);

/** A name from the survey keeps its own direction inside a sentence of the other direction. */
const apart = (name: string) => (/[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(name) === (direction() === 'rtl') || !name ? name : `\u2068${name}\u2069`);
const fill = (text: string, params: Params) => text.replace(/\{(\w+)\}/g, (whole, name: string) => { const v = params[name]; return v === undefined ? whole : typeof v === 'number' ? num(v) : apart(v); });

export function t(text: string, params: Params = {}): string {
  const found = catalog[text];
  return fill(typeof found === 'string' ? found : text.replace(/\|.*$/, ''), params);
}
/** `n` picks the form: two forms in English, up to six in Arabic, one in Japanese. */
export function tn(one: string, other: string, n: number, params: Params = {}): string {
  const found = catalog[other];
  const text = found && typeof found === 'object' ? (found[new Intl.PluralRules(language).select(n)] ?? found.other) : undefined;
  return fill(text ?? (n === 1 ? one : other), { n, ...params });
}
export { msg } from './msg';

/** Load a language and use it. When its file cannot be read, the language on the screen stays. */
export async function setLanguage(next: Language): Promise<void> {
  wanted = next;
  let words: Catalog = {};
  if (next !== 'en') {
    try {
      const reply = await fetch(FILES[`./locales/${next}.json`]);
      if (!reply.ok) return;
      words = (await reply.json()) as Catalog;
    } catch {
      return;
    }
  }
  if (wanted !== next) return; // the reader chose another one in the meantime
  catalog = words;
  language = next;
}

/** The language of the last visit, or the first one that the browser asks for. */
export function readLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return pickLanguage([saved]);
  } catch { /* storage can be blocked */ }
  return pickLanguage(navigator.languages);
}
export function chooseLanguage(next: Language): Promise<void> {
  try {
    localStorage.setItem(KEY, next);
  } catch { /* the choice then lasts for this visit only */ }
  return setLanguage(next);
}
