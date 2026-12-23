import { describe, expect, test } from 'vitest';
import { buildSnapshot, checkPublishable, COMPLEMENT_LABEL, HIDDEN_LABEL, parseSnapshot } from './snapshot';
import type { Aggregates, Dataset } from './types';

/** A small snapshot in which every field is there. */
const good = () => ({
  snapshotVersion: 1,
  title: 'Club',
  dataset: {
    id: 'd', title: 'Club', responseCount: 20, schemaVersion: 1, source: { kind: 'csv', name: 'Club' },
    questions: [
      { id: 'q1', title: 'Drink', kind: 'single', kindSource: 'detected', columnIndex: 1 },
      { id: 'q2', title: 'Age', kind: 'number', kindSource: 'user', columnIndex: 2 }
    ],
    sections: [{ id: 's1', title: 'One', questionIds: ['q1', 'q2'] }]
  },
  aggregates: {
    datasetId: 'd', responseCount: 20, schemaVersion: 1,
    questions: [
      { questionId: 'q1', answered: 20, options: [{ id: 'a', label: 'Tea', count: 12, share: 0.6 }, { id: 'b', label: 'Other', count: 8, share: 0.4, isOther: true }] },
      { questionId: 'q2', answered: 10, options: [{ id: 'c', label: '0–10', count: 10, share: 1 }], stats: { mean: 5, median: 5 } }
    ]
  },
  city: { seed: 3, scaleMode: 'count', tiers: { m: 1, l: 2, xl: 3, lOptions: 4, xlOptions: 5 } },
  theme: 'day'
});
type Path = (string | number)[];
/** The snapshot with one value changed. */
const change = (path: Path, value: unknown) => {
  const root = good() as unknown as Record<string | number, unknown>;
  let at = root;
  for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
  at[path.at(-1)!] = value;
  return root;
};
const errorOf = (value: unknown) => { const r = parseSnapshot(value); return r.ok ? 'no error' : r.error; };
const Q0: Path = ['dataset', 'questions', 0];
const S0: Path = ['dataset', 'sections', 0];
const A0: Path = ['aggregates', 'questions', 0];
const O0: Path = [...A0, 'options', 0];
const long = (n: number) => 'x'.repeat(n);
const option = (more: object) => ({ id: 'z', label: 'Z', count: 0, share: 0, ...more });

test('a full snapshot comes back the same, with nothing added and nothing lost', () => {
  const r = parseSnapshot(good());
  expect(r.ok && r.snapshot).toEqual(good());
  const extra = change(['rows'], [['secret']]);
  expect(JSON.stringify(parseSnapshot(extra))).not.toContain('secret');
});

test.each<[Path, unknown, string]>([
  [['snapshotVersion'], 2, 'snapshotVersion must be 1'],
  [['title'], 5, 'title must be text'],
  [['title'], long(301), 'title is longer than 300 characters'],
  [['theme'], 'pink', 'theme must be one of system, day, night'],
  [['dataset'], null, 'dataset must be an object'],
  [['dataset'], [], 'dataset must be an object'],
  [['dataset'], 'x', 'dataset must be an object'],
  [['dataset', 'responseCount'], -1, 'dataset.responseCount must be a whole number, zero or more'],
  [['dataset', 'responseCount'], 1.5, 'dataset.responseCount must be a whole number, zero or more'],
  [['dataset', 'responseCount'], '20', 'dataset.responseCount must be a whole number, zero or more'],
  [['dataset', 'questions'], {}, 'dataset.questions must be a list'],
  [['dataset', 'questions'], Array.from({ length: 501 }, () => 0), 'dataset.questions has more than 500 items'],
  [Q0, 7, 'dataset.questions[0] must be an object'],
  [[...Q0, 'id'], '', 'dataset.questions[0].id must not be empty'],
  [[...Q0, 'id'], long(65), 'dataset.questions[0].id is longer than 64 characters'],
  [[...Q0, 'id'], 'q2', 'dataset.questions[1].id is a duplicate'],
  [[...Q0, 'title'], 1, 'dataset.questions[0].title must be text'],
  [[...Q0, 'kind'], 'evil', 'dataset.questions[0].kind must be one of single, multi, scale, number, text, date'],
  [[...Q0, 'kindSource'], 'x', 'dataset.questions[0].kindSource must be one of detected, user'],
  [[...Q0, 'columnIndex'], -2, 'dataset.questions[0].columnIndex must be a whole number, zero or more'],
  [['dataset', 'sections'], 1, 'dataset.sections must be a list'],
  [S0, null, 'dataset.sections[0] must be an object'],
  [[...S0, 'id'], '', 'dataset.sections[0].id must not be empty'],
  [[...S0, 'title'], 1, 'dataset.sections[0].title must be text'],
  [[...S0, 'questionIds'], 'q1', 'dataset.sections[0].questionIds must be a list'],
  [[...S0, 'questionIds', 1], 'q9', 'dataset.sections[0].questionIds[1] is not a question'],
  [[...S0, 'questionIds', 1], '', 'dataset.sections[0].questionIds[1] must not be empty'],
  [['dataset', 'source'], 1, 'dataset.source must be an object'],
  [['dataset', 'source', 'kind'], 'ftp', 'dataset.source.kind must be one of csv, xlsx, paste, sheet'],
  [['dataset', 'source', 'name'], 1, 'dataset.source.name must be text'],
  [['dataset', 'title'], 1, 'dataset.title must be text'],
  [['dataset', 'id'], '', 'dataset.id must not be empty'],
  [['dataset', 'schemaVersion'], 2, 'dataset.schemaVersion must be 1'],
  [['aggregates'], 1, 'aggregates must be an object'],
  [['aggregates', 'questions'], 1, 'aggregates.questions must be a list'],
  [['aggregates', 'schemaVersion'], 2, 'aggregates.schemaVersion must be 1'],
  [['aggregates', 'datasetId'], '', 'aggregates.datasetId must not be empty'],
  [['aggregates', 'responseCount'], 'x', 'aggregates.responseCount must be a whole number, zero or more'],
  [['aggregates', 'responseCount'], 21, 'aggregates.responseCount must equal dataset.responseCount'],
  [A0, 1, 'aggregates.questions[0] must be an object'],
  [[...A0, 'questionId'], '', 'aggregates.questions[0].questionId must not be empty'],
  [[...A0, 'questionId'], 'q9', 'aggregates.questions refers to an unknown question'],
  [[...A0, 'questionId'], 'q2', 'aggregates.questions has a duplicate question'],
  [[...A0, 'answered'], -1, 'aggregates.questions[0].answered must be a whole number, zero or more'],
  [[...A0, 'answered'], 21, 'aggregates.questions[0].answered is more than the response count'],
  [[...A0, 'options'], 1, 'aggregates.questions[0].options must be a list'],
  [[...A0, 'options'], Array.from({ length: 201 }, () => 0), 'aggregates.questions[0].options has more than 200 items'],
  [O0, 1, 'aggregates.questions[0].options[0] must be an object'],
  [[...O0, 'id'], '', 'aggregates.questions[0].options[0].id must not be empty'],
  [[...O0, 'label'], 1, 'aggregates.questions[0].options[0].label must be text'],
  [[...O0, 'label'], long(201), 'aggregates.questions[0].options[0].label is longer than 200 characters'],
  [[...O0, 'count'], 1.5, 'aggregates.questions[0].options[0].count must be a whole number, zero or more'],
  [[...O0, 'count'], 21, 'aggregates.questions[0].options[0].count is more than the answered count'],
  [[...O0, 'share'], 'x', 'aggregates.questions[0].options[0].share must be a number'],
  [[...O0, 'share'], NaN, 'aggregates.questions[0].options[0].share must be a number'],
  [[...O0, 'share'], 1.01, 'aggregates.questions[0].options[0].share must be between 0 and 1'],
  [[...O0, 'share'], -0.01, 'aggregates.questions[0].options[0].share must be between 0 and 1'],
  [[...O0, 'hidden'], false, 'aggregates.questions[0].options[0].hidden must be true'],
  [[...O0, 'isOther'], 'yes', 'aggregates.questions[0].options[0].isOther must be true or false'],
  [O0, option({ hidden: true, hiddenReason: 'big' }), 'aggregates.questions[0].options[0].hiddenReason must be small or complement'],
  [O0, option({ hidden: true, count: 1 }), 'aggregates.questions[0].options[0] a hidden option must have count 0 and share 0'],
  [O0, option({ hidden: true, share: 0.1 }), 'aggregates.questions[0].options[0] a hidden option must have count 0 and share 0'],
  [[...A0, 'stats'], 1, 'aggregates.questions[0].stats must be an object'],
  [[...A0, 'stats'], { mean: 'x' }, 'aggregates.questions[0].stats.mean must be a number'],
  [[...A0, 'stats'], { mean: 1, median: 'x' }, 'aggregates.questions[0].stats.median must be a number'],
  [[...A0, 'stats'], { mean: 1, min: 'x' }, 'aggregates.questions[0].stats.min must be a number'],
  [[...A0, 'stats'], { mean: 1, max: 'x' }, 'aggregates.questions[0].stats.max must be a number'],
  [['city'], 1, 'city must be an object'],
  [['city', 'seed'], 'x', 'city.seed must be a whole number, zero or more'],
  [['city', 'scaleMode'], 'x', 'city.scaleMode must be one of share, count'],
  [['city', 'tiers'], 1, 'city.tiers must be an object'],
  ...(['m', 'l', 'xl', 'lOptions', 'xlOptions'].map((k): [Path, unknown, string] => [['city', 'tiers', k], -1, `city.tiers.${k} must be a whole number, zero or more`]))
])('case %#', (path, value, message) => expect(errorOf(change(path, value)).replace(': ', ' '), JSON.stringify(path)).toBe(message));

test('the whole input can be anything, and it never throws', () => {
  for (const x of [null, undefined, 5, 'x', []]) expect(errorOf(x)).toBe('snapshot: must be an object');
  const trap = { get snapshotVersion() { throw new Error('boom'); } };
  expect(errorOf(trap)).toBe('snapshot could not be read');
});

test('values at the limit are accepted', () => {
  for (const [path, value] of [[['title'], long(300)], [[...O0, 'label'], long(200)], [[...O0, 'share'], 0], [[...O0, 'share'], 1], [[...O0, 'count'], 20], [[...A0, 'options'], Array.from({ length: 200 }, (_, i) => option({ id: `o${i}` }))], [[...O0, 'id'], long(64)], [['city'], { seed: 0 }]] as [Path, unknown][]) expect(errorOf(change(path, value)), String(path)).toBe('no error');
});

test('the marks of an option come back only when they are there', () => {
  const read = (o: object) => { const r = parseSnapshot(change(O0, o)); return r.ok ? r.snapshot.aggregates.questions[0]!.options[0] : null; };
  expect(read(option({ hidden: true, hiddenReason: 'small' }))).toEqual(option({ hidden: true, hiddenReason: 'small' }));
  expect(read(option({ hidden: true, hiddenReason: 'complement' }))).toEqual(option({ hidden: true, hiddenReason: 'complement' }));
  expect(read(option({ hidden: true }))).toEqual(option({ hidden: true }));
  expect(read(option({ hiddenReason: 'small' }))).toEqual(option({}));
  expect(read(option({ isOther: true }))).toEqual(option({ isOther: true }));
  expect(read(option({ isOther: false }))).toEqual(option({}));
});

describe('what buildSnapshot publishes', () => {
  const dataset = (kind: 'number' | 'single' | 'date'): Dataset => ({ ...(good().dataset as unknown as Dataset), questions: [{ id: 'q1', title: 'Q', kind, kindSource: 'user', columnIndex: 1 }], sections: [{ id: 's', title: 'S', questionIds: ['q1'] }] });
  const make = (kind: 'number' | 'single' | 'date', counts: number[], stats?: { mean: number; median: number; min: number; max: number }, k?: number) => {
    const answered = counts.reduce((a, b) => a + b, 0);
    const aggregates: Aggregates = { schemaVersion: 1, datasetId: 'd', responseCount: answered, questions: [{ questionId: 'q1', answered, options: counts.map((count, i) => ({ id: `o${i}`, label: `L${i}`, count, share: count / answered })), ...(stats ? { stats } : {}) }] };
    return buildSnapshot({ dataset: { ...dataset(kind), responseCount: answered }, aggregates, city: { seed: 1 }, theme: 'system' }, k === undefined ? {} : { k });
  };
  const labels = (r: ReturnType<typeof make>) => r.snapshot.aggregates.questions[0]!.options.map((o) => o.label);

  test('the words for hidden answers', () => {
    expect([HIDDEN_LABEL, COMPLEMENT_LABEL]).toEqual(['Fewer than 3', 'Hidden for privacy']);
  });
  test('with no personal columns the report is empty, and nothing is hidden in large groups', () => {
    expect(make('single', [5, 6]).report).toEqual({ removedColumns: [], hiddenOptions: 0, hiddenInQuestions: [], countOnlyQuestions: [] });
  });
  test('the limit is 3 unless the caller gives another', () => {
    expect(make('single', [3, 9, 9]).report.hiddenOptions).toBe(0);
    expect(make('single', [2, 9, 9]).report).toMatchObject({ hiddenOptions: 2, hiddenInQuestions: ['Q'] });
    expect(make('single', [3, 9, 9], undefined, 5).report.hiddenOptions).toBe(2);
  });
  test('a date question gives only the number of answers', () => {
    const r = make('date', [5, 5]);
    expect(r.snapshot.aggregates.questions[0]).toEqual({ questionId: 'q1', answered: 10, options: [] });
    expect(r.report.countOnlyQuestions).toEqual(['Q']);
  });
  test('bins of a number question have round edges that hide the exact extremes', () => {
    const s = (min: number, max: number) => ({ mean: 5, median: 5, min, max });
    expect(labels(make('number', [5, 5, 5, 5], s(3, 23)))).toEqual(['0–10', '10–15', '15–20', '20–25']);
    expect(labels(make('number', [5, 5], s(0, 4)))).toEqual(['-2–2', '2–6']);
    expect(labels(make('number', [5, 5], s(0, 2)))).toEqual(['-1–1', '1–3']);
    expect(labels(make('number', [5, 5], s(0, 10)))).toEqual(['-5–5', '5–15']);
    expect(labels(make('number', [5, 5], s(0, 0.4)))).toEqual(['-0.2–0.2', '0.2–0.6']);
    expect(labels(make('number', [9], s(7, 7)))).toEqual(['L0']); // one value: nothing to round
  });
  test('only a number question with its extremes gets new bins', () => {
    expect(labels(make('single', [5, 5], { mean: 1, median: 1, min: 0, max: 4 }))).toEqual(['L0', 'L1']);
    expect(labels(make('number', [5, 5]))).toEqual(['L0', 'L1']);
  });
  test('the median needs ten answers', () => {
    const s = { mean: 5, median: 5, min: 0, max: 9 };
    const stats = (counts: number[]) => make('number', counts, s).snapshot.aggregates.questions[0]!.stats;
    expect(stats([5, 5])).toEqual({ mean: 5, median: 5 });
    expect(stats([5, 4])).toEqual({ mean: 5 });
    const nine = parseSnapshot(change(['aggregates', 'questions', 1, 'answered'], 10));
    expect(nine.ok && checkPublishable(nine.snapshot)).toEqual({ ok: true });
  });
});
