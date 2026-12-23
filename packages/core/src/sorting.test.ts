import { expect, test } from 'vitest';
import { aggregate } from './aggregate';
import { buildDataset } from './dataset';
import { BY_HAND, addGroup, groupOf, isByHand, newSort, removeGroup, sortInto, sortItems } from './sorting';
import { THEME_LIMITS, applyThemes, mergeThemes, parseThemes, renameTheme } from './themes';
import type { RawTable } from './types';

const table: RawTable = { header: ['n', 'Opinion'], rows: [['1', 'Great'], ['2', ' great '], ['3', ''], ['4', 'Bad'], ['5', 'It is fine']] };
const items = sortItems(table, 1);
const start = () => newSort(['Approve', 'Neutral', 'Reject'], table.rows.length, '2026-12-23');

test('equal answers are one item, an empty answer is none, and the order is the order of the table', () => {
  expect(items).toEqual([{ text: 'Great', rows: [0, 1] }, { text: 'Bad', rows: [3] }, { text: 'It is fine', rows: [4] }]);
  expect(sortItems(table, 9)).toEqual([]);
});
test('a new sort has empty groups, says that a person made it, and is a valid set', () => {
  expect(start()).toMatchObject({ model: BY_HAND, promptVersion: 0, date: '2026-12-23', rows: [[], [], [], [], []] });
  expect(start().themes.map((t) => [t.id, t.label])).toEqual([['g1', 'Approve'], ['g2', 'Neutral'], ['g3', 'Reject']]);
  expect(parseThemes(JSON.parse(JSON.stringify(start())), 5)).toEqual(start());
  expect([isByHand(start()), isByHand({ model: 'claude' }), isByHand(null), isByHand(undefined)]).toEqual([true, false, false, false]);
});
test('sorting an item sorts every row with that answer, moves it, and can take it back', () => {
  let s = sortInto(start(), items[0]!, 'g1');
  expect(s.rows).toEqual([['g1'], ['g1'], [], [], []]);
  expect(groupOf(s, items[0]!)).toBe('g1');
  expect(groupOf(s, items[1]!)).toBeUndefined();
  s = sortInto(s, items[0]!, 'g3');
  expect(s.rows[1]).toEqual(['g3']);
  expect(sortInto(s, items[0]!, null).rows).toEqual(start().rows);
  expect(sortInto(s, items[0]!, 'nope')).toBe(s);
  expect(groupOf(s, { text: 'x', rows: [] })).toBeUndefined();
});
test('the counts reach the city, and an answer that nobody sorted counts for no group', () => {
  const dataset = buildDataset(table, { name: 'x', kind: 'csv', overrides: { 1: 'text' } });
  const s = sortInto(sortInto(start(), items[0]!, 'g1'), items[1]!, 'g3');
  const q = applyThemes(aggregate(dataset, table), dataset, { 1: s }).questions.find((x) => x.themes)!;
  expect(q.themes!.map((t) => [t.label, t.count, t.share])).toEqual([['Approve', 2, 0.5], ['Reject', 1, 0.25]]);
});
test('a group gets a free id, and a bad name changes nothing', () => {
  const s = start();
  expect(addGroup(s, '  Idea ').themes.at(-1)).toEqual({ id: 'g4', label: 'Idea', description: '' });
  for (const bad of ['', '  ', 'approve', 'REJECT']) expect(addGroup(s, bad)).toBe(s);
  expect(addGroup(removeGroup(s, 'g2'), 'Later').themes.map((t) => t.id)).toEqual(['g1', 'g3', 'g4']);
  let full = s;
  for (let i = 0; i < 40; i++) full = addGroup(full, `More ${i}`);
  expect(full.themes).toHaveLength(THEME_LIMITS.themes);
});
test('a removed group frees its answers, and the last group stays', () => {
  const s = sortInto(sortInto(start(), items[0]!, 'g1'), items[1]!, 'g2');
  expect(removeGroup(s, 'g1').rows).toEqual([[], [], [], ['g2'], []]);
  expect(removeGroup(s, 'zz')).toBe(s);
  const one = newSort(['Only'], 1, 'd');
  expect(removeGroup(one, 'g1')).toBe(one);
});
test('rename and merge work as for the themes of an AI', () => {
  const s = sortInto(sortInto(start(), items[0]!, 'g1'), items[1]!, 'g3');
  expect(renameTheme(s, 'g1', 'Yes').themes[0]!.label).toBe('Yes');
  expect(mergeThemes(s, 'g3', 'g2').rows[3]).toEqual(['g2']);
});
