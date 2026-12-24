import { expect, test } from 'vitest';
import { generateCity } from '@form-city/city';
import { aggregate, buildDataset, parseTable } from '@form-city/core';
import { safeAnswers, safeCity } from './safe';

const survey = (header: string, rows: string[], overrides = {}) => {
  const table = parseTable([header, ...rows].join('\n'));
  const dataset = buildDataset(table, { name: 'x', overrides });
  const aggregates = aggregate(dataset, table);
  return { dataset, aggregates, id: dataset.questions[0]!.id };
};
const times = (n: number, row: string) => Array.from({ length: n }, () => row);

test('the lowest and the highest number are answers of single people: no edge shows them', () => {
  const { dataset, aggregates, id } = survey('Salary', ['30000', '31000', '32000', '150000', '151000', '152000', '318000', '319000', '320000']);
  const { rows } = safeAnswers(dataset, aggregates).get(id)!;
  expect(rows.length).toBeGreaterThan(1);
  expect(aggregates.questions[0]!.options.map((o) => o.label).join()).toContain('30000'); // the owner sees it
  expect(rows.map((o) => o.label).join()).not.toMatch(/30000|320000/);
});

test('a small answer has no row and no tower, and a second one hides it from a subtraction', () => {
  const { dataset, aggregates, id } = survey('Rate', [...times(9, '5'), ...times(4, '4'), '2']);
  const safe = safeAnswers(dataset, aggregates);
  expect(safe.get(id)!.rows.map((o) => o.label)).toEqual(['5']);
  const city = generateCity(aggregates, dataset, { seed: 1 });
  const floors = (c: typeof city) => c.buildings[0]!.units.map((u) => u.floors > 0);
  expect(floors(city)).toEqual([true, false, true, true]); // 2, 3, 4, 5
  expect(floors(safeCity(city, safe))).toEqual([false, false, false, true]);
});

test('groups of written answers follow the rule too', () => {
  const { dataset, aggregates, id } = survey('Why', times(10, 'x'), { 0: 'text' });
  const theme = (name: string, count: number) => ({ id: name, label: name, count, share: count / 10, source: 'ai' as const });
  aggregates.questions[0]!.themes = [theme('Approve', 6), theme('Maybe', 3), theme('Reject', 1)];
  expect(safeAnswers(dataset, aggregates).get(id)!.rows.map((o) => o.label)).toEqual(['Approve']);
  aggregates.questions[0]!.themes = [theme('Approve', 7), theme('Maybe', 3)];
  expect(safeAnswers(dataset, aggregates).get(id)!.hidden.size).toBe(0);
});
