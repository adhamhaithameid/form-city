import type { Aggregates, Dataset } from '@form-city/core';
import type { CitySpec } from '@form-city/city';
import { selectBuilding, type Selection } from '../explorer/explorer';

/** One row in the command palette: a place in the city, or an action. */
export interface PaletteItem {
  id: string;
  kind: 'district' | 'question' | 'answer' | 'action';
  label: string;
  /** Second line: the question of an answer, or the district of a question. */
  hint?: string;
  /** Where Enter goes, for rows that are places. */
  sel?: Selection;
}

/** Lower case, no accents, no Arabic vowel marks. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLocaleLowerCase();

/**
 * How well a query matches a text. -1 means no match. Higher is better:
 * prefix 400, word start 300, substring 200, letters in order 100 (all minus a small length penalty).
 */
export function score(query: string, text: string): number {
  const q = fold(query).trim();
  if (!q) return 0;
  const t = fold(text);
  const at = t.indexOf(q);
  const length = Math.min(t.length, 99) / 100;
  if (at === 0) return 400 - length;
  if (at > 0) return (/[\s\p{P}]/u.test(t[at - 1] ?? '') ? 300 : 200) - at / 1000 - length;
  let i = 0;
  for (const ch of t) if (ch === q[i] && ++i === q.length) return 100 - length;
  return -1;
}

/** A match in the hint scores 0 to 40, always below any label match (100 or more). */
const hintScore = (query: string, hint: string) => {
  const s = score(query, hint);
  return s < 0 ? -1 : s / 10;
};

/** Items that match, best first. Equal scores keep their order. An empty query keeps all items in order. */
export function rank(items: PaletteItem[], query: string, limit = 50): PaletteItem[] {
  return items
    .map((item, i) => ({ item, i, s: Math.max(score(query, item.label), item.hint ? hintScore(query, item.hint) : -1) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.item);
}

/** Districts, questions, and answers of the current city. */
export function buildItems(city: CitySpec, dataset: Dataset, aggregates: Aggregates): PaletteItem[] {
  const out: PaletteItem[] = city.districts.map((d) => ({ id: `d:${d.id}`, kind: 'district', label: d.title, sel: { districtId: d.id } }));
  const districtTitle = (id: string) => city.districts.find((d) => d.id === id)?.title;
  for (const b of city.buildings) {
    const q = dataset.questions.find((x) => x.id === b.questionId);
    if (!q) continue;
    const sel = selectBuilding(b.questionId, city);
    const hint = districtTitle(b.districtId);
    out.push({ id: `q:${q.id}`, kind: 'question', label: q.title, ...(hint ? { hint } : {}), sel });
    for (const o of aggregates.questions.find((a) => a.questionId === q.id)?.options ?? []) {
      out.push({ id: `a:${q.id}:${o.id}`, kind: 'answer', label: o.label, hint: q.title, sel });
    }
  }
  return out;
}
