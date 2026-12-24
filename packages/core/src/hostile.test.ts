/** Files made to hurt: small, valid at first sight, and slow or huge when the app reads them. */
import { expect, test } from 'vitest';
import { aggregate, buildDataset, buildTimeline, detectPersonalColumns, parseTable } from './index';

const quick = (run: () => void) => {
  const start = performance.now();
  run();
  expect(performance.now() - start).toBeLessThan(1500); // before the fix each of these took many seconds
};

test('a date with thousands of spaces is not a date, and it is read at once', () => {
  const cell = `2026-01-01 1:00${' '.repeat(9000)}x`;
  const table = parseTable(`Timestamp,Q\n${Array.from({ length: 50 }, () => `${cell},a`).join('\n')}`);
  quick(() => expect(buildTimeline(buildDataset(table, { name: 'x' }), table)!.unparsed).toBe(50));
  const dates = parseTable(`When\n${Array.from({ length: 50 }, () => cell).join('\n')}`);
  quick(() => void aggregate(buildDataset(dates, { name: 'x', overrides: { 0: 'date' } }), dates));
});

test('a scale from 0 to 5 million has a few groups, and not 5 million', () => {
  const table = parseTable('Q\n0\n5000000');
  const [q] = aggregate(buildDataset(table, { name: 'x', overrides: { 0: 'scale' } }), table).questions;
  expect(q!.options).toHaveLength(6);
  const real = parseTable('Q\n0\n100');
  expect(aggregate(buildDataset(real, { name: 'x', overrides: { 0: 'scale' } }), real).questions[0]!.options).toHaveLength(101);
});

test('very long cells do not slow down the search for personal data', () => {
  const table = parseTable(`Q\n${Array.from({ length: 200 }, () => `a@${'a.'.repeat(4900)}@`).join('\n')}`);
  quick(() => expect(detectPersonalColumns(table)).toEqual([]));
});
