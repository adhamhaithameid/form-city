import { expect, test } from 'vitest';
import { aggregate, allAnswers, buildDataset, clearChanges, compareSurveys, parseTable } from './index';

const survey = (header: string, rows: string[], name = 'x') => {
  const table = parseTable([header, ...rows].join('\n'));
  const dataset = buildDataset(table, { name });
  return { table, dataset, all: allAnswers(dataset, table), aggregates: aggregate(dataset, table) };
};
const times = (n: number, row: string) => Array.from({ length: n }, () => row);

test('answers match by text and shares change with the number of people', () => {
  const now = survey('Drink', [...times(60, 'Tea'), ...times(40, 'coffee')]);
  const before = survey('drink ', [...times(60, 'Tea'), ...times(140, 'Coffee')]);
  const { questions, onlyNow, onlyBefore } = compareSurveys(now.all, before.all);
  expect([onlyNow, onlyBefore]).toEqual([[], []]);
  expect(questions[0]!.answers.map(({ label, now, before, change, gone }) => ({ label, now, before, change, gone }))).toEqual([
    { label: 'Tea', now: 0.6, before: 0.3, change: 'higher', gone: false },
    { label: 'coffee', now: 0.4, before: 0.7, change: 'lower', gone: false }
  ]);
  expect(questions[0]!.questionId).toBe(now.dataset.questions[0]!.id);
});

test('a small difference, or a few people, is no clear change', () => {
  const change = (a: [number, number], b: [number, number]) =>
    compareSurveys(survey('Q', [...times(a[0], 'yes'), ...times(a[1], 'no')]).all, survey('Q', [...times(b[0], 'yes'), ...times(b[1], 'no')]).all).questions[0]!.answers.find((x) => x.label === 'yes')!.change;
  expect(change([52, 48], [48, 52])).toBe('same');
  expect(change([4, 2], [2, 4])).toBe('same');
  expect(change([3, 0], [0, 3])).toBe('same'); // 100 points, and still only 3 people
  // The edge: z is 1.838 for 63 against 50 of 100, and 2.0 for 64 (computed by hand).
  expect(change([63, 37], [50, 50])).toBe('same');
  expect(change([64, 36], [50, 50])).toBe('higher');
  expect(change([50, 50], [64, 36])).toBe('lower');
});

test('an answer that is new has 0 before, and one that is gone stays in the list', () => {
  const { questions } = compareSurveys(survey('Q', [...times(50, 'a'), ...times(50, 'b')]).all, survey('Q', [...times(50, 'a'), ...times(50, 'c')]).all);
  expect(questions[0]!.answers.map((x) => [x.label, x.now, x.before, x.change, x.gone])).toEqual([['a', 0.5, 0.5, 'same', false], ['b', 0.5, 0, 'higher', false], ['c', 0, 0.5, 'lower', true]]);
});

test('an answer that can be in "Other" or is hidden is left out: nobody knows its share', () => {
  const many = Array.from({ length: 12 }, (_, i) => times(20 - i, `answer ${String(i).padStart(2, '0')}`)).flat();
  const [now, before] = [survey('Q', many), survey('Q', many)];
  expect(before.aggregates.questions[0]!.options.at(-1)!.isOther).toBe(true);
  expect(compareSurveys(now.all, before).questions[0]!.answers).toHaveLength(8);
  expect(compareSurveys(now.all, before.all).questions[0]!.answers).toHaveLength(12);
  const hidden = structuredClone(before.aggregates);
  Object.assign(hidden.questions[0]!.options[0]!, { hidden: true, count: 0, share: 0 });
  expect(compareSurveys(now.all, { dataset: before.dataset, aggregates: hidden }).questions[0]!.answers.some((a) => a.label === 'answer 00')).toBe(false);
});

test('ratings compare each step and the mean; numbers compare only the mean', () => {
  const now = survey('Rate,Age', [...times(30, '5,30'), ...times(30, '4,40')]);
  const before = survey('Rate,Age', [...times(30, '3,20'), ...times(30, '4,40')]);
  const [rate, age] = compareSurveys(now.all, before.all).questions;
  expect(rate!.mean).toEqual({ now: 4.5, before: 3.5 });
  expect(rate!.answers.map((a) => [a.label, a.now, a.before, a.gone])).toEqual([['4', 0.5, 0.5, false], ['5', 0.5, 0, false], ['3', 0, 0.5, true]]);
  expect(age).toMatchObject({ answers: [], mean: { now: 35, before: 30 } });
});

test('questions of one survey only, another kind, and the rows of two grids', () => {
  const now = survey('Name it,Food [Taste],Food [Price],Room [Price],New', times(10, 'x,good,good,bad,1'));
  const before = survey('Name it,Room [Price],Room [Size],Food [Price],Old', times(10, '7,bad,big,good,1'));
  const { questions, onlyNow, onlyBefore } = compareSurveys(now.all, before.all);
  expect(onlyNow).toEqual(['Name it', 'Taste', 'Price', 'Room [Price]', 'New']); // one row alone is no grid, so "Room [Price]" keeps its title
  expect(onlyBefore).toEqual(['Name it', 'Price', 'Size', 'Food [Price]', 'Old']);
  expect(questions).toEqual([]);
});

test('the rows of two grids with the same words stay apart', () => {
  const header = 'Food [Price],Food [Taste],Room [Price],Room [Size]';
  const { questions } = compareSurveys(survey(header, times(10, 'low,good,high,big')).all, survey(header, times(10, 'low,good,high,big')).all);
  expect(questions.map((q) => q.answers.map((a) => a.label))).toEqual([['low'], ['good'], ['high'], ['big']]);
});

test('the clear changes come in order of size', () => {
  const now = survey('A,B', [...times(80, 'x,p'), ...times(20, 'y,q')]);
  const before = survey('A,B', [...times(50, 'x,p'), ...times(30, 'y,p'), ...times(20, 'y,q')]);
  expect(clearChanges(compareSurveys(now.all, before.all)).map((c) => [c.label, c.change])).toEqual([['x', 'higher'], ['y', 'lower']]);
});
