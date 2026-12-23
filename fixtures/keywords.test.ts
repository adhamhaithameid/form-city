import { readFileSync } from 'node:fs';
import { aggregate, buildDataset, buildSnapshot, keywordThemes, parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';

// These tests read files, so they live beside the files. A test in packages/core needs nothing outside its package.
const load = (f: string) => parseTable(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'));
const textThemes = (file: string, name: string) => {
  const table = load(file);
  const ds = buildDataset(table, { name });
  const agg = aggregate(ds, table);
  const q = ds.questions.at(-1)!;
  return { q, agg: agg.questions.find((x) => x.questionId === q.id)!, ds, table, all: agg };
};

describe('fixtures', () => {
  test('cafe: the last question is text with keyword themes and no options', () => {
    const { q, agg, table } = textThemes('cafe-survey.csv', 'cafe.csv');
    expect(q.kind).toBe('text');
    expect(agg.options).toEqual([]);
    expect(agg.themes!.length).toBe(8);
    const cells = table.rows.map((r) => r[q.columnIndex] ?? '').filter(Boolean);
    expect(keywordThemes(cells, { top: 100 }).map((t) => t.label)).toEqual(expect.arrayContaining(['seating', 'prices']));
    expect(agg.themes!.length).toBeLessThanOrEqual(8);
    for (const t of agg.themes!) expect(t.count).toBeLessThanOrEqual(agg.answered);
  });

  test('arabic club: Arabic keywords are found', () => {
    const { agg } = textThemes('arabic-club-survey.csv', 'club.csv');
    expect(agg.themes!.length).toBeGreaterThan(0);
    expect(agg.themes!.every((t) => /^\p{L}+$/u.test(t.label) && t.label.length >= 3)).toBe(true);
  });
});

describe('snapshot privacy', () => {
  test('themes are dropped from the snapshot', () => {
    const { ds, all } = textThemes('cafe-survey.csv', 'cafe.csv');
    expect(all.questions.some((x) => x.themes?.length)).toBe(true);
    const { snapshot } = buildSnapshot({ dataset: ds, aggregates: all, city: { seed: 1 }, theme: 'day' });
    expect(snapshot.aggregates.questions.some((x) => 'themes' in x)).toBe(false);
    expect(JSON.stringify(snapshot)).not.toContain('seating');
  });
});
