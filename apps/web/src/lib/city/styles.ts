/**
 * Phase A look of each archetype: procedural parts, no models (PLAN 6.3).
 * A style may change width, depth, roof, base, and how the body steps in.
 * It must NEVER change body height: that comes only from floors (PLAN 5.4).
 */
export type Growth = 'straight' | 'setback' | 'taper';
export type Roof = 'none' | 'flat' | 'gable';

export interface Style {
  /** Width of one answer tower, in world units. Clamped so a building fits its lot. */
  unit: number;
  growth: Growth;
  roof: Roof;
  /** A low wide base under the towers. */
  podium: boolean;
}

const S = (unit: number, growth: Growth, roof: Roof, podium = false): Style => ({ unit, growth, roof, podium });

/** Keyed by archetype id from packages/city (family.tier). Q1 may change the mapping, not this shape. */
export const STYLES: Record<string, Style> = {
  'residential.house': S(0.8, 'straight', 'gable'),
  'residential.apartment': S(1, 'straight', 'flat'),
  'residential.tower': S(1, 'setback', 'flat'),
  'residential.skyscraper': S(1.1, 'taper', 'gable'),
  'commercial.kiosk': S(0.7, 'straight', 'flat'),
  'commercial.store': S(0.9, 'straight', 'flat', true),
  'commercial.street': S(1.1, 'straight', 'flat', true),
  'commercial.mall': S(1.3, 'straight', 'flat', true),
  'civic.steps': S(0.9, 'setback', 'none'),
  'civic.terrace': S(1, 'setback', 'none'),
  'civic.amphitheater': S(1.1, 'setback', 'none', true),
  'civic.stadium': S(1.2, 'setback', 'none', true),
  'industrial.shed': S(1.1, 'straight', 'none'),
  'industrial.warehouse': S(1.2, 'straight', 'flat'),
  'industrial.factory': S(1.3, 'straight', 'gable', true),
  'industrial.port': S(1.4, 'straight', 'flat', true),
  // Text and date questions have no towers yet: they are a ground slab, sized by tier.
  'public.garden': S(1, 'straight', 'none'),
  'public.plaza': S(1, 'straight', 'none'),
  'public.market': S(1, 'straight', 'none'),
  'public.park': S(1, 'straight', 'none'),
  'transit.busstop': S(1, 'straight', 'none'),
  'transit.station': S(1, 'straight', 'none'),
  'transit.terminal': S(1, 'straight', 'none'),
  'transit.airport': S(1, 'straight', 'none')
};

export const styleOf = (archetype: string): Style => STYLES[archetype] ?? STYLES['residential.apartment']!;
