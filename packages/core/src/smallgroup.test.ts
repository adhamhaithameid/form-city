import { describe, expect, test } from 'vitest';
import { applySmallGroupRule } from './smallgroup';
import type { Aggregates } from './types';

const opt = (id: string, count: number, answered = 20) => ({ id, label: id, count, share: count / answered });
const agg = (counts: number[], extra: object = {}): Aggregates => ({
  schemaVersion: 1,
  datasetId: 'd',
  responseCount: 20,
  questions: [{ questionId: 'q', answered: 20, options: counts.map((c, i) => opt(`o${i}`, c)), ...extra }]
});
const opts = (a: Aggregates) => a.questions[0]!.options;

describe('applySmallGroupRule', () => {
  test('hides options with 0 < count < 3 and flags them', () => {
    const out = opts(applySmallGroupRule(agg([1, 2, 3, 14])));
    expect(out.map((o) => [o.count, o.share, o.hidden])).toEqual([
      [0, 0, true], [0, 0, true], [3, 0.15, undefined], [14, 0.7, undefined]
    ]);
  });

  test('leaves zero counts and big counts alone', () => {
    expect(opts(applySmallGroupRule(agg([0, 3, 17])))).toEqual(opts(agg([0, 3, 17])));
  });

  test('keeps answered and the response count', () => {
    const out = applySmallGroupRule(agg([1, 19]));
    expect(out.questions[0]!.answered).toBe(20);
    expect(out.responseCount).toBe(20);
  });

  test('k is a parameter', () => {
    expect(opts(applySmallGroupRule(agg([4, 5, 11]), 6)).map((o) => o.hidden)).toEqual([true, true, undefined]);
  });

  test('drops numeric stats only when a bucket is hidden', () => {
    const stats = { mean: 1, median: 1, min: 0, max: 9 };
    expect(applySmallGroupRule(agg([1, 19], { stats })).questions[0]!.stats).toBeUndefined();
    expect(applySmallGroupRule(agg([5, 15], { stats })).questions[0]!.stats).toEqual(stats);
  });

  test('is pure and deterministic', () => {
    const input = agg([1, 2, 17]);
    const copy = structuredClone(input);
    const a = applySmallGroupRule(input);
    expect(input).toEqual(copy);
    expect(applySmallGroupRule(input)).toEqual(a);
  });
});

describe('complement protection (secondary suppression)', () => {
  const agg = (counts: number[], answered = counts.reduce((a, b) => a + b, 0)) => ({
    schemaVersion: 1 as const,
    datasetId: 'd',
    responseCount: answered,
    questions: [{ questionId: 'q', answered, options: counts.map((count, i) => ({ id: `o${i}`, label: `o${i}`, count, share: count / answered })) }]
  });
  const shown = (counts: number[], answered?: number) =>
    applySmallGroupRule(agg(counts, answered)).questions[0]!.options.map((o) => (o.hidden ? `hidden:${o.hiddenReason}` : o.count));

  test('one small option in a sum-constrained question: the next smallest is hidden too, so it cannot be subtracted', () => {
    expect(shown([50, 30, 2])).toEqual([50, 'hidden:complement', 'hidden:small']);
  });

  test('two small options that already add up to k need no extra hiding', () => {
    expect(shown([40, 2, 1])).toEqual([40, 'hidden:small', 'hidden:small']);
  });

  test('a visible total minus visible counts never reveals a hidden count below k', () => {
    for (const counts of [[50, 2], [9, 9, 1], [100, 1, 1, 50], [4, 3, 2, 1]]) {
      const out = applySmallGroupRule(agg(counts)).questions[0]!.options;
      const hiddenSum = out.reduce((s, o, i) => s + (o.hidden ? counts[i]! : 0), 0);
      if (out.some((o) => o.hidden)) expect(hiddenSum === 0 || hiddenSum >= 3).toBe(true);
    }
  });

  test('multi-choice (counts do not add up to answered) only hides the small options', () => {
    expect(shown([50, 30, 2], 60)).toEqual([50, 30, 'hidden:small']);
  });
});
