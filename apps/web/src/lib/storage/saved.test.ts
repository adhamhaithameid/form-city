import { MAX_CELL_CHARS, parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { analyze } from '../wizard/wizard';
import { FILE_VERSION, fromFile, parseSaved, resultsOf, savedOf, toFile, toRecord } from './saved';

const table = parseTable('Name,Drink,Rating\nAda,tea,5\nBo,tea,4\nCy,latte,4');
const project = analyze(table, { name: 'Test', source: 'paste', overrides: { 2: 'single' }, sectionSize: 2, seed: 7 });
const good = () => JSON.parse(toFile(savedOf(project)));

describe('.formcity file', () => {
  test('round trip keeps the table, the fixes, and the seed; the city is rebuilt the same', () => {
    const r = fromFile(toFile(savedOf(project)));
    expect(r.ok && r.saved).toEqual({ name: 'Test', source: 'paste', table, overrides: { 2: 'single' }, sectionSize: 2, seed: 7 });
    const again = r.ok && analyze(r.saved.table, { ...r.saved });
    expect(JSON.stringify(again && again.city)).toBe(JSON.stringify(analyze(table, { name: 'Test', source: 'paste', overrides: { 2: 'single' }, sectionSize: 2, seed: 7 }).city));
  });

  test('the file holds no derived data', () => {
    expect(Object.keys(good()).sort()).toEqual(['format', 'name', 'overrides', 'sectionSize', 'seed', 'source', 'table', 'version']);
  });

  test('a stored project with a long cell still reopens (only a received file is capped)', () => {
    const stored = { ...good(), overrides: {}, table: { header: ['a', 'b'], rows: [['x'.repeat(MAX_CELL_CHARS + 1), 'y']] } };
    expect(parseSaved(stored).ok).toBe(true);
  });

  test('the stored record is the same shape as the file', () => {
    expect(parseSaved(toRecord(savedOf(project))).ok).toBe(true);
  });
});

describe('untrusted input is rejected with a readable error', () => {
  const mutate = (fn: (o: Record<string, unknown>) => void) => {
    const o = good();
    fn(o);
    return parseSaved(o);
  };

  test.each([
    ['not JSON', () => fromFile('{nope')],
    ['JSON but not an object', () => parseSaved(42)],
    ['null', () => parseSaved(null)],
    ['wrong format', () => mutate((o) => (o.format = 'other'))],
    ['newer version', () => mutate((o) => (o.version = FILE_VERSION + 1))],
    ['no header', () => mutate((o) => (o.table = { header: [], rows: [] }))],
    ['header not strings', () => mutate((o) => (o.table = { header: [1, 2], rows: [] }))],
    ['row width differs from header', () => mutate((o) => (o.table = { header: ['a', 'b'], rows: [['1']] }))],
    ['row cell not a string', () => mutate((o) => (o.table = { header: ['a'], rows: [[5]] }))],
    ['cell too long (file)', () => fromFile(JSON.stringify({ ...good(), table: { header: ['a'], rows: [['x'.repeat(MAX_CELL_CHARS + 1)]] } }))],
    ['header cell too long (file)', () => fromFile(JSON.stringify({ ...good(), table: { header: ['x'.repeat(MAX_CELL_CHARS + 1)], rows: [['a']] } }))],
    ['too many rows', () => mutate((o) => (o.table = { header: ['a'], rows: Array.from({ length: 100_001 }, () => ['x']) }))],
    ['empty name', () => mutate((o) => (o.name = ''))],
    ['unknown source', () => mutate((o) => (o.source = 'ftp'))],
    ['section size 0', () => mutate((o) => (o.sectionSize = 0))],
    ['section size 99', () => mutate((o) => (o.sectionSize = 99))],
    ['unsafe seed', () => mutate((o) => (o.seed = 2 ** 60))],
    ['non-integer seed', () => mutate((o) => (o.seed = 1.5))],
    ['unknown kind in overrides', () => mutate((o) => (o.overrides = { 0: 'evil' }))],
    ['override column out of range', () => mutate((o) => (o.overrides = { 9: 'text' }))]
  ])('%s', (_name, run) => {
    const r = run();
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(10);
  });

  test('a script in a title stays plain text and is not executed anywhere in this module', () => {
    const o = good();
    o.name = '<img src=x onerror=alert(1)>';
    const r = parseSaved(o);
    expect(r.ok && r.saved.name).toBe('<img src=x onerror=alert(1)>'); // kept as text; the UI renders text nodes only
  });
});

describe('themes in a saved city', () => {
  const themes = { 1: { model: 'm', promptVersion: 1, date: '2026-12-23', themes: [{ id: 't1', label: 'Hot', description: '' }], rows: [['t1'], ['t1'], []], edits: { names: {} } } };
  const themed = analyze(table, { name: 'Test', source: 'paste', overrides: { 1: 'text' }, themes });
  test('they come back the same, and the city has one tower for each', () => {
    const r = fromFile(toFile(savedOf(themed)));
    expect(r.ok && r.saved.themes).toEqual(themes);
    const drinks = themed.dataset.questions.find((q) => q.columnIndex === 1)!;
    expect(themed.city.buildings.find((b) => b.questionId === drinks.id)!.units.map((u) => u.optionId)).toEqual(['t1']);
  });
  test('a set that does not fit the table is refused', () => {
    const o = JSON.parse(toFile(savedOf(themed)));
    for (const bad of [{ 9: themes[1] }, { 1: { ...themes[1], rows: [] } }, { x: themes[1] }, 5]) expect(parseSaved({ ...o, themes: bad }).ok).toBe(false);
  });
});

describe('results only', () => {
  const big = parseTable(['Email,Drink,Comment', ...Array.from({ length: 12 }, (_, i) => `p${i}@example.com,${i < 7 ? 'tea' : i < 11 ? 'latte' : 'mocha'},secret words ${i}`)].join('\n'));
  const p = analyze(big, { name: 'Club', source: 'csv', overrides: { 2: 'text' }, scaleMode: 'count' });
  const made = resultsOf(p);
  if (!made.ok) throw new Error(made.error);
  const text = toFile(made.saved);

  test('the file holds no row, no address, no written answer, and no small group', () => {
    expect(text).not.toMatch(/example\.com|secret|mocha/);
    expect(made.report.removedColumns.map((c) => c.title)).toEqual(['Email']);
    expect(made.report.hiddenOptions).toBeGreaterThan(0);
  });
  test('it opens as the same towers, with the same scale, and it can be shared again', () => {
    const r = fromFile(text);
    if (!r.ok) throw new Error(r.error);
    const again = analyze(r.saved.table, { ...r.saved });
    const tea = (x: typeof p) => x.city.buildings.flatMap((b) => b.units).find((u) => u.optionId === p.aggregates.questions.find((q) => q.options.length)!.options[0]!.id)!.floors;
    expect(tea(again)).toBe(tea(p));
    expect(again.city.legend.mode).toBe('count');
    expect(toFile(savedOf(again))).toBe(text);
    const more = resultsOf(again);
    expect(more.ok && toFile(more.saved)).toBe(text);
  });
  test('a file that was changed by hand to show a small group is refused', () => {
    const o = JSON.parse(text);
    const q = o.results.aggregates.questions.find((x: { options: unknown[] }) => x.options.length);
    q.options[0].count = 1;
    expect(parseSaved(o).ok).toBe(false);
    expect(parseSaved({ ...o, results: { nope: 1 } }).ok).toBe(false);
  });
  test('a file with every response stays version 1, so an older app opens it', () => {
    expect(JSON.parse(toFile(savedOf(p))).version).toBe(1);
    expect(JSON.parse(text).version).toBe(2);
  });
});
