/**
 * Groups that a person makes by reading: "Approve", "Neutral", "Reject", or any others. The result is the same kind of set
 * that an AI makes (`SavedThemes`), so the city, the replay, and the file treat both the same way. Pure: no service, no key.
 */
import { answerKey } from './text';
import { cleanLabel, THEME_LIMITS, type SavedThemes } from './themes';
import type { RawTable } from './types';

/** `model` of a set that a person made. */
export const BY_HAND = 'by hand';
export const isByHand = (set: Pick<SavedThemes, 'model'> | null | undefined): boolean => set?.model === BY_HAND;

/** One answer to sort. Equal answers are one item. */
export interface SortItem {
  text: string;
  /** The rows of the table that have this answer. */
  rows: number[];
}

/** Every different answer of a column, in the order of the table. */
export function sortItems(table: RawTable, column: number): SortItem[] {
  const items = new Map<string, SortItem>();
  table.rows.forEach((r, row) => {
    const text = (r[column] ?? '').trim();
    if (!text) return;
    const key = answerKey(text);
    const item = items.get(key);
    if (item) item.rows.push(row);
    else items.set(key, { text, rows: [row] });
  });
  return [...items.values()];
}

/** A new set with empty groups. */
export const newSort = (labels: string[], rowCount: number, date: string): SavedThemes => ({
  model: BY_HAND,
  promptVersion: 0,
  date,
  themes: labels.map((l, i) => ({ id: `g${i + 1}`, label: cleanLabel(l), description: '' })),
  rows: Array.from({ length: rowCount }, () => []),
  edits: { names: {} }
});

/** The group of an item, or undefined when nobody has sorted it. */
export const groupOf = (set: SavedThemes, item: SortItem): string | undefined => set.rows[item.rows[0] ?? -1]?.[0];

/** Put an item in a group, or take it out of its group with null. */
export function sortInto(set: SavedThemes, item: SortItem, group: string | null): SavedThemes {
  if (group !== null && !set.themes.some((t) => t.id === group)) return set;
  const rows = [...set.rows];
  for (const r of item.rows) rows[r] = group === null ? [] : [group];
  return { ...set, rows };
}

/** One more group. Nothing changes for an empty name, a name that exists, or a full list. */
export function addGroup(set: SavedThemes, name: string): SavedThemes {
  const label = cleanLabel(name);
  if (!label || set.themes.length >= THEME_LIMITS.themes || set.themes.some((t) => t.label.toLowerCase() === label.toLowerCase())) return set;
  let n = set.themes.length + 1;
  while (set.themes.some((t) => t.id === `g${n}`)) n++;
  return { ...set, themes: [...set.themes, { id: `g${n}`, label, description: '' }] };
}

/** Take a group away. Its answers are free again. The last group stays. */
export function removeGroup(set: SavedThemes, id: string): SavedThemes {
  if (set.themes.length < 2 || !set.themes.some((t) => t.id === id)) return set;
  return { ...set, themes: set.themes.filter((t) => t.id !== id), rows: set.rows.map((r) => (r.includes(id) ? r.filter((x) => x !== id) : r)) };
}
