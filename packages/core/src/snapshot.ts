import type { PersonalColumn } from './personal';
import { applySmallGroupRule, SMALL_GROUP_K } from './smallgroup';
import type { Aggregates, Dataset, OptionAggregate, Question, QuestionAggregate, QuestionKind, Section } from './types';

export const SNAPSHOT_VERSION = 1;
/** One label and one place for all hidden answers: which answer it is, and how many there are, would say too much. */
export const HIDDEN_LABEL = 'Hidden for privacy';
/** A median of fewer answers than this is one person's answer, or close to it. */
const MIN_MEDIAN_ANSWERS = 10;

/** Limits shared by the builder, the validator, and the Worker. */
export const LIMITS = { questions: 500, options: 200, title: 300, label: 200, id: 64 } as const;

export type SnapshotTheme = 'system' | 'day' | 'night';

/** Same shape as the city package config. Core cannot import that package, so it is repeated here. */
export interface SnapshotCityConfig {
  seed: number;
  scaleMode?: 'share' | 'count';
  tiers?: { m: number; l: number; xl: number; lOptions: number; xlOptions: number };
}

/** The only data that leaves the device. No rows, no text answers, no timestamps. */
export interface Snapshot {
  snapshotVersion: typeof SNAPSHOT_VERSION;
  title: string;
  /** A valid Dataset, so a viewer can call generateCity on it as is. */
  dataset: Dataset;
  aggregates: Aggregates;
  city: SnapshotCityConfig;
  theme: SnapshotTheme;
}

export interface SnapshotInput {
  dataset: Dataset;
  aggregates: Aggregates;
  city: SnapshotCityConfig;
  theme: SnapshotTheme;
}

export interface SnapshotOptions {
  /** Columns to leave out: the result of detectPersonalColumns, minus any the owner chose to keep. */
  personalColumns?: PersonalColumn[];
  /** Small-group limit. Default 3. */
  k?: number;
}

export interface SnapshotReport {
  removedColumns: Array<{ index: number; title: string; reason: string }>;
  hiddenOptions: number;
  /** Questions that had at least one hidden option. */
  hiddenInQuestions: string[];
  /** Text and date questions: only the answer count is published. */
  countOnlyQuestions: string[];
}

const COUNT_ONLY: QuestionKind[] = ['text', 'date'];
const EXCLUSIVE: QuestionKind[] = ['single', 'scale', 'number'];

const edgeText = (x: number): string => String(+x.toPrecision(10));

/**
 * Bin edges of a number question that do not name the exact minimum or maximum.
 * Inner edges are rounded to a step that fits in one bin (1, 2 or 5 times a power of ten). The first edge moves down and the last moves up,
 * always past the extreme, so an exact answer such as 20 never shows as a bound.
 */
function publishedEdges(min: number, max: number, bins: number): number[] {
  const width = (max - min) / bins;
  // The step comes from the bin width: the largest of 1, 2, 5 times a power of ten that fits in a bin.
  // So inner edges stay strictly increasing, and the labels stay distinct, whatever the size of the numbers.
  const power = 10 ** Math.floor(Math.log10(width));
  const step = ([5, 2, 1].map((m) => m * power).find((c) => c <= width * (1 + 1e-12)) ?? power);
  const eps = 1e-9;
  return Array.from({ length: bins + 1 }, (_, i) => {
    if (i === 0) return (Math.ceil(min / step - eps) - 1) * step;
    if (i === bins) return (Math.floor(max / step + eps) + 1) * step;
    return Math.round((min + i * width) / step) * step;
  });
}

/** New labels for the visible bins of a number question. The exact extremes come from the owner-side stats. */
function boundedLabels(options: OptionAggregate[], min: number, max: number): string[] {
  if (min === max) return options.map((o) => o.label);
  const edges = publishedEdges(min, max, options.length);
  return options.map((o, i) => (o.hidden ? o.label : `${edgeText(edges[i] as number)}–${edgeText(edges[i + 1] as number)}`));
}

/**
 * Build what the owner may publish, and a plain report of what was left out.
 *
 * Floors: the city is generated from these hidden aggregates, for the owner and for every viewer.
 * A hidden option has count 0, so it has 0 floors. The city never shows a size for a group
 * smaller than k, in either scale mode. The price: a hidden option looks like an empty lot.
 * All hidden options become one, at the end: a typed "Other" answer is its own label, and an empty place between the
 * ratings 3 and 5 is a 4. Their number and the reason stay on the device too, because a viewer can calculate with them.
 */
export function buildSnapshot(input: SnapshotInput, options: SnapshotOptions = {}): { snapshot: Snapshot; report: SnapshotReport } {
  const personal = options.personalColumns ?? [];
  const drop = new Set(personal.map((c) => c.index));
  const kept: Question[] = input.dataset.questions.filter((q) => !drop.has(q.columnIndex));
  const keptIds = new Set(kept.map((q) => q.id));
  const titleOf = new Map(kept.map((q) => [q.id, q.title]));

  const hiddenAgg = applySmallGroupRule(input.aggregates, options.k ?? SMALL_GROUP_K);
  const hiddenInQuestions: string[] = [];
  const countOnlyQuestions: string[] = [];
  let hiddenOptions = 0;

  const questions: QuestionAggregate[] = hiddenAgg.questions
    .filter((q) => keptIds.has(q.questionId))
    .map((q) => {
      const title = titleOf.get(q.questionId) as string;
      const kind = kept.find((k) => k.id === q.questionId)?.kind as QuestionKind;
      if (COUNT_ONLY.includes(kind)) {
        countOnlyQuestions.push(title);
        return { questionId: q.questionId, answered: q.answered, options: [] };
      }
      const hidden = q.options.filter((o) => o.hidden).length;
      if (hidden) {
        hiddenOptions += hidden;
        hiddenInQuestions.push(title);
      }
      // The owner-side stats hold the exact extremes. Published bin labels use rounded, outward bounds instead.
      const exact = input.aggregates.questions.find((a) => a.questionId === q.questionId)?.stats;
      const labels = kind === 'number' && exact && exact.min !== undefined && exact.max !== undefined ? boundedLabels(q.options, exact.min, exact.max) : undefined;
      const visible = q.options.flatMap((o, i) => (o.hidden ? [] : [labels ? { ...o, label: labels[i] as string } : o]));
      // Nobody is in the visible answers: then even the list of empty answers says what these few people did not choose.
      const none = hidden > 0 && visible.every((o) => o.count === 0);
      const published: OptionAggregate[] = none ? [] : hidden ? [...visible, { id: 'hidden0', label: HIDDEN_LABEL, count: 0, share: 0, hidden: true }] : visible;
      // min and max belong to single people: only the mean and, from MIN_MEDIAN_ANSWERS answers, the median leave the device.
      // With few answers the median is one person's answer. Themes are raw words: never published.
      const stats = q.stats ? { mean: q.stats.mean, ...(q.answered >= MIN_MEDIAN_ANSWERS ? { median: q.stats.median } : {}) } : undefined;
      return { questionId: q.questionId, answered: q.answered, options: published, ...(stats ? { stats } : {}) };
    });

  const sections: Section[] = input.dataset.sections
    .map((s) => ({ ...s, questionIds: s.questionIds.filter((id) => keptIds.has(id)) }))
    .filter((s) => s.questionIds.length > 0);

  const dataset = { ...input.dataset };
  delete dataset.timestampColumn;
  const snapshot: Snapshot = {
    snapshotVersion: SNAPSHOT_VERSION,
    title: input.dataset.title,
    dataset: { ...dataset, source: { kind: dataset.source.kind, name: dataset.title }, questions: kept, sections },
    aggregates: { ...hiddenAgg, questions },
    city: input.city,
    theme: input.theme
  };
  const removedColumns = personal.map((c) => ({ index: c.index, title: c.header, reason: c.reason }));
  return { snapshot, report: { removedColumns, hiddenOptions, hiddenInQuestions, countOnlyQuestions } };
}

// ---- parseSnapshot ----

class Bad extends Error {}
type Obj = Record<string, unknown>;

const fail = (path: string, why: string): never => {
  throw new Bad(`${path}: ${why}`);
};
const obj = (v: unknown, path: string): Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : fail(path, 'must be an object');
const arr = (v: unknown, path: string, max: number): unknown[] => {
  if (!Array.isArray(v)) return fail(path, 'must be a list');
  return v.length > max ? fail(path, `has more than ${max} items`) : v;
};
const str = (v: unknown, path: string, max: number): string => {
  if (typeof v !== 'string') return fail(path, 'must be text');
  return v.length > max ? fail(path, `is longer than ${max} characters`) : v;
};
const id = (v: unknown, path: string): string => {
  const s = str(v, path, LIMITS.id);
  return s === '' ? fail(path, 'must not be empty') : s;
};
const int = (v: unknown, path: string): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : fail(path, 'must be a whole number, zero or more');
const num = (v: unknown, path: string): number => (typeof v === 'number' && Number.isFinite(v) ? v : fail(path, 'must be a number'));
const oneOf = <T extends string>(v: unknown, path: string, allowed: readonly T[]): T =>
  allowed.includes(v as T) ? (v as T) : fail(path, `must be one of ${allowed.join(', ')}`);
const one = <T>(v: unknown, path: string, expected: T): T => (v === expected ? expected : fail(path, `must be ${String(expected)}`));

const KINDS = ['single', 'multi', 'scale', 'number', 'text', 'date'] as const;
const SOURCES = ['csv', 'xlsx', 'paste', 'sheet'] as const;

function parseOption(raw: unknown, path: string): OptionAggregate {
  const o = obj(raw, path);
  const count = int(o.count, `${path}.count`);
  const share = num(o.share, `${path}.share`);
  if (share < 0 || share > 1) fail(`${path}.share`, 'must be between 0 and 1');
  const hidden = o.hidden === undefined ? undefined : o.hidden === true ? true : fail(`${path}.hidden`, 'must be true');
  if (hidden && (count !== 0 || share !== 0)) fail(path, 'a hidden option must have count 0 and share 0');
  const reason = o.hiddenReason === undefined ? undefined : o.hiddenReason === 'small' || o.hiddenReason === 'complement' ? o.hiddenReason : fail(`${path}.hiddenReason`, 'must be small or complement');
  if (o.isOther !== undefined && typeof o.isOther !== 'boolean') fail(`${path}.isOther`, 'must be true or false');
  return {
    id: id(o.id, `${path}.id`),
    label: str(o.label, `${path}.label`, LIMITS.label),
    count,
    share,
    ...(o.isOther === true ? { isOther: true } : {}),
    ...(hidden ? { hidden } : {}),
    ...(hidden && reason ? { hiddenReason: reason } : {})
  };
}

function parseQuestionAggregate(raw: unknown, path: string, answeredMax: number): QuestionAggregate {
  const q = obj(raw, path);
  const answered = int(q.answered, `${path}.answered`);
  if (answered > answeredMax) fail(`${path}.answered`, 'is more than the response count');
  const options = arr(q.options, `${path}.options`, LIMITS.options).map((o, i) => parseOption(o, `${path}.options[${i}]`));
  if (new Set(options.map((o) => o.id)).size !== options.length) fail(`${path}.options`, 'has a duplicate id');
  options.forEach((o, i) => {
    if (o.count > answered) fail(`${path}.options[${i}].count`, 'is more than the answered count');
  });
  let stats: QuestionAggregate['stats'];
  if (q.stats !== undefined) {
    const s = obj(q.stats, `${path}.stats`);
    stats = { mean: num(s.mean, `${path}.stats.mean`) };
    if (s.median !== undefined) stats.median = num(s.median, `${path}.stats.median`);
    // Kept when sent, so checkPublishable can refuse them. A good snapshot has neither.
    if (s.min !== undefined) stats.min = num(s.min, `${path}.stats.min`);
    if (s.max !== undefined) stats.max = num(s.max, `${path}.stats.max`);
  }
  return { questionId: id(q.questionId, `${path}.questionId`), answered, options, ...(stats ? { stats } : {}) };
}

function parseCity(raw: unknown): SnapshotCityConfig {
  const c = obj(raw, 'city');
  const city: SnapshotCityConfig = { seed: int(c.seed, 'city.seed') };
  if (c.scaleMode !== undefined) city.scaleMode = oneOf(c.scaleMode, 'city.scaleMode', ['share', 'count'] as const);
  if (c.tiers !== undefined) {
    const t = obj(c.tiers, 'city.tiers');
    city.tiers = {
      m: int(t.m, 'city.tiers.m'), l: int(t.l, 'city.tiers.l'), xl: int(t.xl, 'city.tiers.xl'),
      lOptions: int(t.lOptions, 'city.tiers.lOptions'), xlOptions: int(t.xlOptions, 'city.tiers.xlOptions')
    };
  }
  return city;
}

function parseData(root: Obj): Snapshot {
  one(root.snapshotVersion, 'snapshotVersion', SNAPSHOT_VERSION);
  const d = obj(root.dataset, 'dataset');
  const responseCount = int(d.responseCount, 'dataset.responseCount');
  const seen = new Set<string>();
  const questions: Question[] = arr(d.questions, 'dataset.questions', LIMITS.questions).map((raw, i) => {
    const path = `dataset.questions[${i}]`;
    const q = obj(raw, path);
    const qid = id(q.id, `${path}.id`);
    if (seen.has(qid)) fail(`${path}.id`, 'is a duplicate');
    seen.add(qid);
    return {
      id: qid,
      title: str(q.title, `${path}.title`, LIMITS.title),
      kind: oneOf(q.kind, `${path}.kind`, KINDS),
      kindSource: oneOf(q.kindSource, `${path}.kindSource`, ['detected', 'user'] as const),
      columnIndex: int(q.columnIndex, `${path}.columnIndex`)
    };
  });
  const placed = new Set<string>(); // a question is one building: a file that repeats it can fill the memory
  const sections: Section[] = arr(d.sections, 'dataset.sections', LIMITS.questions).map((raw, i) => {
    const path = `dataset.sections[${i}]`;
    const s = obj(raw, path);
    const questionIds = arr(s.questionIds, `${path}.questionIds`, LIMITS.questions).map((v, j) => {
      const qid = id(v, `${path}.questionIds[${j}]`);
      if (!seen.has(qid)) fail(`${path}.questionIds[${j}]`, 'is not a question');
      if (placed.has(qid)) fail(`${path}.questionIds[${j}]`, 'is in the sections two times');
      placed.add(qid);
      return qid;
    });
    return { id: id(s.id, `${path}.id`), title: str(s.title, `${path}.title`, LIMITS.title), questionIds };
  });
  if (new Set(sections.map((s) => s.id)).size !== sections.length) fail('dataset.sections', 'has a duplicate id');
  const src = obj(d.source, 'dataset.source');
  const title = str(d.title, 'dataset.title', LIMITS.title);
  const dataset: Dataset = {
    id: id(d.id, 'dataset.id'),
    title,
    questions,
    sections,
    responseCount,
    source: { kind: oneOf(src.kind, 'dataset.source.kind', SOURCES), name: str(src.name, 'dataset.source.name', LIMITS.title) },
    schemaVersion: one(d.schemaVersion, 'dataset.schemaVersion', 1)
  };

  const a = obj(root.aggregates, 'aggregates');
  const aggQuestions = arr(a.questions, 'aggregates.questions', LIMITS.questions).map((q, i) =>
    parseQuestionAggregate(q, `aggregates.questions[${i}]`, responseCount)
  );
  const aggSeen = new Set<string>();
  for (const q of aggQuestions) {
    if (!seen.has(q.questionId)) fail('aggregates.questions', 'refers to an unknown question');
    if (aggSeen.has(q.questionId)) fail('aggregates.questions', 'has a duplicate question');
    aggSeen.add(q.questionId);
  }
  const aggResponseCount = int(a.responseCount, 'aggregates.responseCount');
  if (aggResponseCount !== responseCount) fail('aggregates.responseCount', 'must equal dataset.responseCount');
  const aggregates: Aggregates = {
    schemaVersion: one(a.schemaVersion, 'aggregates.schemaVersion', 1),
    datasetId: id(a.datasetId, 'aggregates.datasetId'),
    responseCount: aggResponseCount,
    questions: aggQuestions
  };
  return {
    snapshotVersion: SNAPSHOT_VERSION,
    title: str(root.title, 'title', LIMITS.title),
    dataset,
    aggregates,
    city: parseCity(root.city),
    theme: oneOf(root.theme, 'theme', ['system', 'day', 'night'] as const)
  };
}

/**
 * Check untrusted JSON. Never throws. On success the snapshot is rebuilt from known fields only,
 * so extra properties (raw rows, say) cannot ride along.
 */
export function parseSnapshot(input: unknown): { ok: true; snapshot: Snapshot } | { ok: false; error: string } {
  try {
    return { ok: true, snapshot: parseData(obj(input, 'snapshot')) };
  } catch (e) {
    return { ok: false, error: e instanceof Bad ? e.message : 'snapshot could not be read' };
  }
}

/**
 * The privacy rules, checked again on a parsed snapshot. The Worker runs this, so a client that skips
 * buildSnapshot cannot publish what buildSnapshot would have removed. It cannot prove a hidden option was
 * hidden for a good reason, but it refuses every shape that leaks a small group or an exact answer.
 */
export function checkPublishable(snapshot: Snapshot, k: number = SMALL_GROUP_K): { ok: true } | { ok: false; error: string } {
  const kindOf = new Map(snapshot.dataset.questions.map((q) => [q.id, q.kind]));
  for (const q of snapshot.aggregates.questions) {
    const kind = kindOf.get(q.questionId);
    if (kind && COUNT_ONLY.includes(kind) && q.options.length > 0) return { ok: false, error: 'a text or date question must not have options' };
    if (q.stats && (q.stats.min !== undefined || q.stats.max !== undefined)) return { ok: false, error: 'stats must not hold min or max' };
    const hidden = q.options.filter((o) => o.hidden).length;
    if (q.stats && hidden > 0) return { ok: false, error: 'stats must not be published when an option is hidden' };
    if (q.stats?.median !== undefined && q.answered < MIN_MEDIAN_ANSWERS) return { ok: false, error: `a median needs at least ${MIN_MEDIAN_ANSWERS} answers` };
    // Exclusive options add up to `answered`: the visible counts give the hidden total. It must be k or more.
    // If every option is hidden, the total is all a viewer can learn, and it is public already.
    if (hidden > 0 && kind && EXCLUSIVE.includes(kind)) {
      const visible = q.options.reduce((sum, o) => sum + (o.hidden ? 0 : o.count), 0);
      if (visible > 0 && q.answered - visible < k) return { ok: false, error: `the hidden options can be worked out from the visible counts: fewer than ${k} answers are hidden` };
    }
    for (const o of q.options) {
      if (o.hidden && (o.count !== 0 || o.share !== 0)) return { ok: false, error: 'a hidden option must have count 0 and share 0' };
      if (!o.hidden && o.count > 0 && o.count < k) return { ok: false, error: `a visible option has fewer than ${k} answers` };
    }
  }
  return { ok: true };
}
