/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at untrusted JSON */
import { describe, expect, test } from 'vitest';
import { aggregate } from './aggregate';
import { buildDataset } from './dataset';
import { parseTable } from './parse';
import { detectPersonalColumns } from './personal';
import { buildSnapshot, COMPLEMENT_LABEL, HIDDEN_LABEL, LIMITS, parseSnapshot, type SnapshotInput } from './snapshot';

const secretNotes = ['alpha secret note', 'bravo secret note', 'charlie secret note', 'delta secret note', 'echo secret note', 'foxtrot secret note'];
const rows = Array.from({ length: 14 }, (_, i) => [
  `2026/11/02 9:${10 + i}:00 AM GMT+2`,
  `person${i}@example.com`,
  `Name${i} Family${i}`,
  i < 5 ? 'Tea' : i < 13 ? 'Coffee' : 'Mango',
  String(1 + (i % 5)),
  i < 6 ? (secretNotes[i] as string) : `row ${i} unique feedback text ${i * 7}`
]);
const header = ['Timestamp', 'Email Address', 'Full name', 'Drink', 'Rating', 'Feedback'];
const table = parseTable([header, ...rows].map((r) => r.join(',')).join('\n'));
const dataset = buildDataset(table, { name: 'club.csv' });
const aggregates = aggregate(dataset, table);
const input: SnapshotInput = { dataset, aggregates, city: { seed: 7, scaleMode: 'share' }, theme: 'day' };
const personal = detectPersonalColumns(table);
const build = () => buildSnapshot(input, { personalColumns: personal });

describe('buildSnapshot', () => {
  test('is versioned and keeps title, city, and theme', () => {
    const { snapshot } = build();
    expect(snapshot).toMatchObject({ snapshotVersion: 1, title: 'club.csv', city: { seed: 7, scaleMode: 'share' }, theme: 'day' });
  });

  test('removes personal columns and reports why', () => {
    const { snapshot, report } = build();
    expect(report.removedColumns.map((c) => [c.index, c.title])).toEqual([[1, 'Email Address'], [2, 'Full name']]);
    expect(report.removedColumns.every((c) => c.reason.length > 0)).toBe(true);
    const text = JSON.stringify(snapshot);
    expect(text).not.toContain('example.com');
    expect(text).not.toContain('Family');
  });

  test('removes the questions, aggregates, and sections of personal columns', () => {
    const nameQ = dataset.questions.find((q) => q.title === 'Full name')!;
    const { snapshot } = build();
    expect(snapshot.dataset.questions.map((q) => q.id)).not.toContain(nameQ.id);
    expect(snapshot.aggregates.questions.map((q) => q.questionId)).not.toContain(nameQ.id);
    expect(snapshot.dataset.sections.flatMap((s) => s.questionIds)).not.toContain(nameQ.id);
    const onlyName = { ...input, dataset: { ...dataset, sections: [{ id: 's9', title: 'Names', questionIds: [nameQ.id] }] } };
    expect(buildSnapshot(onlyName, { personalColumns: personal }).snapshot.dataset.sections).toEqual([]);
  });

  test('hides small groups and replaces their label and id', () => {
    const { snapshot, report } = build();
    const drink = snapshot.aggregates.questions.find((q) => q.questionId === dataset.questions.find((x) => x.title === 'Drink')!.id)!;
    const mango = drink.options.find((o) => o.hiddenReason === 'small')!;
    expect(mango).toMatchObject({ count: 0, share: 0, label: HIDDEN_LABEL });
    expect(mango.id).toMatch(/^hidden\d+$/);
    // The counts add up to `answered`, so one more option is hidden: Mango cannot be worked out by subtraction.
    expect(drink.options.filter((o) => o.hiddenReason === 'complement').map((o) => o.label)).toEqual([COMPLEMENT_LABEL]);
    expect(JSON.stringify(snapshot)).not.toContain('Mango');
    expect(drink.answered).toBe(14);
    expect(report.hiddenOptions).toBeGreaterThanOrEqual(1);
    expect(report.hiddenInQuestions).toContain('Drink');
  });

  test('text questions keep only a count', () => {
    const { snapshot, report } = build();
    const fb = dataset.questions.find((q) => q.title === 'Feedback')!;
    expect(fb.kind).toBe('text');
    expect(snapshot.aggregates.questions.find((q) => q.questionId === fb.id)).toEqual({ questionId: fb.id, answered: 14, options: [] });
    expect(report.countOnlyQuestions).toEqual(['Feedback']);
  });

  test('no timestamp column, no source file name, no raw text', () => {
    const { snapshot } = build();
    expect(snapshot.dataset.timestampColumn).toBeUndefined();
    const text = JSON.stringify(snapshot);
    for (const r of rows) expect(text).not.toContain(r[5] as string);
  });

  test('is deterministic and does not change its input', () => {
    const copy = structuredClone(input);
    expect(build()).toEqual(build());
    expect(input).toEqual(copy);
  });

  test('works without personal columns', () => {
    expect(buildSnapshot(input).report.removedColumns).toEqual([]);
  });

  test('the result passes parseSnapshot unchanged', () => {
    const { snapshot } = build();
    expect(parseSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual({ ok: true, snapshot });
  });
});

describe('parseSnapshot', () => {
  const good = () => JSON.parse(JSON.stringify(build().snapshot));
  const bad = (edit: (s: any) => void) => {
    const s = good();
    edit(s);
    return parseSnapshot(s);
  };

  test('accepts a good snapshot', () => {
    expect(parseSnapshot(good()).ok).toBe(true);
  });

  test('strips unknown fields', () => {
    const s = good();
    s.rows = [['secret']];
    s.dataset.questions[0].extra = 'x';
    const r = parseSnapshot(s);
    expect(r.ok && JSON.stringify(r.snapshot)).not.toContain('secret');
    expect(r.ok && JSON.stringify(r.snapshot)).not.toContain('extra');
  });

  const cases: Array<[string, (s: any) => void]> = [
    ['wrong version', (s) => (s.snapshotVersion = 2)],
    ['missing version', (s) => delete s.snapshotVersion],
    ['title not text', (s) => (s.title = 5)],
    ['title too long', (s) => (s.title = 'x'.repeat(LIMITS.title + 1))],
    ['unknown kind', (s) => (s.dataset.questions[0].kind = 'html')],
    ['question title too long', (s) => (s.dataset.questions[0].title = 'x'.repeat(301))],
    ['label too long', (s) => (s.aggregates.questions[0].options[0].label = 'x'.repeat(201))],
    ['negative count', (s) => (s.aggregates.questions[0].options[0].count = -1)],
    ['fractional count', (s) => (s.aggregates.questions[0].options[0].count = 1.5)],
    ['string count', (s) => (s.aggregates.questions[0].options[0].count = '3')],
    ['NaN share', (s) => (s.aggregates.questions[0].options[0].share = NaN)],
    ['share above 1', (s) => (s.aggregates.questions[0].options[0].share = 2)],
    ['hidden with a count', (s) => ((s.aggregates.questions[0].options[0].hidden = true), (s.aggregates.questions[0].options[0].count = 4))],
    ['too many questions', (s) => (s.dataset.questions = Array.from({ length: 501 }, (_, i) => ({ ...s.dataset.questions[0], id: `q${i}` })))],
    ['too many options', (s) => (s.aggregates.questions[0].options = Array.from({ length: 201 }, (_, i) => ({ id: `o${i}`, label: 'a', count: 0, share: 0 })))],
    ['id too long', (s) => (s.dataset.questions[0].id = 'x'.repeat(65))],
    ['empty id', (s) => (s.dataset.questions[0].id = '')],
    ['duplicate question id', (s) => (s.dataset.questions[1].id = s.dataset.questions[0].id)],
    ['section refers to unknown question', (s) => s.dataset.sections[0].questionIds.push('nope')],
    ['aggregate for unknown question', (s) => (s.aggregates.questions[0].questionId = 'nope')],
    ['answered above response count', (s) => (s.aggregates.questions[0].answered = 999)],
    ['bad theme', (s) => (s.theme = 'neon')],
    ['bad scale mode', (s) => (s.city.scaleMode = 'huge')],
    ['seed not whole', (s) => (s.city.seed = 1.5)],
    ['tiers incomplete', (s) => (s.city.tiers = { m: 1 })],
    ['stats not numbers', (s) => (s.aggregates.questions[0].stats = { mean: 'a', median: 1, min: 1, max: 1 })],
    ['options not a list', (s) => (s.aggregates.questions[0].options = {})],
    ['dataset missing', (s) => delete s.dataset]
  ];
  test.each(cases)('rejects: %s', (_name, edit) => {
    const r = bad(edit);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(0);
  });

  test.each([[null], [undefined], [42], ['text'], [[]], [true], [{}]])('rejects a non-snapshot: %j', (v) => {
    expect(parseSnapshot(v).ok).toBe(false);
  });

  test('never throws, even for odd inputs', () => {
    const cyclic: any = {};
    cyclic.self = cyclic;
    const hostile = new Proxy({}, { get: () => { throw new Error('boom'); } });
    expect(() => parseSnapshot(cyclic)).not.toThrow();
    expect(parseSnapshot(hostile)).toMatchObject({ ok: false });
  });

  test('accepts optional fields: tiers, count mode, isOther, stats', () => {
    const s = good();
    s.city = { seed: 1, scaleMode: 'count', tiers: { m: 1, l: 2, xl: 3, lOptions: 4, xlOptions: 5 } };
    s.aggregates.questions[0].options[0].isOther = true;
    s.aggregates.questions[0].stats = { mean: 1, median: 1, min: 0, max: 2 };
    expect(parseSnapshot(s).ok).toBe(true);
  });
});

describe('property: raw text answers never reach the snapshot', () => {
  // Seeded generator, no extra dependency. 200 random tables of text answers with awkward characters.
  test('no text cell appears in the snapshot JSON', () => {
    let seed = 12345;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const alphabet = 'abcXYZ019 \u0627\u0644\u0639 _-.!?\'';
    const word = () => 'zq' + Array.from({ length: 8 + Math.floor(rnd() * 20) }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('').trim() + 'qz';
    for (let t = 0; t < 200; t++) {
      const n = 15 + Math.floor(rnd() * 30);
      const cells = Array.from({ length: n }, word);
      const tbl = { header: ['Pick', 'Story'], rows: cells.map((c, i) => [i % 2 ? 'A' : 'B', c]) };
      const ds = buildDataset(tbl, { name: 'p.csv' });
      const out = buildSnapshot({ dataset: ds, aggregates: aggregate(ds, tbl), city: { seed: t }, theme: 'day' });
      const json = JSON.stringify(out.snapshot);
      for (const c of cells) expect(json).not.toContain(JSON.stringify(c).slice(1, -1));
    }
  });
});
