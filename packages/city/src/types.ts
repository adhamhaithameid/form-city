import type { QuestionKind } from '@form-city/core';
import type { TierThresholds } from './archetype';

export const CITY_VERSION = 3;

export type ScaleMode = 'share' | 'count';

export interface CityConfig {
  /** Same seed and same data give the same city. */
  seed: number;
  /** share: height is the share of answers (default). count: height is the number of answers. */
  scaleMode?: ScaleMode;
  /** Where each tier starts. Defaults follow PLAN 6.2. */
  tiers?: TierThresholds;
}

/** One answer option as a stack of floors. Zero floors means nobody chose it. */
export interface UnitSpec {
  optionId: string;
  floors: number;
}

/** One question. x and z are lot positions (whole numbers) inside the city; 1 lot = 1 unit. */
export interface BuildingSpec {
  questionId: string;
  districtId: string;
  kind: QuestionKind;
  /** Family and tier, for example "residential.tower". The renderer builds the parts from it and from the seed. */
  archetype: string;
  x: number;
  z: number;
  /** Child seed for this building: roofs, plants, and other variants. */
  seed: number;
  /** One for each answer option, top word, or period of time. Empty when a text question has no repeated word. */
  units: UnitSpec[];
}

/** One section. Districts stand in rows, with one lot of park between them, and grow only along z. */
export interface DistrictSpec {
  id: string;
  title: string;
  x: number;
  z: number;
  /** Always LOTS_PER_ROW wide, so a new building never moves the next district. */
  w: number;
  /** Rows of buildings. */
  d: number;
}

export interface LegendSpec {
  mode: ScaleMode;
  /** Share mode: percent of answers per floor. Count mode: answers per floor. */
  perFloor: number;
  text: string;
}

/** Plain JSON. Whole numbers only, so a snapshot never fails on float rounding. */
export interface CitySpec {
  version: typeof CITY_VERSION;
  bounds: { w: number; d: number };
  legend: LegendSpec;
  districts: DistrictSpec[];
  buildings: BuildingSpec[];
}
