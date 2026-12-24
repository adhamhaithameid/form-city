/** The shapes that a form export has. The data is made up: a real export is still to come (fixtures/README.md). */
import { expect, test } from 'vitest';
import { aggregate, buildDataset, parseTable } from './index';

const rows = (n: number, row: (i: number) => string) => Array.from({ length: n }, (_, i) => row(i)).join('\n');
const build = (csv: string, sectionSize?: number) => {
  const table = parseTable(csv);
  const dataset = buildDataset(table, { name: 'x', ...(sectionSize ? { sectionSize } : {}) });
  return { dataset, results: aggregate(dataset, table) };
};
const grid = `Timestamp,How old are you?,How good was it? [Food],How good was it? [Music],How good was it? [Place],Will you come again?
${rows(20, (i) => `2026/11/02 9:${10 + i}:04 AM GMT+5:30,${20 + i},${['Good', 'Bad'][i % 2]},${['Good', 'OK'][i % 2]},Good,${['Yes', 'No'][i % 2]}`)}`;

test('a grid is one section with its own title, and each row is a question', () => {
  const { dataset, results } = build(grid);
  expect(dataset.sections.map((s) => [s.title, s.questionIds.length])).toEqual([['Section 1', 1], ['How good was it?', 3], ['Section 3', 1]]);
  expect(dataset.questions.map((q) => q.title)).toEqual(['How old are you?', 'Food', 'Music', 'Place', 'Will you come again?']);
  expect(results.questions[1]!.options.map((o) => [o.label, o.count])).toEqual([['Bad', 10], ['Good', 10]]);
  expect(new Set(dataset.sections.map((s) => s.id)).size).toBe(3);
});

test('a big grid stays together, and other questions keep the size that you chose', () => {
  const names = Array.from({ length: 9 }, (_, i) => `Rate [r${i}]`);
  const { dataset } = build(`a,b,c,${names.join(',')}\n${rows(6, (i) => Array.from({ length: 12 }, () => i % 5).join(','))}`, 2);
  expect(dataset.sections.map((s) => s.questionIds.length)).toEqual([2, 1, 9]);
});

test('one title with brackets is not a grid', () => {
  const { dataset } = build(`How long [minutes],Your age [years]\n${rows(5, (i) => `${i},${i + 20}`)}`);
  expect(dataset.questions.map((q) => q.title)).toEqual(['How long [minutes]', 'Your age [years]']);
  expect(dataset.sections).toHaveLength(1);
});

test('answers with ";" between them count each answer', () => {
  const { dataset, results } = build(`Drinks\n${rows(20, (i) => ['Tea;Coffee', 'Tea', 'Coffee', '"Juice, fresh;Tea"'][i % 4]!)}`);
  expect(dataset.questions[0]!.kind).toBe('multi');
  expect(results.questions[0]!.options.map((o) => [o.label, o.count])).toEqual([['Tea', 15], ['Coffee', 10], ['Juice, fresh', 5]]);
});

test('links to files are not a question', () => {
  const { dataset } = build(`Your photo,Happy?\n${rows(5, (i) => `https://drive.google.com/open?id=${i}abc,Yes`)}`);
  expect(dataset.questions.map((q) => q.title)).toEqual(['Happy?']);
});
