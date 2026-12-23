import { describe, expect, test } from 'vitest';
import { aggregate, buildDataset, buildTimeline, createReplay, parseTable } from './index';
import { datePeriods, parseTimestamp, dateReader } from './dates';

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

describe('dateReader', () => {
  const read = (cells: string[]) => cells.map(dateReader(cells)).map((t) => t && new Date(t).toISOString().slice(0, 16));

  test('a number over 12 shows which part is the day', () => {
    expect(read(['28/02/2026 14:30:00', '03/04/2026 09:00:00'])).toEqual(['2026-02-28T14:30', '2026-04-03T09:00']);
    expect(read(['2/28/2026 14:30:00', '3/4/2026 9:00:00'])).toEqual(['2026-02-28T14:30', '2026-03-04T09:00']);
  });
  test('points and dashes are the European order', () => {
    expect(read(['03.04.2026', '1-2-2026, 08:15'])).toEqual(['2026-04-03T00:00', '2026-02-01T08:15']);
  });
  test('responses come in time order, so the order that runs forward is the right one', () => {
    expect(read(['01/03/2026', '02/03/2026', '01/04/2026'])).toEqual(['2026-03-01T00:00', '2026-03-02T00:00', '2026-04-01T00:00']);
    expect(read(['03/01/2026', '03/02/2026', '04/01/2026'])).toEqual(['2026-03-01T00:00', '2026-03-02T00:00', '2026-04-01T00:00']);
  });
  test('nothing shows the order: the dates stay unread', () => {
    expect(read(['03/04/2026'])).toEqual([null]);
    expect(read(['03/04/2026', '05/06/2026', '02/02/2026'])).toEqual([null, null, null]);
  });
  test('morning and afternoon in other languages, and other digits', () => {
    expect(read(['2026/3/1 上午 9:05:00', '2026/3/1 下午 9:05:00', '2026. 3. 1'])).toEqual(['2026-03-01T09:05', '2026-03-01T21:05', '2026-03-01T00:00']);
    expect(read(['28/02/2026 9:05:00 p. m.', '٢٨/٠٢/٢٠٢٦ ٩:٠٥:٠٠ ص', '2026. 3. 1 오후 1:00', '2026年3月1日'])).toEqual(['2026-02-28T21:05', '2026-02-28T09:05', '2026-03-01T13:00', '2026-03-01T00:00']);
  });
  test('the forms of parseTimestamp still work', () => {
    expect(read(['2026/11/02 9:06:04 AM GMT+2', '2026-03-01T10:00:00Z', 'soon', ''])).toEqual(['2026-11-02T07:06', '2026-03-01T10:00', null, null]);
  });
});
