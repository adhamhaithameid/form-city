import { describe, expect, test } from 'vitest';
import { aggregate } from './aggregate';
import { buildDataset } from './dataset';
import { parseTable } from './parse';
import { buildTimeline, createReplay, onFullScale, parseTimestamp } from './timeline';

describe('parseTimestamp', () => {
  test('reads Google Forms text with a GMT offset', () => {
    expect(parseTimestamp('2026/03/01 10:00:00 AM GMT+2')).toBe(Date.UTC(2026, 2, 1, 8, 0, 0));
    expect(parseTimestamp('2026/03/01 12:30:05 AM GMT-5')).toBe(Date.UTC(2026, 2, 1, 5, 30, 5));
    expect(parseTimestamp('2026/03/01 12:00:00 PM GMT+05:30')).toBe(Date.UTC(2026, 2, 1, 6, 30, 0));
    expect(parseTimestamp('2026/11/02 9:06:04 PM')).toBe(Date.UTC(2026, 10, 2, 21, 6, 4));
  });

  test('12 AM is midnight and 12 PM is noon', () => {
    expect(parseTimestamp('2026/03/01 12:00:00 AM')).toBe(Date.UTC(2026, 2, 1, 0, 0, 0));
    expect(parseTimestamp('2026/03/01 12:59:59 AM')).toBe(Date.UTC(2026, 2, 1, 0, 59, 59));
    expect(parseTimestamp('2026/03/01 12:00:00 PM')).toBe(Date.UTC(2026, 2, 1, 12, 0, 0));
    expect(parseTimestamp('2026/03/01 12:59:00 PM')).toBe(Date.UTC(2026, 2, 1, 12, 59, 0));
    expect(parseTimestamp('2026/03/01 1:00:00 PM')).toBe(Date.UTC(2026, 2, 1, 13, 0, 0));
  });

  test('reads ISO 8601, with and without a zone', () => {
    expect(parseTimestamp('2026-03-01T10:00:00Z')).toBe(Date.UTC(2026, 2, 1, 10));
    expect(parseTimestamp('2026-03-01T10:00:00.250+02:00')).toBe(Date.UTC(2026, 2, 1, 8));
    expect(parseTimestamp('2026-03-01T10:00:00-0500')).toBe(Date.UTC(2026, 2, 1, 15));
    expect(parseTimestamp('2026-03-01 10:00')).toBe(Date.UTC(2026, 2, 1, 10));
    expect(parseTimestamp('2026-03-01')).toBe(Date.UTC(2026, 2, 1));
    expect(parseTimestamp('2026-03-01T10:00:00+14:00')).toBe(Date.UTC(2026, 2, 0, 20));
  });

  test('reads Excel serial numbers', () => {
    expect(parseTimestamp('46082')).toBe(Date.UTC(2026, 2, 1));
    expect(parseTimestamp('46082.5')).toBe(Date.UTC(2026, 2, 1, 12));
  });

  test.each([
    '', '   ', 'soon', '5', '2026/13/01 10:00:00 AM', '2026/02/31', '2026/03/01 13:00:00 PM', '2026/03/01 0:30:00 AM', '2026/03/01 25:00', '99999999',
    '2026-03-01-05', // a bare date has no zone: this is not "UTC-5"
    '2026-03-01 +02:00',
    '2026-03-01T10:00:00+15:00', '2026-03-01T10:00:00+14:30', '2026-03-01T10:00:00+02:75'
  ])('rejects %j', (cell) => expect(parseTimestamp(cell)).toBeNull());
});

const csv = (rows: string[]) => ['Timestamp,Drink,Rating,Age', ...rows].join('\n');
const setup = (rows: string[]) => {
  const table = parseTable(csv(rows));
  const dataset = buildDataset(table, { name: 'x', overrides: { 2: 'scale', 3: 'number' } });
  const full = aggregate(dataset, table);
  return { table, dataset, full, timeline: buildTimeline(dataset, table)! };
};

describe('buildTimeline', () => {
  test('is null without a timestamp column', () => {
    const table = parseTable('Drink,Rating\ntea,1\nlatte,2');
    expect(buildTimeline(buildDataset(table, { name: 'x' }), table)).toBeNull();
  });

  test('sorts by time, keeps file order on ties, and counts unreadable rows', () => {
    const { timeline } = setup([
      '2026/03/01 10:00:00 AM GMT+2,tea,1,20',
      '2026/03/01 9:00:00 AM GMT+2,latte,2,21',
      'later,tea,3,22',
      '2026/03/01 9:00:00 AM GMT+2,tea,4,23',
      ',tea,5,24'
    ]);
    expect(timeline.order).toEqual([1, 3, 0]);
    expect(timeline.unparsed).toBe(2);
  });

  test('orders mixed GMT offsets by the real instant', () => {
    const { timeline } = setup([
      '2026/03/01 9:30:00 AM GMT+2,a,1,20', // 07:30Z
      '2026/03/01 10:00:00 AM GMT+3,b,1,20', // 07:00Z: first, though it reads later
      '2026/03/01 7:15:00 AM GMT+0,c,1,20' // 07:15Z
    ]);
    expect(timeline.order).toEqual([1, 2, 0]);
  });

  test('is deterministic', () => {
    const rows = ['2026-03-02,tea,1,20', '2026-03-01,tea,2,20', '2026-03-03,tea,3,20'];
    expect(setup(rows).timeline).toEqual(setup(rows).timeline);
  });
});

describe('createReplay', () => {
  // Time order: tea 1 20, latte 2 30, tea 4 40, mocha 5 50, tea 5 60.
  const rows = ['2026-03-05,tea,5,60', '2026-03-04,mocha,5,50', '2026-03-03,tea,4,40', '2026-03-02,latte,2,30', '2026-03-01,tea,1,20'];
  const counts = (a: ReturnType<typeof aggregate>, q: number) => a.questions[q]!.options.map((o) => [o.label, o.count]);

  test('counts only the first responses in time order', () => {
    const { table, dataset, full, timeline } = setup(rows);
    const a = createReplay(dataset, table, timeline, full).at(2);
    expect(a.responseCount).toBe(2);
    expect(a.questions[0]!.answered).toBe(2);
    expect(counts(a, 0)).toEqual([['tea', 1], ['latte', 1], ['mocha', 0]]);
    expect(counts(a, 1)).toEqual([['1', 1], ['2', 1], ['3', 0], ['4', 0], ['5', 0]]);
    expect(a.questions[2]!.stats).toEqual({ mean: 25, median: 25, min: 20, max: 30 });
  });

  test('keeps option ids, labels, and order of the whole table at every step', () => {
    const { table, dataset, full, timeline } = setup(rows);
    const replay = createReplay(dataset, table, timeline, full);
    for (let step = 0; step <= 5; step++) {
      replay.at(step).questions.forEach((q, i) => {
        expect(q.options.map((o) => [o.id, o.label])).toEqual(full.questions[i]!.options.map((o) => [o.id, o.label]));
      });
    }
    const zero = replay.at(0);
    expect(zero.questions.every((q) => q.answered === 0 && q.options.every((o) => o.count === 0 && o.share === 0))).toBe(true);
    expect(zero.questions[2]!.stats).toBeUndefined();
  });

  test('the last step equals the whole aggregate when every row has a time', () => {
    const { table, dataset, full, timeline } = setup(rows);
    expect(createReplay(dataset, table, timeline, full).at(5)).toEqual(full);
  });

  test('a jump back or forward gives the same answer as a fresh start', () => {
    const { table, dataset, full, timeline } = setup(rows);
    const replay = createReplay(dataset, table, timeline, full);
    const fresh = (n: number) => createReplay(dataset, table, timeline, full).at(n);
    for (const step of [3, 5, 1, 4, 0, 2, 2]) expect(replay.at(step)).toEqual(fresh(step));
  });

  test('a step past the end or below zero is clamped', () => {
    const { table, dataset, full, timeline } = setup(rows);
    const replay = createReplay(dataset, table, timeline, full);
    expect(replay.at(99).responseCount).toBe(5);
    expect(replay.at(-3).responseCount).toBe(0);
  });

  test('puts people outside the top answers into Other once, and keeps Other at every step', () => {
    const table = parseTable(['Timestamp,Pick', ...['a, c', 'a', 'a', 'b', 'b', 'c, d', 'd'].map((v, i) => `2026-03-0${i + 1},"${v}"`)].join('\n'));
    const dataset = buildDataset(table, { name: 'x', overrides: { 1: 'multi' } });
    const full = aggregate(dataset, table, { topN: 2 });
    const replay = createReplay(dataset, table, buildTimeline(dataset, table)!, full);
    const at = (n: number) => replay.at(n).questions[0]!.options.map((o) => [o.label, o.count]);
    expect(at(1)).toEqual([['a', 1], ['b', 0], ['Other', 1]]);
    expect(at(6)).toEqual([['a', 3], ['b', 2], ['Other', 2]]); // "c, d" is one person in Other
    expect(replay.at(7)).toEqual(full);
  });

  test('counts the words of a text question at each step, and ends at the full counts', () => {
    const table = parseTable(['Timestamp,Drink,Wish', ...Array.from({ length: 12 }, (_, i) => `2026-03-${10 + i},tea,"more seating please ${i}"`)].join('\n'));
    const dataset = buildDataset(table, { name: 'x', overrides: { 2: 'text' } });
    const full = aggregate(dataset, table);
    expect(full.questions[1]!.themes?.length).toBeGreaterThan(0);
    const replay = createReplay(dataset, table, buildTimeline(dataset, table)!, full);
    const words = replay.at(3).questions[1]!.themes!;
    expect(words.map((w) => w.label)).toEqual(full.questions[1]!.themes!.map((w) => w.label));
    expect(words.every((w) => w.count === 3 && w.share === 1)).toBe(true);
    expect(replay.at(12).questions[1]!.themes).toEqual(full.questions[1]!.themes);
  });
});

describe('onFullScale', () => {
  test('shares use the whole count, so they only grow with the step', () => {
    const rows = Array.from({ length: 20 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')},${i < 10 ? 'tea' : 'latte'},3,20`);
    const { table, dataset, full, timeline } = setup(rows);
    const replay = createReplay(dataset, table, timeline, full);
    let prev = [0, 0, 0];
    for (let step = 0; step <= 20; step++) {
      const shares = onFullScale(replay.at(step), full).questions[0]!.options.map((o) => o.share);
      shares.forEach((s, i) => expect(s).toBeGreaterThanOrEqual(prev[i] as number));
      prev = shares;
    }
    const tea = (a: typeof full) => a.questions[0]!.options.find((o) => o.label === 'tea')!.share;
    expect(tea(onFullScale(replay.at(10), full))).toBe(0.5);
    expect(tea(replay.at(10))).toBe(1); // the aggregates themselves stay honest
  });
});

describe('aggregate without a frame (golden)', () => {
  test('output is unchanged by the bin refactor', () => {
    const t = parseTable('Drink,Pick,Rating,Age\ntea,"a, b",1,20\nlatte,a,5,35\ntea,b,3,60\n,,,');
    const d = buildDataset(t, { name: 'g', overrides: { 1: 'multi', 2: 'scale', 3: 'number' } });
    const q = aggregate(d, t).questions;
    expect(q[0]).toMatchObject({ answered: 3, options: [{ label: 'tea', count: 2, share: 0.6667 }, { label: 'latte', count: 1, share: 0.3333 }] });
    expect(q[1]!.options.map((o) => [o.label, o.count, o.share])).toEqual([['a', 2, 0.6667], ['b', 2, 0.6667]]);
    expect(q[2]!.options.map((o) => [o.id, o.label, o.count])).toEqual([['b0', '1', 1], ['b1', '2', 0], ['b2', '3', 1], ['b3', '4', 0], ['b4', '5', 1]]);
    expect(q[2]!.stats).toEqual({ mean: 3, median: 3, min: 1, max: 5 });
    expect(q[3]!.options.map((o) => [o.label, o.count])).toEqual([['20–26.67', 1], ['26.67–33.33', 0], ['33.33–40', 1], ['40–46.67', 0], ['46.67–53.33', 0], ['53.33–60', 1]]);
    expect(q[3]!.stats).toEqual({ mean: 38.3333, median: 35, min: 20, max: 60 });
  });
});
