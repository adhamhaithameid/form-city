/**
 * The look of each model (PLAN 6.3, ADR-0008). The models are the ones of the 3D library in lib/world.
 * A style may change width, facade, roof, and how the body steps in.
 * It must NEVER change body height: that comes only from floors (PLAN 5.4).
 */
import type { ModelName } from '../world/catalog';

export type Growth = 'straight' | 'setback' | 'taper';
/** Window styles of the facade shader: glass office, flats with balconies, stone with sills, and a round tank. */
export const FACADE = { glass: 0, flats: 1, stone: 2, round: 4 } as const;

export interface Style {
  /** Width of one answer, in world units (1 unit is 2.5 m). Clamped so a building fits its lot. */
  unit: number;
  growth: Growth;
  facade: keyof typeof FACADE;
  roof?: Extract<ModelName, `roof.${string}`>;
}

const S = (unit: number, growth: Growth, facade: Style['facade'], roof?: Style['roof']): Style => ({ unit, growth, facade, ...(roof ? { roof } : {}) });

/** The height of each roof. Constant: a roof never encodes data. `parapet` is for a flat roof. */
export const ROOF_H = { 'roof.gable': 2.6, 'roof.hip': 1.4, 'roof.barrel': 1.7, 'roof.dome': 2, 'roof.sawtooth': 1.3, 'roof.crown': 2.4, 'roof.garden': 0.7, parapet: 0.32 } as const;

/** Keyed by model id from packages/city: family, then the model for the height of the answer. */
export const STYLES: Record<string, Style> = {
  'residential.house': S(4.2, 'straight', 'flats', 'roof.gable'),
  'residential.apartment': S(5.2, 'straight', 'flats'),
  'residential.tower': S(5.4, 'setback', 'flats', 'roof.garden'),
  'residential.skyscraper': S(5.8, 'taper', 'glass', 'roof.crown'),
  'commercial.kiosk': S(4, 'straight', 'glass', 'roof.hip'),
  'commercial.store': S(5.4, 'straight', 'glass'),
  'commercial.street': S(5.8, 'straight', 'glass'),
  'commercial.mall': S(6, 'setback', 'glass', 'roof.dome'),
  'civic.steps': S(4.6, 'straight', 'stone'),
  'civic.terrace': S(5.4, 'straight', 'stone'),
  'civic.amphitheater': S(5.8, 'setback', 'stone', 'roof.dome'),
  'civic.stadium': S(6, 'setback', 'stone', 'roof.dome'),
  'industrial.shed': S(4.8, 'straight', 'stone', 'roof.sawtooth'),
  'industrial.warehouse': S(5, 'straight', 'round', 'roof.dome'),
  'industrial.factory': S(5, 'straight', 'round', 'roof.dome'),
  'industrial.port': S(5, 'straight', 'round', 'roof.dome'),
  'public.garden': S(2.6, 'straight', 'round', 'roof.garden'),
  'public.plaza': S(2.8, 'straight', 'round', 'roof.garden'),
  'public.market': S(3, 'straight', 'round', 'roof.garden'),
  'public.park': S(3.2, 'straight', 'round', 'roof.garden'),
  'transit.busstop': S(4.2, 'straight', 'glass', 'roof.barrel'),
  'transit.station': S(4.6, 'straight', 'glass', 'roof.barrel'),
  'transit.terminal': S(5, 'straight', 'glass', 'roof.barrel'),
  'transit.airport': S(5.4, 'setback', 'glass', 'roof.barrel')
};

export const styleOf = (model: string): Style => STYLES[model] ?? STYLES['residential.apartment']!;
