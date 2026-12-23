import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { aggregate, buildDataset, parseTable } from '@form-city/core';

const load = (name: string) => {
  const table = parseTable(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));
  const dataset = buildDataset(table, { name });
  return { table, dataset, aggregates: aggregate(dataset, table) };
};

const kinds = (name: string) => load(name).dataset.questions.map((q) => q.kind);
const CAFE = ['single', 'multi', 'scale', 'scale', 'number', 'single', 'text'];

describe('real-shaped fixtures go through the whole pipeline', () => {
  test('cafe CSV: kinds, timestamp column, and no meta question', () => {
    const { dataset } = load('cafe-survey.csv');
    expect(dataset.questions.map((q) => q.kind)).toEqual(CAFE);
    expect(dataset.timestampColumn).toBe(0);
    expect(dataset.responseCount).toBe(120);
    expect(dataset.questions.map((q) => q.title)).not.toContain('Timestamp');
  });

  test('Arabic CSV with BOM: Arabic headers, kinds, timestamp', () => {
    const { dataset } = load('arabic-club-survey.csv');
    expect(dataset.questions.map((q) => q.kind)).toEqual(['single', 'multi', 'scale', 'number', 'text']);
    expect(dataset.timestampColumn).toBe(0);
    expect(dataset.questions[0]?.title).toBe('ما هي كليتك؟');
  });

  test('10,000-row CSV has the same kinds as the small one', () => {
    expect(kinds('large-10000-rows.csv')).toEqual(CAFE);
    expect(load('large-10000-rows.csv').dataset.responseCount).toBe(10000);
  });

  test('cafe aggregates match the snapshot', () => {
    expect(load('cafe-survey.csv').aggregates).toMatchSnapshot();
  });

  test('Arabic aggregates match the snapshot', () => {
    expect(load('arabic-club-survey.csv').aggregates).toMatchSnapshot();
  });

  test('large aggregates match the snapshot', () => {
    expect(load('large-10000-rows.csv').aggregates).toMatchSnapshot();
  });

  test('every answered question: shares are valid and single-choice shares add up to 1', () => {
    for (const name of ['cafe-survey.csv', 'arabic-club-survey.csv', 'large-10000-rows.csv']) {
      const { dataset, aggregates } = load(name);
      dataset.questions.forEach((q, i) => {
        const a = aggregates.questions[i]!;
        expect(a.questionId).toBe(q.id);
        expect(a.answered).toBeLessThanOrEqual(dataset.responseCount);
        for (const o of a.options) expect(o.share).toBeGreaterThanOrEqual(0);
        if (q.kind === 'single' || q.kind === 'scale') {
          expect(a.options.reduce((s, o) => s + o.count, 0)).toBe(a.answered);
        }
      });
    }
  });
});

test('the samples of the app have a good mix of questions', () => {
  const kinds = (name: string) => load(name).dataset.questions.map((q) => q.kind);
  expect(kinds('course-survey.csv')).toEqual(['single', 'scale', 'scale', 'multi', 'number', 'single', 'text']);
  expect(kinds('event-survey.csv')).toEqual(['single', 'multi', 'scale', 'scale', 'number', 'single', 'text']);
});
