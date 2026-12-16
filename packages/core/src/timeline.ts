import { answerKeys, binner } from './aggregate';
import { hash, round4, splitMulti, toNumber } from './text';
import type { Aggregates, Dataset, QuestionAggregate, RawTable } from './types';

const MAX_OFFSET = 14 * 60; // minutes: the largest real UTC offset

/**
 * One timestamp cell to a UTC instant in milliseconds, or null when it cannot be read.
 * Reads Google Forms text ("2026/11/02 9:06:04 AM GMT+2"), ISO 8601 ("2026-03-01T10:00:00Z"), and Excel serial numbers.
 * A cell with no time zone counts as UTC, so the result never depends on the machine.
 * A zone is read only after a time. A bare date has no zone.
 */
export function parseTimestamp(cell: string): number | null {
  const s = cell.trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s); // Excel serial day: days since 1899-12-30. Only a plausible range counts (1954 to 2119).
    return n >= 20000 && n <= 80000 ? Math.round((n - 25569) * 86400000) : null;
  }
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([AaPp][Mm])?\s*(Z|z|(?:GMT|UTC)?\s*(?:([+-])(\d{1,2})(?::?(\d{2}))?)?)?)?$/.exec(s);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let hour = Number(m[4] ?? 0);
  const [minute, second] = [Number(m[5] ?? 0), Number(m[6] ?? 0)];
  if (m[7]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[7].toLowerCase() === 'pm' ? 12 : 0);
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const minutes = m[9] ? Number(m[10]) * 60 + Number(m[11] ?? 0) : 0;
  if (Number(m[11] ?? 0) > 59 || minutes > MAX_OFFSET) return null;
  const t = Date.UTC(year, month - 1, day, hour, minute, second);
  if (new Date(t).getUTCDate() !== day) return null; // 31 February and the like
  return t - (m[9] === '-' ? -minutes : minutes) * 60000;
}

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
  table.rows.forEach((r, row) => {
    const t = parseTimestamp(r[col] ?? '');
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
}

export interface Replay {
  /** The aggregates of the first `step` responses. Options, ids, order, and bins are those of the whole table. */
  at(step: number): Aggregates;
}

/**
 * A replay of `table` in time order. `full` is `aggregate(dataset, table)`.
 * The work per response is done once here. Moving forward adds only the new responses, and a jump back starts again from zero.
 */
export function createReplay(dataset: Dataset, table: RawTable, timeline: Timeline, full: Aggregates): Replay {
  const tracks: Track[] = dataset.questions.map((q) => {
    const fullQ = full.questions.find((a) => a.questionId === q.id) as QuestionAggregate;
    const numeric = (q.kind === 'scale' || q.kind === 'number') && fullQ.options.length > 0 && !!fullQ.stats;
    const choice = q.kind === 'single' || q.kind === 'multi';
    const index = new Map(fullQ.options.map((o, i) => [o.id, i]));
    const other = fullQ.options.findIndex((o) => o.isOther);
    const bins = numeric ? binner(q.kind as 'scale' | 'number', fullQ.stats!.min as number, fullQ.stats!.max as number) : undefined;
    const cells = timeline.order.map((row): Cell => {
      const cell = (table.rows[row]?.[q.columnIndex] ?? '').trim();
      const c: Cell = { answered: cell !== '', opts: [], bin: -1, value: NaN };
      if (!cell) return c;
      if (choice) {
        const parts = q.kind === 'multi' ? splitMulti(cell) : [cell];
        const hit = new Set<number>();
        for (const key of answerKeys(parts)) {
          const i = index.get(hash(key)) ?? other;
          if (i >= 0) hit.add(i);
        }
        c.opts = [...hit];
      } else if (bins) {
        const v = toNumber(cell);
        if (Number.isFinite(v)) {
          c.value = v;
          c.bin = bins.bucket(v);
        }
      }
      return c;
    });
    return { full: fullQ, numeric, cells, counts: fullQ.options.map(() => 0), answered: 0, sum: 0, sorted: [] };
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
          if (bulk) t.sorted.push(c.value);
          else {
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
      if (bulk && t.numeric) t.sorted.sort((a, b) => a - b);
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
            ...(t.full.themes ? { themes: t.full.themes } : {}),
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
      return { ...q, options: q.options.map((o) => ({ ...o, share: answered ? round4(o.count / answered) : 0 })) };
    })
  };
}

