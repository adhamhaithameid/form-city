import type { Aggregates, Dataset } from '@form-city/core';
import { archetypeOf } from './archetype';
import { childSeed } from './rng';
import type { BuildingSpec, CityConfig, CitySpec, DistrictSpec, LegendSpec, UnitSpec } from './types';
import { CITY_VERSION } from './types';

/** Floors for a 100 percent share. 25 floors makes 1 floor = 4 percent. */
export const MAX_FLOORS = 25;
/** Buildings per row in a district. Fixed, so adding a question never resizes a district. */
export const LOTS_PER_ROW = 4;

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
 * Layout is fixed-size lots in form order, so appending a question or a section moves no other building.
 * Inserting a question shifts the later ones in its district (and changes their ids in core).
 */
export function generateCity(aggregates: Aggregates, dataset: Dataset, config: CityConfig): CitySpec {
  const legend = legendFor(config, aggregates.responseCount);
  const floorsFor = (count: number, share: number): number => {
    if (count === 0) return 0;
    const raw = legend.mode === 'count' ? count / legend.perFloor : share * MAX_FLOORS;
    return Math.max(1, Math.round(raw));
  };

  const byId = new Map(aggregates.questions.map((q) => [q.questionId, q]));
  const kindOf = new Map(dataset.questions.map((q) => [q.id, q.kind]));
  const districts: DistrictSpec[] = [];
  const buildings: BuildingSpec[] = [];

  dataset.sections.forEach((section, i) => {
    const x0 = i * (LOTS_PER_ROW + 1); // one lot of street between districts
    section.questionIds.forEach((questionId, slot) => {
      const agg = byId.get(questionId);
      const kind = kindOf.get(questionId) ?? 'text';
      const units: UnitSpec[] = (agg?.options ?? []).map((o) => ({
        optionId: o.id,
        floors: floorsFor(o.count, o.share)
      }));
      buildings.push({
        questionId,
        districtId: section.id,
        kind,
        archetype: archetypeOf(kind, agg?.answered ?? 0, units.length, config.tiers),
        x: x0 + (slot % LOTS_PER_ROW),
        z: Math.floor(slot / LOTS_PER_ROW),
        seed: childSeed(config.seed, section.id, questionId),
        units
      });
    });
    districts.push({
      id: section.id,
      title: section.title,
      x: x0,
      w: LOTS_PER_ROW,
      d: Math.max(1, Math.ceil(section.questionIds.length / LOTS_PER_ROW))
    });
  });

  return {
    version: CITY_VERSION,
    bounds: { w: Math.max(0, districts.length * (LOTS_PER_ROW + 1) - 1), d: Math.max(0, ...districts.map((d) => d.d)) },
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
