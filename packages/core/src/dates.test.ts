import { describe, expect, test } from 'vitest';
import { aggregate, buildDataset, buildTimeline, createReplay, parseTable } from './index';
import { datePeriods, parseTimestamp } from './dates';

const at = (s: string) => parseTimestamp(s) as number;
const of = (...days: string[]) => datePeriods(days.map(at));

describe('datePeriods', () => {
  test('picks days, weeks, months, or years, and keeps at most 12', () => {
    expect(of('2026-03-01', '2026-03-04').labels).toEqual(['1 Mar', '2 Mar', '3 Mar', '4 Mar']);
    expect(of('2026-03-01', '2026-04-10').labels[0]).toBe('Week of 23 Feb'); // a Monday
    expect(of('2026-01-05', '2026-11-05').labels).toHaveLength(11);
    expect(of('2015-01-05', '2024-11-05').labels).toEqual(['2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024']);
    expect(of('1960-01-05', '2010-11-05').labels[0]).toBe('1960–1964');
    for (const span of [1, 13, 40, 90, 400, 4000, 20000, 200000]) expect(datePeriods([0, span * 86400000]).labels.length).toBeLessThanOrEqual(12);
  });
  test('every time falls in the period that its label names', () => {
    const p = of('2026-01-31 23:59', '2026-02-01 00:00', '2026-07-15');
    expect([at('2026-01-31 23:59'), at('2026-02-01 00:00'), at('2026-07-15')].map((t) => p.labels[p.indexOf(t)])).toEqual(['Jan 2026', 'Feb 2026', 'Jul 2026']);
  });
  test('no dates, and one date', () => {
    expect(datePeriods([]).labels).toEqual([]);
    expect(of('2026-05-05').labels).toEqual(['5 May']);
  });
});

test('a date question counts answers per period, with gaps, and a replay ends at the same numbers', () => {
  const csv = ['Timestamp,Visit,Note', ...['2026-03-01', '2026-03-01', '2026-03-03', ''].map((d, i) => `2026-04-0${i + 1} 10:00,${d},coffee good`)].join('\n');
  const table = parseTable(csv);
  const dataset = buildDataset(table, { name: 'x', overrides: { 1: 'date', 2: 'text' } });
  const full = aggregate(dataset, table);
  expect(full.questions[0]).toMatchObject({ answered: 3, options: [{ label: '1 Mar', count: 2, share: 0.6667 }, { label: '2 Mar', count: 0 }, { label: '3 Mar', count: 1 }] });
  const replay = createReplay(dataset, table, buildTimeline(dataset, table)!, full);
  expect(replay.at(1).questions[0]!.options.map((o) => o.count)).toEqual([1, 0, 0]);
  expect(replay.at(1).questions[1]!.themes!.map((t) => t.count)).toEqual([1, 1]);
  expect(replay.at(4)).toEqual(full);
});
