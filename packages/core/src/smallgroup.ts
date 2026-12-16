import type { Aggregates } from './types';

export const SMALL_GROUP_K = 3;

/**
 * Hide the count and share of options that fewer than `k` people chose.
 * Zero stays zero (nobody chose it, nobody to protect). `answered` is kept, so totals stay honest.
 * Numeric stats are dropped for a question with a hidden option: min and max could name one person.
 * Pure: the input is not changed.
 */
export function applySmallGroupRule(aggregates: Aggregates, k: number = SMALL_GROUP_K): Aggregates {
  return {
    ...aggregates,
    questions: aggregates.questions.map((q) => {
      const small = (c: number) => c > 0 && c < k;
      const hide = new Set(q.options.flatMap((o, i) => (small(o.count) ? [i] : [])));
      if (hide.size === 0) return { ...q, options: q.options };
      // When the counts add up to `answered` (single choice, scales, number bins), a viewer can subtract the
      // visible counts from the total. Hide the next smallest options until the hidden total reaches k.
      const reason = new Map<number, 'small' | 'complement'>([...hide].map((i) => [i, 'small']));
      const total = q.options.reduce((s, o) => s + o.count, 0);
      if (total === q.answered) {
        let hiddenSum = [...hide].reduce((s, i) => s + (q.options[i]?.count ?? 0), 0);
        const rest = q.options.map((o, i) => [o.count, i] as const).filter(([c, i]) => c > 0 && !hide.has(i)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        for (const [c, i] of rest) {
          if (hiddenSum >= k) break;
          hide.add(i);
          reason.set(i, 'complement');
          hiddenSum += c;
        }
      }
      const options = q.options.map((o, i) => (hide.has(i) ? { ...o, count: 0, share: 0, hidden: true, hiddenReason: reason.get(i) } : o));
      return { questionId: q.questionId, answered: q.answered, options };
    })
  };
}
