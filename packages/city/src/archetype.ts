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

/** Archetype id such as "residential.tower". It never looks at floors: the shape cannot change a value. */
export function archetypeOf(kind: QuestionKind, answered: number, optionCount: number, t?: TierThresholds): string {
  const family = FAMILY_OF[kind];
  return `${family}.${TIER_NAMES[family][tierOf(answered, optionCount, t)]}`;
}
