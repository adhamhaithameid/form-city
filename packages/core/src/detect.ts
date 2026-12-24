import type { QuestionKind } from './types';
import { SKIP_TITLES, TIME_TITLES } from './languages';
import { answerKey, normalizeDigits, splitterFor, toNumber } from './text';


/** What a column is for. Meta columns are not questions. The timestamp is kept for the timeline. */
export function columnRole(title: string): 'timestamp' | 'skip' | 'question' {
  const t = title.normalize('NFC').trim().toLowerCase();
  if (TIME_TITLES.has(t)) return 'timestamp';
  if (SKIP_TITLES.has(t) || t === '') return 'skip';
  return 'question';
}

/** Links to files that people sent with the form. A link is not an answer that you can count. */
export const looksLikeLinks = (cells: string[]): boolean => cells.length > 0 && cells.filter((c) => /^https?:\/\/\S+/i.test(c)).length / cells.length >= 0.8;

// Regexes, not Date.parse: engines disagree on "GMT+2", and that would break determinism.
const DATE_PATTERNS = [
  /^\d{4}\s?[./年]\s?\d{1,2}\s?[./月]\s?\d{1,2}[.日]?$/,
  /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/,
  /^\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}:\d{2} [AP]M( GMT[+-]\d+)?$/,
  /^\d{1,2}([./-])\d{1,2}\1\d{4}([ ,]+\d{1,2}:\d{2}(:\d{2})?.{0,6})?$/
];

const distinctCount = (cells: string[]) => new Set(cells.map(answerKey)).size;

function looksMulti(cells: string[]): boolean {
  const split = splitterFor(cells);
  if (cells.filter((c) => split(c).length > 1).length / cells.length < 0.2) return false;
  // One answer can have a comma in it: "Yes, always" and "No, never". In a real list the same option comes back alone, or
  // with other partners. There, people make more combinations than there are options.
  const distinct = [...new Map(cells.map((c) => [answerKey(c), split(c).map(answerKey)])).values()];
  const joined = new Set(distinct.filter((d) => d.length > 1).flat());
  const alone = distinct.some((d) => d.length === 1 && joined.has(d[0] as string));
  if (!alone && distinct.length <= new Set(distinct.flat()).size) return false;
  const counts = new Map<string, number>();
  for (const token of cells.flatMap(split)) counts.set(answerKey(token), (counts.get(answerKey(token)) ?? 0) + 1);
  if (counts.size > 30) return false;
  // Prose has mostly one-off fragments. A real option list repeats.
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const repeated = [...counts.values()].filter((n) => n >= 2).reduce((a, b) => a + b, 0);
  return repeated / total >= 0.9;
}

/**
 * Suggest a kind from the non-empty cells of one column.
 * Order matters: date, scale (integers 0-10), number, multi, single, text.
 * shortcut: thresholds are tuned on synthetic fixtures. Re-tune with a real export.
 */
export function detectKind(cells: string[]): QuestionKind {
  const values = cells.map((c) => c.trim()).filter(Boolean);
  if (values.length === 0) return 'text';
  if (values.map(normalizeDigits).every((v) => DATE_PATTERNS.some((p) => p.test(v)))) return 'date';
  const nums = values.map(toNumber);
  if (nums.every(Number.isFinite)) {
    return nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 10) ? 'scale' : 'number';
  }
  if (looksMulti(values)) return 'multi';
  const distinct = distinctCount(values);
  if (distinct <= 12 || (distinct <= 50 && distinct / values.length <= 0.2)) return 'single';
  return 'text';
}
