/**
 * The look of each model (PLAN 6.3, ADR-0008). The models are the ones of the 3D library in lib/world.
 * A style may change width, facade, roof, and how the body steps in.
 * It must NEVER change body height: that comes only from floors (PLAN 5.4).
 */
import type { Family } from '@form-city/city';
import type { ModelName } from '../world/catalog';

export type Growth = 'straight' | 'setback' | 'taper';
/** Window styles of the facade shader: offices, flats, stone, a round tank, and a round tower with planted balconies. */
export const FACADE = { glass: 0, flats: 1, stone: 2, round: 4, drum: 5 } as const;
/** The styles that need the cylinder mesh. */
export const isRound = (f: keyof typeof FACADE) => f === 'round' || f === 'drum';
/** How many looks the walls of a style have. */
const LOOKS: Record<keyof typeof FACADE, number> = { glass: 3, flats: 3, stone: 2, round: 1, drum: 1 };

/**
 * The height of each roof, in units. Constant: a roof never encodes data. `parapet` and `roof.rim` are the low walls of a
 * flat roof. Only a flat roof has things on it.
 */
export const ROOF_H = { 'roof.gable': 2.6, 'roof.hip': 1.4, 'roof.barrel': 1.7, 'roof.dome': 2, 'roof.sawtooth': 1.3, 'roof.crown': 2.4, 'roof.mansard': 2.2, 'roof.steps': 2.4, 'roof.spire': 3, 'roof.rim': 0.34, parapet: 0.32 } as const;
export type Roof = keyof typeof ROOF_H;
export const isFlat = (r: Roof) => r === 'parapet' || r === 'roof.rim';

export interface Style {
  /** Width of one answer, in world units (1 unit is 2.5 m). Clamped so a building fits its lot. */
  unit: number;
  growth: Growth;
  facade: keyof typeof FACADE;
  /** Real buildings of one kind do not all have the same roof. Neighbours take these in turn. */
  roofs: Roof[];
}
const S = (unit: number, growth: Growth, facade: Style['facade'], ...roofs: Roof[]): Style => ({ unit, growth, facade, roofs });

/** Keyed by model id from packages/city: family, then the model for the height of the answer. */
export const STYLES: Record<string, Style> = {
  'residential.house': S(4.2, 'straight', 'flats', 'roof.gable', 'roof.steps', 'roof.mansard'),
  'residential.apartment': S(5.2, 'straight', 'flats', 'parapet', 'parapet', 'roof.mansard'),
  'residential.tower': S(5.4, 'setback', 'flats', 'parapet'),
  'residential.skyscraper': S(5.8, 'taper', 'glass', 'parapet', 'roof.spire', 'roof.crown'),
  'commercial.kiosk': S(4, 'straight', 'glass', 'roof.hip'),
  'commercial.store': S(5.4, 'straight', 'glass', 'parapet'),
  'commercial.street': S(5.8, 'straight', 'glass', 'parapet'),
  'commercial.mall': S(6, 'setback', 'glass', 'parapet', 'roof.barrel', 'parapet'),
  'civic.steps': S(4.6, 'straight', 'stone', 'parapet', 'roof.mansard'),
  'civic.terrace': S(5.4, 'straight', 'stone', 'parapet', 'parapet', 'roof.mansard'),
  'civic.amphitheater': S(5.8, 'setback', 'stone', 'parapet', 'roof.dome'),
  'civic.stadium': S(6, 'setback', 'stone', 'roof.dome', 'parapet', 'roof.spire'),
  'industrial.shed': S(4.8, 'straight', 'stone', 'roof.sawtooth'),
  'industrial.warehouse': S(5, 'straight', 'round', 'roof.dome', 'roof.rim'),
  'industrial.factory': S(5, 'straight', 'round', 'roof.rim', 'roof.dome'),
  'industrial.port': S(5, 'straight', 'round', 'roof.rim', 'roof.dome'),
  'public.garden': S(3.4, 'straight', 'drum', 'roof.rim'),
  'public.plaza': S(3.8, 'straight', 'drum', 'roof.rim'),
  'public.market': S(4.2, 'straight', 'drum', 'roof.rim'),
  'public.park': S(4.6, 'straight', 'drum', 'roof.rim'),
  'transit.busstop': S(4.2, 'straight', 'glass', 'roof.barrel'),
  'transit.station': S(4.6, 'straight', 'glass', 'roof.barrel', 'parapet'),
  'transit.terminal': S(5, 'straight', 'glass', 'parapet', 'roof.barrel'),
  'transit.airport': S(5.4, 'setback', 'glass', 'parapet', 'roof.barrel')
};

export const styleOf = (model: string): Style => STYLES[model] ?? STYLES['residential.apartment'];

type Top = Extract<ModelName, `top.${string}`>;
/** How tall each set on a flat roof is, so that a sign can stay above it. */
export const TOP_H: Record<Top, number> = { 'top.helipad': 2.2, 'top.pool': 1.6, 'top.bar': 1.5, 'top.farm': 1.3, 'top.solar': 1, 'top.plant': 1.1, 'top.court': 1.6, 'top.billboard': 3, 'top.mast': 5.5, 'top.skylight': 1.5, 'top.homes': 1.8, 'top.cleaner': 2, 'top.observatory': 2.1, 'top.tanks': 2.6, 'top.track': 1.8, 'top.lantern': 3.6, 'top.cinema': 2.3, 'top.stacks': 2.8, 'top.park': 1.6 };
/** What stands on the flat roofs of each family. A tall building gets the things that real towers have. */
const TOPS: Record<Family, { low: Top[]; tall: Top[] }> = {
  residential: { low: ['top.homes', 'top.tanks', 'top.farm', 'top.park', 'top.solar'], tall: ['top.pool', 'top.tanks', 'top.helipad', 'top.park', 'top.cleaner', 'top.bar'] },
  commercial: { low: ['top.bar', 'top.billboard', 'top.solar', 'top.cinema', 'top.plant', 'top.court'], tall: ['top.helipad', 'top.pool', 'top.billboard', 'top.plant', 'top.bar', 'top.cleaner'] },
  civic: { low: ['top.lantern', 'top.skylight', 'top.track', 'top.solar', 'top.observatory'], tall: ['top.lantern', 'top.helipad', 'top.observatory', 'top.skylight', 'top.mast'] },
  industrial: { low: ['top.stacks', 'top.solar', 'top.plant'], tall: ['top.stacks', 'top.mast', 'top.solar'] },
  public: { low: ['top.park', 'top.farm', 'top.cinema', 'top.bar'], tall: ['top.park', 'top.pool', 'top.farm', 'top.observatory', 'top.bar'] },
  transit: { low: ['top.solar', 'top.plant', 'top.skylight'], tall: ['top.helipad', 'top.mast', 'top.plant', 'top.solar'] }
};
const TALL = 9;
const pick = <T,>(list: readonly T[], turn: number) => list[turn % list.length]!;

/** The variant of one answer. `turn` comes from the seed of the building and the place of the answer, so neighbours differ. */
export const roofOf = (model: string, turn: number): Roof => pick(styleOf(model).roofs, turn);
export const lookOf = (model: string, turn: number): number => turn % LOOKS[styleOf(model).facade];
export const topOf = (family: Family, floors: number, turn: number): Top => pick(TOPS[family][floors >= TALL ? 'tall' : 'low'], turn);
