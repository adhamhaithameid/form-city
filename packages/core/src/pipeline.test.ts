import { describe, expect, test } from 'vitest';
import { aggregate, buildDataset, parseTable } from './index';

const CSV = [
  'Timestamp,Email Address,Drink,Picks,Rating,Age,Note',
  '2026/11/02 9:00:00 AM GMT+2,a@x.com,Tea,"Tea, Latte",5,20,first',
  '2026/11/02 9:10:00 AM GMT+2,b@x.com,tea,Latte,4,30,second',
  '2026/11/02 9:20:00 AM GMT+2,c@x.com,Latte,"Tea, Latte",4,40,third',
  '2026/11/02 9:30:00 AM GMT+2,d@x.com,Coffee,Tea,3,50,fourth'
].join('\r\n');

const table = parseTable(CSV);
const ds = buildDataset(table, { name: 'drinks.csv', sectionSize: 2 });
const agg = aggregate(ds, table);
const q = (title: string) => ds.questions.find((x) => x.title === title)!;
const a = (title: string) => agg.questions.find((x) => x.questionId === q(title).id)!;

describe('buildDataset', () => {
  test('skips meta columns, keeps the timestamp column, detects kinds', () => {
    expect(ds.timestampColumn).toBe(0);
    expect(ds.questions.map((x) => [x.title, x.kind])).toEqual([
      ['Drink', 'single'], ['Picks', 'multi'], ['Rating', 'scale'], ['Age', 'number'], ['Note', 'single']
    ]);
    expect(ds.responseCount).toBe(4);
  });

  test('question ids are stable and unique', () => {
    expect(new Set(ds.questions.map((x) => x.id)).size).toBe(5);
    expect(buildDataset(table, { name: 'drinks.csv' }).questions.map((x) => x.id)).toEqual(ds.questions.map((x) => x.id));
  });

  test('sections chunk questions by sectionSize', () => {
    expect(ds.sections.map((s) => s.questionIds.length)).toEqual([2, 2, 1]);
  });

  test('a user override wins and is marked', () => {
    const o = buildDataset(table, { name: 'drinks.csv', overrides: { 3: 'text' } });
    const picks = o.questions.find((x) => x.title === 'Picks')!;
    expect(picks).toMatchObject({ kind: 'text', kindSource: 'user' });
  });

  test('columns with no answers are skipped; an empty table has no questions', () => {
    const t = parseTable('a,b\n1,\n2,');
    expect(buildDataset(t, { name: 'x' }).questions.map((x) => x.title)).toEqual(['a']);
    expect(buildDataset(parseTable('a,b'), { name: 'x' }).questions).toEqual([]);
  });
});

describe('aggregate', () => {
  test('single choice: counts ignore case, shares are count over answered', () => {
    expect(a('Drink').options.map((o) => [o.label, o.count, o.share])).toEqual([
      ['Tea', 2, 0.5], ['Coffee', 1, 0.25], ['Latte', 1, 0.25]
    ]);
    expect(a('Drink').answered).toBe(4);
  });

  test('multi choice: one respondent can pick several, shares can sum above 1', () => {
    const picks = agg.questions.find((x) => x.questionId === q('Picks').id)!;
    expect(picks.options.map((x) => [x.label, x.count, x.share])).toEqual([['Latte', 3, 0.75], ['Tea', 3, 0.75]]);
  });

  test('scale: every step from min to max, zero counts included, with stats', () => {
    expect(a('Rating').options.map((o) => [o.label, o.count])).toEqual([['3', 1], ['4', 2], ['5', 1]]);
    expect(a('Rating').stats).toEqual({ mean: 4, median: 4, min: 3, max: 5 });
  });

  test('number: six equal bins and stats', () => {
    const n = a('Age');
    expect(n.options).toHaveLength(6);
    expect(n.options.reduce((s, o) => s + o.count, 0)).toBe(4);
    expect(n.options[0]).toMatchObject({ label: '20–25', count: 1 });
    expect(n.options[5]).toMatchObject({ count: 1 });
    expect(n.stats).toEqual({ mean: 35, median: 35, min: 20, max: 50 });
  });

  test('long tail: the top N stay, the rest merge into Other counted once per person', () => {
    const t = parseTable('q\n' + ['a', 'a', 'a', 'b', 'b', 'c', 'd'].join('\n'));
    const d = buildDataset(t, { name: 'x', overrides: { 0: 'single' } });
    const o = aggregate(d, t, { topN: 2 }).questions[0]!.options;
    expect(o.map((x) => [x.label, x.count])).toEqual([['a', 3], ['b', 2], ['Other', 2]]);
    expect(o[2]).toMatchObject({ isOther: true, share: round(2 / 7) });
  });

  test('multi long tail counts a person once even if they picked two merged options', () => {
    const t = parseTable('q\n"a, b"\n"a, c"\n"d, e"\nz');
    const d = buildDataset(t, { name: 'x', overrides: { 0: 'multi' } });
    const o = aggregate(d, t, { topN: 1 }).questions[0]!.options;
    expect(o[0]).toMatchObject({ label: 'a', count: 2 });
    expect(o[1]).toMatchObject({ label: 'Other', isOther: true, count: 4 }); // b,c,d,e,z are 5 picks by 4 people
  });

  test('text and date questions carry counts only', () => {
    const t = parseTable('t\n' + Array.from({ length: 60 }, (_, i) => `free answer ${i}`).join('\n'));
    expect(aggregate(buildDataset(t, { name: 'x' }), t).questions[0]).toMatchObject({ answered: 60, options: [] });
  });

  test('number with all equal values gets one bin; a number override on text cells ignores non-numbers', () => {
    const t = parseTable('n\n5\n5\n5');
    const one = aggregate(buildDataset(t, { name: 'x', overrides: { 0: 'number' } }), t).questions[0]!;
    expect(one.options).toEqual([{ id: 'b0', label: '5', count: 3, share: 1 }]);
    const t2 = parseTable('n\nabc\ndef');
    expect(aggregate(buildDataset(t2, { name: 'x', overrides: { 0: 'number' } }), t2).questions[0]!.options).toEqual([]);
  });

  test('aggregates are deterministic', () => {
    expect(JSON.stringify(aggregate(ds, table))).toBe(JSON.stringify(aggregate(ds, table)));
  });
});

const round = (x: number) => Math.round(x * 10000) / 10000;
