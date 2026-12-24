/** What a picture for everybody may show: the rules of a shared city (SECURITY.md), and not the exact answers of the owner. */
import { SMALL_GROUP_K, applySmallGroupRule, buildSnapshot, type Aggregates, type Dataset, type OptionAggregate } from '@form-city/core';
import type { CitySpec } from '@form-city/city';

export interface SafeAnswers {
  /** The answers of enough people. A range of numbers has round edges here: an exact edge is the answer of one person. */
  rows: OptionAggregate[];
  /** Ids of answers that must not show, not even as a small tower: its place can say which answer it is. */
  hidden: Set<string>;
}

export function safeAnswers(dataset: Dataset, aggregates: Aggregates): Map<string, SafeAnswers> {
  const { snapshot } = buildSnapshot({ dataset, aggregates, city: { seed: 1 }, theme: 'system' }, { k: SMALL_GROUP_K });
  return new Map(
    dataset.questions.flatMap((q) => {
      const all = aggregates.questions.find((a) => a.questionId === q.id);
      if (!all) return [];
      const shared = snapshot.aggregates.questions.find((a) => a.questionId === q.id)?.options ?? [];
      // A shared city has no words and no dates. A picture has them, with the same rule for few people. Words and groups are
      // counted as if everybody gave one: then nobody can subtract the visible ones and find the group of one person.
      const own = q.kind === 'text' ? (all.themes ?? []) : all.options;
      const sum = own.reduce((n, o) => n + o.count, 0);
      const options = q.kind === 'text' || q.kind === 'date' ? applySmallGroupRule({ ...aggregates, questions: [{ questionId: q.id, answered: sum, options: own }] }).questions[0].options : shared;
      const rows = options.filter((o) => !o.hidden && o.count > 0);
      const kept = new Set(rows.map((o) => o.id));
      return [[q.id, { rows, hidden: new Set(own.filter((o) => o.count > 0 && !kept.has(o.id)).map((o) => o.id)) }] as const];
    })
  );
}

/** The same city with no tower for a hidden answer. */
export const safeCity = (city: CitySpec, safe: Map<string, SafeAnswers>): CitySpec => ({
  ...city,
  buildings: city.buildings.map((b) => ({ ...b, units: b.units.map((u) => (safe.get(b.questionId)?.hidden.has(u.optionId) ? { ...u, floors: 0 } : u)) }))
});
