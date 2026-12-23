import { modelOf, type BuildingSpec, type CitySpec } from '@form-city/city';
import type { Selection } from '../explorer/explorer';
import { FLOOR, PITCH, WALK } from '../world/units';
import { ROOF_H, lookOf, roofOf, styleOf, type Growth, type Roof, type Style } from './styles';

/**
 * World units, the same as on the home page: 1 unit is about 2.5 m, so every shared model fits (ADR-0008).
 * One lot is one city block with a road on each side. The centre of lot (x, z) is at (x * LOT, z * LOT).
 * Rendering only: CitySpec itself has no sizes.
 */
export const LOT = PITCH;
export const FLOOR_H = FLOOR;
const GAP = 0.9;
const MIN_H = 0.3; // an option with no answers still shows as a flat marker
const HUES = [14, 200, 150, 265, 38, 330, 180, 95, 230, 0];

/** HSL (h 0-360, s and l 0-100) to #rrggbb. Three.js reads hex on every version. */
export function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

type Part = 'body' | 'roof' | 'podium';

export interface Box {
  key: string;
  part: Part;
  questionId: string;
  optionId: string;
  districtId: string;
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
  /** Window style of a body, from styles.ts. */
  facade: Style['facade'];
  /** The model of a roof, from lib/world. */
  roof?: Roof;
  /** Which wall of its style: 0, 1, or 2. */
  look?: number;
  /** Out of focus: another district or building is selected. */
  faded: boolean;
}

/** From the lot edge to where building starts: half a road, a sidewalk, and a small margin. */
const PAD = WALK + 0.8;
export const INNER = LOT - 2 * PAD;
const FLOORS_PER_SETBACK = 8;
const FLOORS_PER_TAPER = 5;
export const PODIUM_H = 0.16;

/** Body pieces for one tower, as [start floor, end floor, width scale]. The heights always add up to `floors`. */
export function segments(floors: number, growth: Growth): [number, number, number][] {
  if (floors <= 0) return [];
  if (growth === 'straight') return [[0, floors, 1]];
  const step = growth === 'setback' ? FLOORS_PER_SETBACK : FLOORS_PER_TAPER;
  const count = Math.ceil(floors / step);
  return Array.from({ length: count }, (_, i): [number, number, number] => [
    i * step,
    Math.min((i + 1) * step, floors),
    growth === 'setback' ? Math.max(0.5, 1 - 0.14 * i) : 1 - 0.4 * (count === 1 ? 0 : i / (count - 1))
  ]);
}

/** The place of one answer on its lot. */
export interface Slot {
  optionId: string;
  floors: number;
  model: string;
  x: number;
  z: number;
  width: number;
  /** From one answer to the next. Half of it from the centre is a free path between two answers. */
  pitch: number;
  color: string;
  /** A steady number for the variant. The next answer has the next number, so two neighbours never look the same. */
  turn: number;
  roof: Roof;
}

/** Where the answers of a building stand: a grid in form order, a little to the back so that people have a square in front. */
export function slotsOf(b: BuildingSpec, hue: number): Slot[] {
  const n = b.units.length;
  const side = Math.max(1, Math.ceil(Math.sqrt(n)));
  const cell = (INNER + GAP) / side;
  const rows = Math.ceil(n / side);
  const pitch = Math.min(cell, 7.3);
  const back = Math.min(2.4, (INNER - rows * pitch) / 2);
  return b.units.map((u, i) => {
    const model = modelOf(b.kind, u.floors);
    const k = n > 1 ? i / (n - 1) : 0;
    const turn = (b.seed % 997) + i;
    return {
      optionId: u.optionId,
      floors: u.floors,
      model,
      x: b.x * LOT + ((i % side) - (side - 1) / 2) * pitch,
      z: b.z * LOT + (Math.floor(i / side) - (rows - 1) / 2) * pitch - Math.max(0, back),
      width: Math.min(styleOf(model).unit, cell - GAP), // clamp: a 7 x 7 grid still fits
      pitch,
      color: hslToHex(hue, 58 - 12 * k, 52 + 18 * k),
      turn,
      roof: roofOf(model, turn)
    };
  });
}

/** The hue of each district. It repeats after ten. */
export const huesOf = (city: CitySpec) => new Map(city.districts.map((d, i) => [d.id, HUES[i % HUES.length]]));

/**
 * Parts for every building: bodies (the data), roofs, and the paved site they stand on (shape only).
 * Body height is floors x FLOOR_H and nothing else. Boxes stay inside their lot, clear of the sidewalk, for any number of options.
 */
export function boxesOf(city: CitySpec, sel: Selection = {}): Box[] {
  const hues = huesOf(city);
  return city.buildings.flatMap((b) => {
    const hue = hues.get(b.districtId) ?? 0;
    // Everything outside the selection fades, as in the prototype.
    const faded = sel.questionId ? b.questionId !== sel.questionId : sel.districtId ? b.districtId !== sel.districtId : false;
    const base = { questionId: b.questionId, districtId: b.districtId, faded, facade: 'stone' as Style['facade'] };
    // Every question has a paved site, so a lot with no answers is still a place to click.
    const boxes: Box[] = [{ ...base, key: `${b.questionId}:site`, part: 'podium', optionId: '', position: [b.x * LOT, PODIUM_H / 2, b.z * LOT], scale: [INNER, PODIUM_H, INNER], color: hslToHex(hue, 18, 80) }];
    for (const s of slotsOf(b, hue)) {
      const style = styleOf(s.model);
      const unit = { ...base, optionId: s.optionId, facade: style.facade, color: s.color, look: lookOf(s.model, s.turn) };
      const key = `${b.questionId}:${s.optionId}`;
      if (s.floors <= 0) {
        // No answers: a thin marker, not a tower.
        boxes.push({ ...unit, facade: 'stone', key, part: 'body', position: [s.x, MIN_H / 2, s.z], scale: [s.width, MIN_H, s.width] });
        continue;
      }
      let w = s.width;
      segments(s.floors, style.growth).forEach(([from, to, share], si) => {
        const h = (to - from) * FLOOR_H;
        w = s.width * share;
        boxes.push({ ...unit, key: `${key}:b${si}`, part: 'body', position: [s.x, from * FLOOR_H + h / 2, s.z], scale: [w, h, w] });
      });
      const roof = s.roof;
      const h = ROOF_H[roof];
      boxes.push({ ...unit, key: `${key}:roof`, part: 'roof', roof, position: [s.x, s.floors * FLOOR_H + h / 2, s.z], scale: [w, h, w] });
    }
    return boxes;
  });
}
