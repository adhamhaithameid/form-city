import { answerKeys, binner } from './aggregate';
import { datePeriods, dateReader } from './dates';
import { wordsOf } from './keywords';
import { hash, round4, splitterFor, toNumber } from './text';
export { parseTimestamp } from './dates';
import type { SavedThemes } from './themes';
import type { Aggregates, Dataset, QuestionAggregate, RawTable } from './types';

/** Responses in time order. `order[i]` is the table row of step i + 1, `times[i]` its instant. */
export interface Timeline {
  order: number[];
  times: number[];
  /** Rows with no readable time. They are left out of the replay. */
  unparsed: number;
}

/** The replay order of a dataset, or null when it has no timestamp column. Rows with equal times keep their file order. */
export function buildTimeline(dataset: Dataset, table: RawTable): Timeline | null {
  const col = dataset.timestampColumn;
  if (col === undefined) return null;
  const rows: { row: number; t: number }[] = [];
  let unparsed = 0;
  const read = dateReader(table.rows.map((r) => r[col] ?? ''));
  table.rows.forEach((r, row) => {
    const t = read(r[col] ?? '');
    if (t === null) unparsed++;
    else rows.push({ row, t });
  });
  rows.sort((a, b) => a.t - b.t || a.row - b.row);
  return { order: rows.map((r) => r.row), times: rows.map((r) => r.t), unparsed };
}

/** One response in one question: whether it answered, which options it counts for, and its number. */
interface Cell {
  answered: boolean;
  opts: number[];
  bin: number;
  value: number;
}

interface Track {
  full: QuestionAggregate;
  numeric: boolean;
  cells: Cell[];
  counts: number[];
  answered: number;
  sum: number;
  sorted: number[];
  /** The steps that have a number, in the order of their numbers. Sorted once, so a jump never sorts. */
  byValue: number[];
}

export interface Replay {
  /** The aggregates of the first `step` responses. Options, ids, order, and bins are those of the whole table. */
  at(step: number): Aggregates;
}

/**
 * A replay of `table` in time order. `full` is `aggregate(dataset, table)`.
 * The work per response is done once here. Moving forward adds only the new responses, and a jump back starts again from zero.
 */
export function createReplay(dataset: Dataset, table: RawTable, timeline: Timeline, full: Aggregates, saved: Record<number, SavedThemes> = {}): Replay {
  const tracks: Track[] = dataset.questions.map((q) => {
    const fullQ = full.questions.find((a) => a.questionId === q.id) as QuestionAggregate;
    const numeric = (q.kind === 'scale' || q.kind === 'number') && fullQ.options.length > 0 && !!fullQ.stats;
    const choice = q.kind === 'single' || q.kind === 'multi';
    const index = new Map(fullQ.options.map((o, i) => [o.id, i]));
    const other = fullQ.options.findIndex((o) => o.isOther);
    const themes = q.kind === 'text' ? fullQ.themes : undefined;
    const column = q.kind === 'date' ? table.rows.map((r) => r[q.columnIndex] ?? '') : [];
    const read = dateReader(column);
    const split = splitterFor(q.kind === 'multi' ? table.rows.map((r) => (r[q.columnIndex] ?? '').trim()) : []);
    const periods = q.kind === 'date' ? datePeriods(column.map(read).filter((x) => x !== null)) : undefined;
    const bins = numeric ? binner(q.kind as 'scale' | 'number', fullQ.stats!.min as number, fullQ.stats!.max as number) : undefined;
    const cells = timeline.order.map((row): Cell => {
      const cell = (table.rows[row]?.[q.columnIndex] ?? '').trim();
      const c: Cell = { answered: cell !== '', opts: [], bin: -1, value: NaN };
      if (!cell) return c;
      if (choice) {
        const parts = q.kind === 'multi' ? split(cell) : [cell];
        const hit = new Set<number>();
        for (const key of answerKeys(parts)) {
          const i = index.get(hash(key)) ?? other;
          if (i >= 0) hit.add(i);
        }
        c.opts = [...hit];
      } else if (themes && saved[q.columnIndex]) {
        const ids = saved[q.columnIndex]!.rows[row] ?? [];
        themes.forEach((t, i) => ids.includes(t.id) && c.opts.push(i));
      } else if (themes) {
        const words = new Set(wordsOf(cell));
        themes.forEach((w, i) => words.has(w.label) && c.opts.push(i));
      } else if (periods) {
        const at = read(cell);
        if (at !== null) c.opts.push(periods.indexOf(at));
      } else if (bins) {
        const v = toNumber(cell);
        if (Number.isFinite(v)) {
          c.value = v;
          c.bin = bins.bucket(v);
        }
      }
      return c;
    });
    return { full: fullQ, numeric, cells, counts: (themes ?? fullQ.options).map(() => 0), answered: 0, sum: 0, sorted: [], byValue: numeric ? cells.flatMap((c, i) => (c.bin >= 0 ? [i] : [])).sort((a, b) => (cells[a] as Cell).value - (cells[b] as Cell).value) : [] };
  });

  let cursor = 0;
  const reset = () => {
    cursor = 0;
    for (const t of tracks) Object.assign(t, { counts: t.counts.map(() => 0), answered: 0, sum: 0, sorted: [] });
  };

  const advance = (to: number) => {
    const bulk = to - cursor > 64;
    for (const t of tracks) {
      for (let i = cursor; i < to; i++) {
        const c = t.cells[i] as Cell;
        if (c.answered) t.answered++;
        for (const o of c.opts) t.counts[o] = (t.counts[o] as number) + 1;
        if (c.bin >= 0) {
          t.counts[c.bin] = (t.counts[c.bin] as number) + 1;
          t.sum += c.value;
          if (!bulk) {
            let lo = 0;
            let hi = t.sorted.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if ((t.sorted[mid] as number) <= c.value) lo = mid + 1;
              else hi = mid;
            }
            t.sorted.splice(lo, 0, c.value);
          }
        }
      }
      if (bulk && t.numeric) {
        t.sorted = [];
        for (const i of t.byValue) if (i < to) t.sorted.push((t.cells[i] as Cell).value);
      }
    }
    cursor = to;
  };

  return {
    at(step) {
      const to = Math.min(timeline.order.length, Math.max(0, Math.floor(step)));
      if (to < cursor) reset();
      advance(to);
      return {
        ...full,
        responseCount: to,
        questions: tracks.map((t): QuestionAggregate => {
          const { sorted } = t;
          const mid = sorted.length >> 1;
          return {
            questionId: t.full.questionId,
            answered: t.answered,
            options: t.full.options.map((o, i) => ({ ...o, count: t.counts[i] as number, share: t.answered ? round4((t.counts[i] as number) / t.answered) : 0 })),
            ...(t.full.themes ? { themes: t.full.themes.map((w, i) => ({ ...w, count: t.counts[i] as number, share: t.answered ? round4((t.counts[i] as number) / t.answered) : 0 })) } : {}),
            ...(t.numeric && sorted.length
              ? {
                  stats: {
                    mean: round4(t.sum / sorted.length),
                    median: sorted.length % 2 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2,
                    min: sorted[0] as number,
                    max: sorted[sorted.length - 1] as number
                  }
                }
              : {})
          };
        })
      };
    }
  };
}

/**
 * The same counts with shares taken against the whole table's answered count, not the step's.
 * A replay city is built from these. Count and denominator then only grow or stay, so no building ever loses a floor.
 */
export function onFullScale(part: Aggregates, full: Aggregates): Aggregates {
  return {
    ...part,
    questions: part.questions.map((q, i) => {
      const answered = (full.questions[i] as QuestionAggregate).answered;
      const onFull = <T extends { count: number }>(o: T) => ({ ...o, share: answered ? round4(o.count / answered) : 0 });
      return { ...q, options: q.options.map(onFull), ...(q.themes ? { themes: q.themes.map(onFull) } : {}) };
    })
  };
}

