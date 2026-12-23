/**
 * Themes that group the written answers of one question. They come from an AI or from the owner, one time, and they are
 * saved with the project. Opening the project never changes them (PLAN 10.2). Pure: this file calls no service.
 */
import { round4 } from './text';
import type { Aggregates, Dataset, RawTable, ThemeAggregate } from './types';

export interface Theme {
  id: string;
  label: string;
  description: string;
}

export interface SavedThemes {
  /** What made them: a model name. */
  model: string;
  promptVersion: number;
  /** ISO date. */
  date: string;
  themes: Theme[];
  /** For each row of the table, the ids of its themes. An empty answer has none. */
  rows: string[][];
  /** What the owner changed, by the label that the model gave. A new run gets the same changes. */
  edits: ThemeEdits;
}
export interface ThemeEdits {
  /** Label of the model to the label of the owner. Two labels with one new name are one theme. */
  names: Record<string, string>;
}

/** The limits of a saved set. A file from someone else is checked against them. */
export const THEME_LIMITS = { themes: 24, label: 80, description: 300 } as const;
const cut = (s: string, max: number) => Array.from(s.replace(/\s+/g, ' ').trim()).slice(0, max).join('');
export const cleanLabel = (s: string) => cut(s, THEME_LIMITS.label);

/** Count the saved themes and put them in the place of the common words. */
export function applyThemes(full: Aggregates, dataset: Dataset, saved: Record<number, SavedThemes>): Aggregates {
  const columnOf = new Map(dataset.questions.map((q) => [q.id, q.columnIndex]));
  return {
    ...full,
    questions: full.questions.map((q) => {
      const set = saved[columnOf.get(q.questionId) ?? -1];
      if (!set || !q.themes) return q;
      const counts = new Map(set.themes.map((t) => [t.id, 0]));
      for (const row of set.rows) for (const id of new Set(row)) if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
      const themes = set.themes
        .map((t): ThemeAggregate => ({ id: t.id, label: t.label, count: counts.get(t.id)!, share: q.answered ? round4(counts.get(t.id)! / q.answered) : 0, source: 'ai' }))
        .filter((t) => t.count > 0)
        .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
      return { ...q, themes };
    })
  };
}

/** The same set with one theme under a new name. If another theme has that name, the two become one. */
export function renameTheme(set: SavedThemes, id: string, name: string): SavedThemes {
  const theme = set.themes.find((t) => t.id === id);
  const label = cleanLabel(name);
  if (!theme || !label || label === theme.label) return set;
  const names = { ...set.edits.names };
  // An earlier change of the same theme now points at the new name.
  for (const [from, to] of Object.entries(names)) if (to === theme.label) names[from] = label;
  names[theme.label] ??= label;
  const same = set.themes.find((t) => t.id !== id && t.label.toLowerCase() === label.toLowerCase());
  const edited = { ...set, edits: { names } };
  return same ? mergeThemes(edited, id, same.id) : { ...edited, themes: set.themes.map((t) => (t.id === id ? { ...t, label } : t)) };
}

/** Move every answer of theme `from` to theme `into`. */
export function mergeThemes(set: SavedThemes, from: string, into: string): SavedThemes {
  const [a, b] = [set.themes.find((t) => t.id === from), set.themes.find((t) => t.id === into)];
  if (!a || !b || a === b) return set;
  const names = { ...set.edits.names };
  for (const [k, to] of Object.entries(names)) if (to === a.label) names[k] = b.label;
  names[a.label] = b.label;
  return {
    ...set,
    themes: set.themes.filter((t) => t.id !== from),
    rows: set.rows.map((r) => (r.includes(from) ? [...new Set(r.map((x) => (x === from ? into : x)))] : r)),
    edits: { names }
  };
}

/**
 * Take the answers that contain a word out of one theme, into a new theme of their own.
 * Nothing changes when no answer, or every answer, has the word.
 */
export function splitTheme(set: SavedThemes, table: RawTable, column: number, id: string, word: string, name: string): SavedThemes {
  const needle = word.trim().toLowerCase();
  const label = cleanLabel(name || word);
  const theme = set.themes.find((t) => t.id === id);
  if (!theme || !needle || !label || set.themes.length >= THEME_LIMITS.themes || set.themes.some((t) => t.label.toLowerCase() === label.toLowerCase())) return set;
  const inTheme = set.rows.map((r) => r.includes(id));
  const has = set.rows.map((_, i) => inTheme[i]! && (table.rows[i]?.[column] ?? '').toLowerCase().includes(needle));
  const moved = has.filter(Boolean).length;
  if (moved === 0 || moved === inTheme.filter(Boolean).length) return set;
  let n = set.themes.length + 1;
  while (set.themes.some((t) => t.id === `t${n}`)) n++;
  const fresh = `t${n}`;
  return { ...set, themes: [...set.themes, { id: fresh, label, description: `Answers with “${cut(word, 60)}”` }], rows: set.rows.map((r, i) => (has[i] ? r.map((x) => (x === id ? fresh : x)) : r)) };
}

/** Give a new run the names that the owner chose before. Two themes that get one name become one. */
export function applyEdits(set: SavedThemes, edits: ThemeEdits): SavedThemes {
  let out: SavedThemes = { ...set, edits: { names: {} } };
  for (const t of set.themes) {
    const name = Object.entries(edits.names).find(([from]) => from.toLowerCase() === t.label.toLowerCase())?.[1];
    if (name) out = renameTheme(out, t.id, name);
  }
  return { ...out, edits: { names: { ...edits.names, ...out.edits.names } } };
}

/** Check a set from a file or from storage. It is untrusted. Null means that something is wrong. */
export function parseThemes(value: unknown, rowCount: number): SavedThemes | null {
  const v = value as Partial<Record<keyof SavedThemes, unknown>> | null;
  if (typeof v !== 'object' || v === null) return null;
  const text = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max;
  if (!text(v.model, 100) || !text(v.date, 40) || typeof v.promptVersion !== 'number' || !Number.isInteger(v.promptVersion)) return null;
  if (!Array.isArray(v.themes) || v.themes.length === 0 || v.themes.length > THEME_LIMITS.themes) return null;
  const themes: Theme[] = [];
  for (const t of v.themes as (Partial<Record<keyof Theme, unknown>> | null)[]) {
    if (!t || !text(t.id, 40) || t.id === '' || !text(t.label, THEME_LIMITS.label * 2) || t.label === '' || !text(t.description, THEME_LIMITS.description * 2)) return null;
    themes.push({ id: t.id, label: t.label, description: t.description });
  }
  const ids = new Set(themes.map((t) => t.id));
  if (ids.size !== themes.length) return null;
  const row = (r: unknown): r is string[] => Array.isArray(r) && r.length <= themes.length && r.every((x: unknown) => typeof x === 'string' && ids.has(x));
  if (!Array.isArray(v.rows) || v.rows.length !== rowCount || !v.rows.every(row)) return null;
  const names = ((v.edits as { names?: unknown } | undefined)?.names ?? {}) as Record<string, unknown>;
  if (typeof names !== 'object' || Object.keys(names).length > 200 || !Object.entries(names).every(([k, x]) => text(k, 200) && text(x, 200))) return null;
  return { model: v.model, promptVersion: v.promptVersion, date: v.date, themes, rows: v.rows, edits: { names: { ...names } as Record<string, string> } };
}
