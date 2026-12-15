import { readFileSync } from 'node:fs';
import { aggregate, buildDataset, parseTable } from '@form-city/core';
import { generateCity } from '@form-city/city';
import { expect, test } from 'vitest';

const cityOf = (name: string, seed = 7) => {
  const table = parseTable(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));
  const dataset = buildDataset(table, { name });
  return generateCity(aggregate(dataset, table), dataset, { seed });
};

test('cafe city matches the snapshot', () => {
  expect(cityOf('cafe-survey.csv')).toMatchSnapshot();
});

test('the same fixture gives the same city twice, for every fixture', () => {
  for (const name of ['cafe-survey.csv', 'arabic-club-survey.csv', 'large-10000-rows.csv']) {
    expect(JSON.stringify(cityOf(name))).toBe(JSON.stringify(cityOf(name)));
  }
});

test('the 10k city has one building per question and floors never exceed 25', () => {
  const c = cityOf('large-10000-rows.csv');
  expect(c.buildings).toHaveLength(7);
  expect(Math.max(...c.buildings.flatMap((b) => b.units.map((u) => u.floors)))).toBeLessThanOrEqual(25);
});
