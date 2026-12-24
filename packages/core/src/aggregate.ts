import { columnCells } from './dataset';
import { dateReader, datePeriods } from './dates';
import { keywordThemes } from './keywords';
import { answerKey, hash, round4, splitterFor, toNumber } from './text';
import type { Aggregates, Dataset, OptionAggregate, Question, QuestionAggregate, RawTable } from './types';
import { SCHEMA_VERSION } from './types';

const BINS = 6;
const OTHER = 'Other';

const byCountThenKey = (a: [string, number[]], b: [string, number[]]) =>
  b[1].length - a[1].length || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); // code-unit order: same in every runtime

function option(id: string, label: string, count: number, answered: number, isOther?: boolean): OptionAggregate {
  return { id, label, count, share: answered ? round4(count / answered) : 0, ...(isOther ? { isOther } : {}) };
}

/** Counts per answer. `rows` holds the response numbers, so the Other bucket counts people once. */
function choiceOptions(rowsByKey: Map<string, number[]>, labels: Map<string, string>, answered: number, topN: number) {
  const sorted = [...rowsByKey.entries()].sort(byCountThenKey);
  const options = sorted.slice(0, topN).map(([k, rows]) => option(hash(k), labels.get(k) ?? k, rows.length, answered));
  const rest = sorted.slice(topN);
  if (rest.length) {
    const people = new Set(rest.flatMap(([, rows]) => rows));
    options.push(option('other', OTHER, people.size, answered, true));
  }
  return options;
}

function stats(nums: number[]) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return {
    mean: round4(s.reduce((a, b) => a + b, 0) / s.length),
    median: s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2,
    min: s[0] as number,
    max: s[s.length - 1] as number
  };
}

const fmt = (x: number) => String(+x.toFixed(2));

/** The distinct, non-empty answer keys of one cell's parts. */
export const answerKeys = (parts: string[]): string[] => [...new Set(parts.map(answerKey))].filter(Boolean);

/** A scale with more steps than this is a number. A file can call any column a scale, and one bin for each step can fill the memory. */
const MAX_STEPS = 100;

/** Bins of a scale or number question, from its min and max. The timeline replay uses the same bins. */
export function binner(kind: 'scale' | 'number', min: number, max: number) {
  if (kind === 'scale' && max - min <= MAX_STEPS) {
    return { size: Math.round(max) - Math.round(min) + 1, labelAt: (i: number) => String(Math.round(min) + i), bucket: (v: number) => Math.round(v) - Math.round(min) };
  }
  const width = (max - min) / BINS;
  return {
    size: max === min ? 1 : BINS,
    labelAt: (i: number) => (width === 0 ? fmt(min) : `${fmt(min + i * width)}–${fmt(min + (i + 1) * width)}`),
    bucket: (v: number) => (width === 0 ? 0 : Math.min(BINS - 1, Math.floor((v - min) / width)))
  };
}

function aggregateQuestion(q: Question, table: RawTable, topN: number): QuestionAggregate {
  const rawCells = table.rows.map((r) => (r[q.columnIndex] ?? '').trim());
  const answered = columnCells(table, q.columnIndex).length;
  const base = { questionId: q.id, answered };

  if (q.kind === 'single' || q.kind === 'multi') {
    const rowsByKey = new Map<string, number[]>();
    const labels = new Map<string, string>();
    const split = splitterFor(rawCells);
    rawCells.forEach((cell, row) => {
      if (!cell) return;
      const parts = q.kind === 'multi' ? split(cell) : [cell];
      for (const part of answerKeys(parts)) {
        (rowsByKey.get(part) ?? rowsByKey.set(part, []).get(part)!).push(row);
        if (!labels.has(part)) labels.set(part, parts.find((p) => answerKey(p) === part) ?? part);
      }
    });
    return { ...base, options: choiceOptions(rowsByKey, labels, answered, topN) };
  }

  if (q.kind === 'scale' || q.kind === 'number') {
    const nums = rawCells.filter(Boolean).map(toNumber).filter(Number.isFinite);
    if (nums.length === 0) return { ...base, options: [] };
    const st = stats(nums);
    const bins = binner(q.kind, st.min, st.max);
    const counts: number[] = Array.from({ length: bins.size }, () => 0);
    for (const v of nums) counts[bins.bucket(v)] = (counts[bins.bucket(v)] ?? 0) + 1;
    return { ...base, options: counts.map((c, i) => option(`b${i}`, bins.labelAt(i), c, answered)), stats: st };
  }

  if (q.kind === 'text') return { ...base, options: [], themes: keywordThemes(rawCells.filter(Boolean)) };

  const times = rawCells.map(dateReader(rawCells)).filter((t) => t !== null);
  const periods = datePeriods(times);
  const counts = periods.labels.map(() => 0);
  for (const t of times) counts[periods.indexOf(t)] = (counts[periods.indexOf(t)] as number) + 1;
  return { ...base, options: counts.map((c, i) => option(`d${i}`, periods.labels[i] as string, c, answered)) };
}

/** Counts, shares, and stats for every question. `topN` keeps the most common answers; the rest become "Other". */
export function aggregate(dataset: Dataset, table: RawTable, opts: { topN?: number } = {}): Aggregates {
  const topN = opts.topN ?? 8;
  return {
    schemaVersion: SCHEMA_VERSION,
    datasetId: dataset.id,
    responseCount: dataset.responseCount,
    questions: dataset.questions.map((q) => aggregateQuestion(q, table, topN))
  };
}
