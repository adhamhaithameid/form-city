import { smallWordsIn } from './languages';
import { hash, round4 } from './text';
import type { ThemeAggregate } from './types';

/** Scripts that put no space between words, and Hangul, where one syllable block holds two or three letters. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const MIN_LETTERS = 3;
const segmenter = new Intl.Segmenter('und', { granularity: 'word' });

/** Lower case, strip tashkeel and tatweel, unify alef forms, taa marbuta to haa. */
export function normalizeWord(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/i\u0307/g, 'i') // Turkish capital dotted I
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه');
}

/** Every word of one answer, normalized, each word one time. A vowel sign (Hindi, Thai) is a part of its word. */
export function wordsOf(cell: string): string[] {
  const runs = normalizeWord(cell).match(/[\p{L}\p{M}]+/gu) ?? [];
  const words = runs.flatMap((r) => (UNSPACED.test(r) ? Array.from(segmenter.segment(r), (x) => x.segment) : [r]));
  return [...new Set(words.filter((w) => w.length >= (DENSE.test(w) ? 2 : MIN_LETTERS)))];
}

/**
 * Most common words in free-text answers. A word counts once per answer.
 * `cells` holds the non-empty answers; `share` is count / answers.
 * Ties break in code-unit order, so the result is the same in every runtime.
 */
export function keywordThemes(cells: string[], opts: { top?: number; minCount?: number } = {}): ThemeAggregate[] {
  const { top = 8, minCount = 2 } = opts;
  const counts = new Map<string, number>();
  const words = cells.map(wordsOf);
  for (const list of words) for (const w of list) counts.set(w, (counts.get(w) ?? 0) + 1);
  const small = smallWordsIn(words.flat());
  return [...counts]
    .filter(([w, n]) => n >= minCount && !small(w))
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, top)
    .map(([w, n]) => ({ id: hash(w), label: w, count: n, share: cells.length ? round4(n / cells.length) : 0, source: 'keywords' as const }));
}
