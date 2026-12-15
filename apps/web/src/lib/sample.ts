import { aggregate, buildDataset, parseTable } from '@form-city/core';
import { generateCity } from '@form-city/city';
import csv from '../../../../fixtures/cafe-survey.csv?raw';

/** The demo city on the landing page: the synthetic cafe survey from fixtures/. */
export function sampleCity() {
  const table = parseTable(csv);
  const dataset = buildDataset(table, { name: 'Cafe survey' });
  return generateCity(aggregate(dataset, table), dataset, { seed: 1 });
}
