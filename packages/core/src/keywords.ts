import { hash, round4 } from './text';
import type { ThemeAggregate } from './types';

const STOP_EN = `the and for are but not you all any can had her was one our out has him his how its may new now old see two way who did get let put say she too use with that this from have they will your what when been were them then than into some more very just also only over such much many most both each does done like want need would could should about there their which while these those here where cant dont isnt its ive our`;
// Arabic stopwords, written in normalized form (alef unified, taa marbuta as haa).
const STOP_AR = `في من على الى عن مع هذا هذه ذلك تلك هو هي هم هن انا نحن انت كان كانت يكون تكون ان انه انها لا ما لم لن قد كل بعض او ثم حتى كما لكن اذا الذي التي الذين هناك هنا جدا فقط ايضا عند عندما بعد قبل بين خلال منذ لقد لدي لدينا نتمني نتمنى`;

const STOPWORDS = new Set([...STOP_EN.split(/\s+/), ...STOP_AR.split(/\s+/)]);
const MIN_LETTERS = 3;

/** Lower case, strip tashkeel and tatweel, unify alef forms, taa marbuta to haa. */
export function normalizeWord(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه');
}

/** Words of one answer: normalized, no stopwords, at least 3 letters, each word once. */
export function keywordsOf(cell: string): string[] {
  const words = normalizeWord(cell).match(/\p{L}+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length >= MIN_LETTERS && !STOPWORDS.has(w)))];
}

/**
 * Most common words in free-text answers. A word counts once per answer.
 * `cells` holds the non-empty answers; `share` is count / answers.
 * Ties break in code-unit order, so the result is the same in every runtime.
 */
export function keywordThemes(cells: string[], opts: { top?: number; minCount?: number } = {}): ThemeAggregate[] {
  const { top = 8, minCount = 2 } = opts;
  const counts = new Map<string, number>();
  for (const cell of cells) for (const w of keywordsOf(cell)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n >= minCount)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, top)
    .map(([w, n]) => ({ id: hash(w), label: w, count: n, share: cells.length ? round4(n / cells.length) : 0, source: 'keywords' as const }));
}
