import type { CitySpec } from '@form-city/city';
import type { Selection } from '../explorer/explorer';
import { styleOf, type Growth } from './styles';

/** World units. One lot (one building) is LOT wide. Rendering only: CitySpec itself has no sizes. */
export const LOT = 5;
export const FLOOR_H = 0.5;
const GAP = 0.12;
const MIN_H = 0.05; // an option with no answers still shows as a flat marker
const DIM = '#c9ccd2';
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

export type Part = 'body' | 'roofFlat' | 'roofGable' | 'podium';
export const PARTS: Part[] = ['body', 'roofFlat', 'roofGable', 'podium'];

export interface Box {
  key: string;
  part: Part;
  questionId: string;
  optionId: string;
  districtId: string;
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
}

const PAD = 0.3; // margin inside the lot, so neighbours never touch
const FLOORS_PER_SETBACK = 8;
const FLOORS_PER_TAPER = 5;
const ROOF_H = { flat: 0.12, gable: 0.4 } as const; // constant: a roof never encodes data
const PODIUM_H = 0.25;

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

/**
 * Parts for every building: tower bodies (the data), plus roofs and a base (shape only).
 * Body height is floors x FLOOR_H and nothing else. Boxes stay inside their lot for any number of options.
 */
export function boxesOf(city: CitySpec, sel: Selection = {}): Box[] {
  const hueOf = new Map(city.districts.map((d, i) => [d.id, HUES[i % HUES.length] as number]));
  return city.buildings.flatMap((b) => {
    const n = b.units.length;
    const style = styleOf(b.archetype);
    const hue = hueOf.get(b.districtId) ?? 0;
    // Everything outside the selection fades, as in the prototype.
    const dim = sel.questionId ? b.questionId !== sel.questionId : sel.districtId ? b.districtId !== sel.districtId : false;
    const cx = b.x * LOT + LOT / 2;
    const cz = b.z * LOT + LOT / 2;
    const base = { questionId: b.questionId, districtId: b.districtId };

    if (n === 0) {
      // A text or date question has no towers yet: a ground slab marks the lot.
      return [{ ...base, key: `${b.questionId}:slab`, part: 'podium' as const, optionId: '', position: [cx, 0.08, cz] as [number, number, number], scale: [LOT - 2 * PAD, 0.16, LOT - 2 * PAD] as [number, number, number], color: dim ? DIM : hslToHex(hue, 30, 78) }];
    }

    const side = Math.max(1, Math.ceil(Math.sqrt(n)));
    const unit = Math.min(style.unit, (LOT - 2 * PAD - (side - 1) * GAP) / side); // clamp: a 5 x 5 grid still fits
    const cell = unit + GAP;
    const inner = side * cell - GAP;
    const boxes: Box[] = [];
    if (style.podium) {
      const w = Math.min(inner + 0.4, LOT - 2 * PAD);
      boxes.push({ ...base, key: `${b.questionId}:podium`, part: 'podium', optionId: '', position: [cx, PODIUM_H / 2, cz], scale: [w, PODIUM_H, w], color: dim ? DIM : '#aeb4bf' });
    }
    b.units.forEach((u, i) => {
      const k = n > 1 ? i / (n - 1) : 0;
      const x = cx - inner / 2 + (i % side) * cell + unit / 2;
      const z = cz - inner / 2 + Math.floor(i / side) * cell + unit / 2;
      const color = dim ? DIM : hslToHex(hue, 62 - 22 * k, 45 + 27 * k);
      const unitBase = { ...base, optionId: u.optionId };
      const parts = segments(u.floors, style.growth);
      if (parts.length === 0) {
        // No answers: a thin marker, not a tower.
        boxes.push({ ...unitBase, key: `${b.questionId}:${u.optionId}`, part: 'body', position: [x, MIN_H / 2, z], scale: [unit, MIN_H, unit], color });
        return;
      }
      let width = unit;
      parts.forEach(([from, to, w], si) => {
        const h = (to - from) * FLOOR_H;
        width = unit * w;
        boxes.push({ ...unitBase, key: `${b.questionId}:${u.optionId}:b${si}`, part: 'body', position: [x, from * FLOOR_H + h / 2, z], scale: [width, h, width], color });
      });
      const top = u.floors * FLOOR_H;
      if (style.roof !== 'none') {
        const rh = ROOF_H[style.roof === 'flat' ? 'flat' : 'gable'];
        boxes.push({
          ...unitBase,
          key: `${b.questionId}:${u.optionId}:roof`,
          part: style.roof === 'flat' ? 'roofFlat' : 'roofGable',
          position: [x, top + rh / 2, z],
          scale: [width * (style.roof === 'flat' ? 1.08 : 1), rh, width * (style.roof === 'flat' ? 1.08 : 1)],
          color: dim ? DIM : hslToHex(hue, 40, 28)
        });
      }
    });
    return boxes;
  });
}

/** Camera target and distance that frame the whole city. */
export function frame(city: CitySpec): { target: [number, number, number]; radius: number } {
  const w = city.bounds.w * LOT;
  const d = city.bounds.d * LOT;
  return { target: [w / 2, 0, d / 2], radius: Math.max(w * 0.6, d * 0.8, 16) };
}

/** Camera goal for a selection: the whole city, one district, or one building. */
export function focusFrame(city: CitySpec, sel: Selection): { target: [number, number, number]; radius: number } {
  const building = city.buildings.find((b) => b.questionId === sel.questionId);
  if (building) return { target: [(building.x + 0.5) * LOT, 3, (building.z + 0.5) * LOT], radius: LOT * 3 };
  const district = city.districts.find((d) => d.id === sel.districtId);
  if (district) return { target: [(district.x + district.w / 2) * LOT, 0, (district.d / 2) * LOT], radius: Math.max(district.w, district.d) * LOT * 0.9 };
  return frame(city);
}
