import type { QuestionKind } from '@form-city/core';

export type Family = 'residential' | 'commercial' | 'civic' | 'industrial' | 'public' | 'transit';
export type Tier = 'S' | 'M' | 'L' | 'XL';

/** Family = what kind of question. Tier = how much activity it has. PLAN 6.2 (draft mapping, owner review: Q1). */
export const FAMILY_OF: Record<QuestionKind, Family> = {
  single: 'residential',
  multi: 'commercial',
  scale: 'civic',
  number: 'industrial',
  text: 'public',
  date: 'transit'
};

/** Names for each family and tier, so an archetype id reads like "residential.tower". */
export const TIER_NAMES: Record<Family, Record<Tier, string>> = {
  residential: { S: 'house', M: 'apartment', L: 'tower', XL: 'skyscraper' },
  commercial: { S: 'kiosk', M: 'store', L: 'street', XL: 'mall' },
  civic: { S: 'steps', M: 'terrace', L: 'amphitheater', XL: 'stadium' },
  industrial: { S: 'shed', M: 'warehouse', L: 'factory', XL: 'port' },
  public: { S: 'garden', M: 'plaza', L: 'market', XL: 'park' },
  transit: { S: 'busstop', M: 'station', L: 'terminal', XL: 'airport' }
};

/** Tier limits are config, not code (PLAN 6.2). A question with at least `m` answers is tier M or higher, and so on. */
export interface TierThresholds {
  m: number;
  l: number;
  xl: number;
  /** More options than this makes at least tier L. */
  lOptions: number;
  xlOptions: number;
}

export const DEFAULT_THRESHOLDS: TierThresholds = { m: 30, l: 200, xl: 1000, lOptions: 8, xlOptions: 12 };

export function tierOf(answered: number, optionCount: number, t: TierThresholds = DEFAULT_THRESHOLDS): Tier {
  if (answered >= t.xl || optionCount > t.xlOptions) return 'XL';
  if (answered >= t.l || optionCount > t.lOptions) return 'L';
  if (answered >= t.m) return 'M';
  return 'S';
}

/** The most floors of a house, an apartment block, and a tower. More floors than that is a skyscraper. */
export const MODEL_FLOORS = { S: 3, M: 8, L: 16 } as const;

/**
 * The model of one answer, such as "residential.house" (ADR-0008). The question kind picks the family, and the floors pick
 * the model, so a tall answer never looks like a small house. The model never changes the floors.
 */
export function modelOf(kind: QuestionKind, floors: number): string {
  const band: Tier = floors <= MODEL_FLOORS.S ? 'S' : floors <= MODEL_FLOORS.M ? 'M' : floors <= MODEL_FLOORS.L ? 'L' : 'XL';
  const family = FAMILY_OF[kind];
  return `${family}.${TIER_NAMES[family][band]}`;
}

/** Archetype id such as "residential.tower", from the question size. It picks the site around the answers (ADR-0008). It never looks at floors. */
export function archetypeOf(kind: QuestionKind, answered: number, optionCount: number, t?: TierThresholds): string {
  const family = FAMILY_OF[kind];
  return `${family}.${TIER_NAMES[family][tierOf(answered, optionCount, t)]}`;
}
