import type { CitySpec } from '@form-city/city';
import { huesOf, slotsOf } from '../city/boxes';
import { OTHER_COLOR, type InfoOf } from '../city/dress';

/** The colour of each answer of a question: the same one that its building has in the city. */
export function colorsOf(city: CitySpec, questionId: string, infoOf: InfoOf): Map<string, string> {
  const b = city.buildings.find((x) => x.questionId === questionId);
  return new Map(b ? slotsOf(b, huesOf(city).get(b.districtId) ?? 0).map((s) => [s.optionId, infoOf(b.questionId, s.optionId)?.isOther ? OTHER_COLOR : s.color]) : []);
}
