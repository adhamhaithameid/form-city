/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at untrusted JSON */
import { describe, expect, test } from 'vitest';
import { aggregate } from './aggregate';
import { buildDataset } from './dataset';
import { parseTable } from './parse';
import { detectPersonalColumns } from './personal';
import { buildSnapshot, checkPublishable, HIDDEN_LABEL, LIMITS, parseSnapshot, type SnapshotInput } from './snapshot';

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
    // Mango, and one more that stops a subtraction, are one entry at the end. Nothing says how many they are, or why.
    expect(drink.options.filter((o) => o.hidden)).toEqual([{ id: 'hidden0', label: HIDDEN_LABEL, count: 0, share: 0, hidden: true }]);
    expect(drink.options.at(-1)!.hidden).toBe(true);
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

  test('keyword themes never leave the device', () => {
    const fb = dataset.questions.find((q) => q.title === 'Feedback')!;
    // The input does have themes (the words repeat) ...
    const themes = aggregates.questions.find((q) => q.questionId === fb.id)?.themes ?? [];
    expect(themes.length).toBeGreaterThan(0);
    // ... and the snapshot has none, for any question.
    const { snapshot } = build();
    expect(JSON.stringify(snapshot)).not.toContain('themes');
    expect(JSON.stringify(snapshot)).not.toContain(themes[0]!.label);
    expect(snapshot.aggregates.questions.every((q) => !('themes' in q))).toBe(true);
  });

  test('no timestamp column, no source file name, no raw text', () => {
    const { snapshot } = build();
    expect(snapshot.dataset.timestampColumn).toBeUndefined();
    const text = JSON.stringify(snapshot);
    for (const r of rows) expect(text).not.toContain(r[5] as string);
    // The real timestamp cells ("2026/11/02 9:10:00 AM GMT+2") and any date or time fragment of them stay out.
    for (const r of rows) expect(text).not.toContain(r[0] as string);
    expect(text).not.toMatch(/2026\/11\/02|GMT\+2|\d{1,2}:\d{2}:\d{2}/);
    expect(JSON.stringify(parseSnapshot(JSON.parse(text)))).not.toMatch(/GMT\+2|timestampColumn/);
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
    ['aggregate response count differs from dataset', (s) => (s.aggregates.responseCount = s.dataset.responseCount + 1)],
    ['option count above answered', (s) => ((s.aggregates.questions[0].options[0].count = s.aggregates.questions[0].answered + 1), (s.aggregates.questions[0].options[0].share = 1))],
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

describe('number questions do not publish exact extremes', () => {
  // 12 respondents. Exact minimum 23, exact maximum 57. The bins hold 3 or more people each.
  const ages = [23, 23, 23, 30, 30, 30, 38, 38, 38, 55, 56, 57];
  const tbl = parseTable(['Age', ...ages.map(String)].join('\n'));
  const ds = buildDataset(tbl, { name: 'ages.csv' });
  const agg = aggregate(ds, tbl);
  const q = ds.questions[0]!;
  const published = () => {
    const { snapshot } = buildSnapshot({ dataset: ds, aggregates: agg, city: { seed: 1 }, theme: 'day' });
    return snapshot.aggregates.questions.find((x) => x.questionId === q.id)!;
  };

  test('the fixture is a number question with exact extremes before publishing', () => {
    expect(q.kind).toBe('number');
    expect(agg.questions[0]!.stats).toMatchObject({ min: 23, max: 57 });
  });

  test('stats keep mean and median but drop min and max', () => {
    const stats = published().stats;
    expect(stats).toBeDefined();
    expect(stats).not.toHaveProperty('min');
    expect(stats).not.toHaveProperty('max');
    expect(stats).toHaveProperty('mean');
    expect(stats).toHaveProperty('median');
  });

  test('the first and last labels are rounded outward, so they are not the exact extremes', () => {
    const labels = published().options.map((o) => o.label);
    const numbers = labels.flatMap((l) => (l.match(/-?\d+(\.\d+)?/g) ?? []).map(Number));
    expect(numbers).not.toContain(23);
    expect(numbers).not.toContain(57);
    expect(Math.min(...numbers)).toBeLessThan(23);
    expect(Math.max(...numbers)).toBeGreaterThan(57);
    expect(JSON.stringify(published())).not.toMatch(/"(min|max)"/);
  });

  test('labels stay in order: every bin starts where the one before ends', () => {
    const edges = published().options.map((o) => o.label.split('–').map(Number));
    for (let i = 1; i < edges.length; i++) expect(edges[i]![0]).toBe(edges[i - 1]![1]);
  });

  test('a round extreme still moves outward', () => {
    const t = parseTable(['Score', ...[20, 20, 20, 30, 30, 30, 50, 50, 50].map(String)].join('\n'));
    const d = buildDataset(t, { name: 's.csv' });
    d.questions[0]!.kind = 'number';
    const { snapshot } = buildSnapshot({ dataset: d, aggregates: aggregate(d, t), city: { seed: 1 }, theme: 'day' });
    const labels = snapshot.aggregates.questions[0]!.options.map((o) => o.label);
    expect(Number(labels[0]!.split(/(?<=\d)–/)[0])).toBeLessThan(20);
    expect(Number(labels.at(-1)!.split(/(?<=\d)–/)[1])).toBeGreaterThan(50);
  });

  test('negative and tiny values are bounded too', () => {
    const t = parseTable(['Delta', ...[-4.5, -4.5, -4.5, 0.25, 0.25, 0.25, 3.5, 3.5, 3.5].map(String)].join('\n'));
    const d = buildDataset(t, { name: 'd.csv' });
    d.questions[0]!.kind = 'number';
    const { snapshot } = buildSnapshot({ dataset: d, aggregates: aggregate(d, t), city: { seed: 1 }, theme: 'day' });
    const nums = snapshot.aggregates.questions[0]!.options.flatMap((o) => o.label.split(/(?<=\d)–/).map(Number));
    expect(Math.min(...nums)).toBeLessThan(-4.5);
    expect(Math.max(...nums)).toBeGreaterThan(3.5);
  });

  test('a question where everybody gave one value keeps that single label (a group, not a person)', () => {
    const t = parseTable(['Seats', ...Array(5).fill('4')].join('\n'));
    const d = buildDataset(t, { name: 'o.csv' });
    d.questions[0]!.kind = 'number';
    const { snapshot } = buildSnapshot({ dataset: d, aggregates: aggregate(d, t), city: { seed: 1 }, theme: 'day' });
    expect(snapshot.aggregates.questions[0]!.options.map((o) => o.label)).toEqual(['4']);
  });

  test('an all-zero number question does not break the rounding', () => {
    const t = parseTable(['Z', ...Array(4).fill('0')].join('\n'));
    const d = buildDataset(t, { name: 'z.csv' });
    d.questions[0]!.kind = 'number';
    expect(() => buildSnapshot({ dataset: d, aggregates: aggregate(d, t), city: { seed: 1 }, theme: 'day' })).not.toThrow();
  });
});

describe('number bin edges follow the range, not the size of the numbers (fc-ztq)', () => {
  const labelsFor = (values: number[]) => {
    const t = parseTable(['V', ...values.map(String)].join('\n'));
    const d = buildDataset(t, { name: 'v.csv' });
    d.questions[0]!.kind = 'number';
    const { snapshot } = buildSnapshot({ dataset: d, aggregates: aggregate(d, t), city: { seed: 1 }, theme: 'day' });
    return snapshot.aggregates.questions[0]!.options.map((o) => o.label);
  };
  const repeat = (vs: number[], n = 3) => vs.flatMap((v) => Array(n).fill(v) as number[]);
  const bounds = (labels: string[]) => labels.map((l) => l.split(/(?<=\d)–/).map(Number) as [number, number]);
  const expectCovers = (labels: string[], min: number, max: number) => {
    expect(new Set(labels).size).toBe(labels.length);
    const b = bounds(labels);
    expect(b[0]![0]).toBeLessThan(min);
    expect(b.at(-1)![1]).toBeGreaterThan(max);
    for (const [lo, hi] of b) expect(lo).toBeLessThan(hi);
    for (let i = 1; i < b.length; i++) expect(b[i]![0]).toBe(b[i - 1]![1]);
  };

  test('years 2015 to 2024 get distinct labels that cover every year', () => {
    const labels = labelsFor(repeat([2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]));
    expect(labels.length).toBeGreaterThan(1);
    expectCovers(labels, 2015, 2024);
  });

  test('ages 60 to 65 get distinct labels that cover every age', () => {
    const labels = labelsFor(repeat([60, 61, 62, 63, 64, 65]));
    expectCovers(labels, 60, 65);
  });

  test('a negative range is covered with distinct labels', () => {
    const labels = labelsFor(repeat([-2024, -2020, -2018, -2015]));
    expectCovers(labels, -2024, -2015);
  });

  test('a narrow range around zero is covered', () => {
    const labels = labelsFor(repeat([-0.3, -0.1, 0.1, 0.3]));
    expectCovers(labels, -0.3, 0.3);
  });

  test('one value keeps a single label', () => {
    expect(labelsFor(Array(4).fill(2019))).toEqual(['2019']);
  });

  test('a small group is still hidden, and its label stays the hidden label', () => {
    const labels = labelsFor([2015, 2015, 2020, 2020, 2020, 2020, 2024, 2024, 2024, 2024, 2024]);
    expect(labels).toContain(HIDDEN_LABEL);
  });
});

describe('checkPublishable: complement, stats and median (fc-kdy.18)', () => {
  const kids = (...counts: Array<number | 'h'>) =>
    counts.map((c, i) => (c === 'h' ? { id: `hidden${i}`, label: HIDDEN_LABEL, count: 0, share: 0, hidden: true as const } : { id: `o${i}`, label: `Option ${i}`, count: c, share: 0.1 }));
  const forged = (kind: string, options: unknown[], answered: number, stats?: unknown) => {
    const s = JSON.parse(JSON.stringify(build().snapshot));
    const qid = s.aggregates.questions[0].questionId;
    s.dataset.questions.find((q: any) => q.id === qid).kind = kind;
    s.aggregates.questions[0] = { questionId: qid, answered, options, ...(stats ? { stats } : {}) };
    return checkPublishable(s);
  };

  test.each(['single', 'scale', 'number'])('%s: one hidden option with visible 5 and 4, answered 10, is refused', (kind) => {
    const r = forged(kind, kids(5, 4, 'h'), 10);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/subtract|complement|hidden/i);
  });

  test('exclusive options: a hidden total of k or more is fine', () => {
    expect(forged('single', kids(5, 'h', 'h'), 8).ok).toBe(true);
    expect(forged('single', kids(4, 3, 'h'), 10).ok).toBe(true);
  });

  test('exclusive options: every option hidden reveals only the total, so it is fine', () => {
    expect(forged('single', kids('h', 'h'), 2).ok).toBe(true);
  });

  test('multi questions are not exclusive, so the complement rule does not apply', () => {
    expect(forged('multi', kids(5, 4, 'h'), 10).ok).toBe(true);
  });

  test('no hidden option: no complement rule', () => {
    expect(forged('single', kids(5, 5), 10).ok).toBe(true);
  });

  test('stats on a question with a hidden option are refused', () => {
    const r = forged('number', kids(6, 'h', 'h'), 12, { mean: 3, median: 3 });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/stats/);
  });

  test('stats on a question with no hidden option are fine from 10 answers', () => {
    expect(forged('number', kids(6, 6), 12, { mean: 3, median: 3 }).ok).toBe(true);
  });

  test('a median under 10 answers is refused, a mean alone is fine', () => {
    const r = forged('number', kids(5, 4), 9, { mean: 3, median: 3 });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/median/);
    expect(forged('number', kids(5, 4), 9, { mean: 3 }).ok).toBe(true);
  });

  test('parseSnapshot accepts stats with no median', () => {
    const s = JSON.parse(JSON.stringify(build().snapshot));
    s.aggregates.questions[0].stats = { mean: 2 };
    const p = parseSnapshot(s);
    expect(p.ok && p.snapshot.aggregates.questions[0]!.stats).toEqual({ mean: 2 });
  });

  // buildSnapshot must never make a snapshot that the check refuses.
  const drinkId = dataset.questions.find((q) => q.title === 'Drink')!.id;
  const publish = (kind: 'single' | 'number', counts: number[], stats?: { mean: number; median: number; min: number; max: number }) => {
    const ds = { ...dataset, questions: dataset.questions.map((q) => (q.id === drinkId ? { ...q, kind } : q)) };
    const answered = counts.reduce((a, b) => a + b, 0);
    const options = counts.map((c, i) => ({ id: `o${i}`, label: `${i * 10}`, count: c, share: answered ? c / answered : 0 }));
    const agg = { ...aggregates, questions: [{ questionId: drinkId, answered, options, ...(stats ? { stats } : {}) }] };
    const { snapshot } = buildSnapshot({ dataset: ds, aggregates: agg, city: { seed: 1 }, theme: 'day' });
    return snapshot;
  };

  test('buildSnapshot output always passes the check, for every small count mix', () => {
    let n = 0;
    const lens = [2, 3, 4, 5];
    for (const len of lens) {
      const total = (4) ** len;
      for (let code = 0; code < total; code++) {
        const counts = Array.from({ length: len }, (_, i) => [0, 1, 2, 7][Math.floor(code / 4 ** i) % 4] as number);
        if (counts.every((c) => c === 0)) continue;
        const r = checkPublishable(publish('single', counts));
        expect(r, JSON.stringify(counts)).toEqual({ ok: true });
        n++;
      }
    }
    expect(n).toBeGreaterThan(500);
  });

  test('buildSnapshot drops stats when an option is hidden, and drops the median under 10 answers', () => {
    const hiddenOne = publish('number', [1, 12], { mean: 5, median: 5, min: 1, max: 20 });
    expect(hiddenOne.aggregates.questions[0]!.stats).toBeUndefined();
    const nine = publish('number', [4, 5], { mean: 5, median: 5, min: 1, max: 20 }).aggregates.questions[0]!.stats;
    expect(nine).toEqual({ mean: 5 });
    const ten = publish('number', [5, 5], { mean: 5, median: 5, min: 1, max: 20 }).aggregates.questions[0]!.stats;
    expect(ten).toEqual({ mean: 5, median: 5 });
  });
});

describe('checkPublishable', () => {
  const clean = () => JSON.parse(JSON.stringify(build().snapshot));
  const run = (edit: (s: any) => void, k?: number) => {
    const s = clean();
    edit(s);
    return checkPublishable(s, k);
  };

  test('accepts what buildSnapshot makes', () => {
    expect(checkPublishable(build().snapshot)).toEqual({ ok: true });
    expect(checkPublishable(buildSnapshot(input).snapshot)).toEqual({ ok: true });
  });

  const textQ = () => {
    const fb = dataset.questions.find((q) => q.title === 'Feedback')!;
    return fb.id;
  };
  const bad: Array<[string, (s: any) => void, RegExp]> = [
    ['options on a text question', (s) => s.aggregates.questions.find((q: any) => q.questionId === textQ()).options.push({ id: 'x', label: 'secret', count: 5, share: 0.3 }), /text or date/],
    ['a visible count below k', (s) => Object.assign(s.aggregates.questions.find((q: any) => q.options.length).options[0], { count: 2, share: 0.1, hidden: undefined }), /fewer than 3/],
    ['stats.min', (s) => (s.aggregates.questions[0].stats = { mean: 1, median: 1, min: 1 }), /min or max/],
    ['stats.max', (s) => (s.aggregates.questions[0].stats = { mean: 1, median: 1, max: 1 }), /min or max/],
    ['a hidden option with a count', (s) => (s.aggregates.questions.find((q: any) => q.options.some((o: any) => o.hidden)).options.find((o: any) => o.hidden).count = 5), /hidden option/],
    ['a hidden option with a share', (s) => (s.aggregates.questions.find((q: any) => q.options.some((o: any) => o.hidden)).options.find((o: any) => o.hidden).share = 0.5), /hidden option/]
  ];
  test.each(bad)('rejects %s', (_n, edit, why) => {
    const r = run(edit);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(why);
  });

  test('a visible zero count is fine, and k can be raised', () => {
    expect(run((s) => Object.assign(s.aggregates.questions.find((q: any) => q.options.length).options[0], { count: 0, share: 0 })).ok).toBe(true);
    expect(run(() => undefined, 1000).ok).toBe(false);
  });

  test('parseSnapshot keeps min and max if sent, so the check can see them', () => {
    const s = clean();
    s.aggregates.questions[0].stats = { mean: 1, median: 1, min: 0, max: 2 };
    const parsed = parseSnapshot(s);
    expect(parsed.ok && parsed.snapshot.aggregates.questions[0]!.stats).toMatchObject({ min: 0, max: 2 });
    expect(parsed.ok && checkPublishable(parsed.snapshot).ok).toBe(false);
  });
});

describe('what a viewer can calculate from the hidden answers', () => {
  const publish = (header: string, cells: string[]) => {
    const table = parseTable([header, ...cells].join('\n'));
    const ds = buildDataset(table, { name: 'x' });
    const { snapshot } = buildSnapshot({ dataset: ds, aggregates: aggregate(ds, table), city: { seed: 1 }, theme: 'system' });
    expect(checkPublishable(snapshot)).toEqual({ ok: true });
    return snapshot.aggregates.questions[0]!;
  };
  test('the place of a hidden rating does not say which rating it is', () => {
    const q = publish('Rate', [...Array(6).fill('5'), ...Array(5).fill('4'), ...Array(5).fill('3'), ...Array(3).fill('2'), '1']);
    expect(q.options.map((o) => o.label)).toEqual(['3', '4', '5', HIDDEN_LABEL]);
    expect(JSON.stringify(q)).not.toMatch(/small|complement/);
  });
  test('when all answers are of few people, only their number is there', () => {
    expect(publish('Rate', ['2', '5'])).toEqual({ questionId: expect.any(String), answered: 2, options: [] });
  });
});

describe('a file that repeats things to fill the memory', () => {
  const good = () => structuredClone(build().snapshot);
  test.each([
    ['a question in two sections', (s: ReturnType<typeof good>) => s.dataset.sections.push({ ...s.dataset.sections[0]!, id: 'again' }), 'is in the sections two times'],
    ['two sections with one id', (s: ReturnType<typeof good>) => s.dataset.sections.push({ ...s.dataset.sections[0]!, questionIds: [] }), 'has a duplicate id'],
    ['two answers with one id', (s: ReturnType<typeof good>) => { const q = s.aggregates.questions.find((x) => x.options.length)!; q.options.push(q.options[0]!); }, 'has a duplicate id']
  ])('%s', (_, change, why) => {
    const s = good();
    change(s);
    expect(parseSnapshot(s)).toMatchObject({ ok: false, error: expect.stringContaining(why) });
  });
});
