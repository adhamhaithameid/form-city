import type { Aggregates, Dataset } from '@form-city/core';
import { archetypeOf } from './archetype';
import { childSeed } from './rng';
import type { BuildingSpec, CityConfig, CitySpec, DistrictSpec, LegendSpec, UnitSpec } from './types';
import { CITY_VERSION } from './types';

/** Floors for a 100 percent share. 25 floors makes 1 floor = 4 percent. */
export const MAX_FLOORS = 25;
/** The floors of a share from 0 to 1. Any answer shows at least one floor. */
export const floorsOfShare = (share: number): number => (share <= 0 ? 0 : Math.max(1, Math.round(share * MAX_FLOORS)));
/** Buildings per row in a district. Fixed, so adding a question never makes a district wider. */
export const LOTS_PER_ROW = 2;
/** Districts per row. Fixed, so adding a section never moves another one. */
export const DISTRICTS_PER_ROW = 3;

function legendFor(config: CityConfig, responseCount: number): LegendSpec {
  const note = ' Any answer shows at least 1 floor.';
  if (config.scaleMode === 'count') {
    const perFloor = Math.max(1, Math.ceil(responseCount / MAX_FLOORS));
    return { mode: 'count', perFloor, text: `1 floor = ${perFloor} ${perFloor === 1 ? 'answer' : 'answers'}.${note}` };
  }
  const perFloor = 100 / MAX_FLOORS;
  return { mode: 'share', perFloor, text: `1 floor = ${perFloor}% of answers.${note}` };
}

/**
 * Turn aggregates into a city. Pure and deterministic.
 * Layout is fixed-size lots in form order, so appending a question or a section moves no other building: only the last
 * district can grow, and nothing stands behind it.
 * Inserting a question shifts the later ones in its district (and changes their ids in core).
 */
export function generateCity(aggregates: Aggregates, dataset: Dataset, config: CityConfig): CitySpec {
  const legend = legendFor(config, aggregates.responseCount);
  const floorsFor = (count: number, share: number): number => {
    if (count === 0) return 0;
    // A share of 0.00001 is rounded to 0 in the data, and it is still an answer.
    return legend.mode === 'count' ? Math.max(1, Math.round(count / legend.perFloor)) : Math.max(1, floorsOfShare(share));
  };

  const byId = new Map(aggregates.questions.map((q) => [q.questionId, q]));
  const kindOf = new Map(dataset.questions.map((q) => [q.id, q.kind]));
  const districts: DistrictSpec[] = [];
  const buildings: BuildingSpec[] = [];

  const depthOf = (count: number) => Math.max(1, Math.ceil(count / LOTS_PER_ROW));
  let z0 = 0;
  dataset.sections.forEach((section, i) => {
    const column = i % DISTRICTS_PER_ROW;
    if (i > 0 && column === 0) z0 += Math.max(...districts.slice(-DISTRICTS_PER_ROW).map((d) => d.d)) + 1; // below the deepest district of the last row
    const x0 = column * (LOTS_PER_ROW + 1); // one lot of park between districts
    section.questionIds.forEach((questionId, slot) => {
      const agg = byId.get(questionId);
      const kind = kindOf.get(questionId) ?? 'text';
      // A text question has no options: its most common words stand in their place.
      const units: UnitSpec[] = (agg?.options.length ? agg.options : (agg?.themes ?? [])).map((o) => ({
        optionId: o.id,
        floors: floorsFor(o.count, o.share)
      }));
      buildings.push({
        questionId,
        districtId: section.id,
        kind,
        archetype: archetypeOf(kind, agg?.answered ?? 0, units.length, config.tiers),
        x: x0 + (slot % LOTS_PER_ROW),
        z: z0 + Math.floor(slot / LOTS_PER_ROW),
        seed: childSeed(config.seed, section.id, questionId),
        units
      });
    });
    districts.push({
      id: section.id,
      title: section.title,
      x: x0,
      z: z0,
      w: LOTS_PER_ROW,
      d: depthOf(section.questionIds.length)
    });
  });

  return {
    version: CITY_VERSION,
    bounds: { w: Math.max(0, ...districts.map((d) => d.x + d.w)), d: Math.max(0, ...districts.map((d) => d.z + d.d)) },
    legend,
    districts,
    buildings
  };
}

/**
 * The full city with the floors of `partial`, for a timeline replay.
 * Lots, archetypes, and seeds stay those of the full city, so nothing moves. Only floors change.
 * `partial` must come from the same dataset and config, with aggregates built on the whole table as their frame.
 * Pass the full response count in the partial aggregates, so a count scale keeps its floors-per-answer value.
 */
export function replayCity(full: CitySpec, partial: CitySpec): CitySpec {
  const floors = new Map(partial.buildings.map((b) => [b.questionId, new Map(b.units.map((u) => [u.optionId, u.floors]))]));
  return {
    ...full,
    buildings: full.buildings.map((b) => ({
      ...b,
      units: b.units.map((u) => ({ ...u, floors: floors.get(b.questionId)?.get(u.optionId) ?? 0 }))
    }))
  };
}
