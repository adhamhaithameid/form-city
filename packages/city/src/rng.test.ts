import { expect, test } from 'vitest';
import { mulberry32 } from './rng';

const take = (seed: number, n: number) => {
  const r = mulberry32(seed);
  return Array.from({ length: n }, r);
};

test('same seed gives the same sequence', () => {
  expect(take(42, 5)).toEqual(take(42, 5));
});

test('different seeds give different sequences', () => {
  expect(take(1, 5)).not.toEqual(take(2, 5));
});

test('values stay in [0, 1)', () => {
  expect(take(7, 1000).every((x) => x >= 0 && x < 1)).toBe(true);
});

test('first values for seed 42 never change (pinned)', () => {
  // If this fails, every saved city changes. Bump the schema version first.
  expect(take(42, 3)).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
});
