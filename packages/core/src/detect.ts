import type { QuestionKind } from './types';
import { answerKey, splitMulti, toNumber } from './text';

const TIME_HEADERS = new Set(['timestamp', 'time stamp', 'submitted at', 'submission date/time', 'date submitted', 'الطابع الزمني']);
const SKIP_HEADERS = new Set(['email', 'email address', 'e-mail', 'response id', 'id', 'البريد الإلكتروني']);

/** What a column is for. Meta columns are not questions. The timestamp is kept for the timeline. */
export function columnRole(title: string): 'timestamp' | 'skip' | 'question' {
  const t = title.trim().toLowerCase();
  if (TIME_HEADERS.has(t)) return 'timestamp';
  if (SKIP_HEADERS.has(t) || t === '') return 'skip';
  return 'question';
}

// Regexes, not Date.parse: engines disagree on "GMT+2", and that would break determinism.
const DATE_PATTERNS = [
  /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/,
  /^\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}:\d{2} [AP]M( GMT[+-]\d+)?$/,
  /^\d{1,2}\/\d{1,2}\/\d{4}$/
];

const distinctCount = (cells: string[]) => new Set(cells.map(answerKey)).size;

function looksMulti(cells: string[]): boolean {
  const withSeparator = cells.filter((c) => /[,،]\s/.test(c)).length;
  if (withSeparator / cells.length < 0.2) return false;
  const counts = new Map<string, number>();
  for (const token of cells.flatMap(splitMulti)) counts.set(answerKey(token), (counts.get(answerKey(token)) ?? 0) + 1);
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
  if (values.every((v) => DATE_PATTERNS.some((p) => p.test(v)))) return 'date';
  const nums = values.map(toNumber);
  if (nums.every(Number.isFinite)) {
    return nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 10) ? 'scale' : 'number';
  }
  if (looksMulti(values)) return 'multi';
  const distinct = distinctCount(values);
  if (distinct <= 12 || (distinct <= 50 && distinct / values.length <= 0.2)) return 'single';
  return 'text';
}
