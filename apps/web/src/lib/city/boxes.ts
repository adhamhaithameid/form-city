import type { CitySpec } from '@form-city/city';

/** World units. One lot (one building) is LOT wide. Rendering only: CitySpec itself has no sizes. */
export const LOT = 5;
export const FLOOR_H = 0.5;
const UNIT = 1;
const GAP = 0.15;
const MIN_H = 0.05; // an option with no answers still shows as a flat marker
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

export interface Box {
  key: string;
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
}

/** One box per answer option: stacked floors as one tall box. Units sit in a square grid inside the building's lot. */
export function boxesOf(city: CitySpec): Box[] {
  const hueOf = new Map(city.districts.map((d, i) => [d.id, HUES[i % HUES.length] as number]));
  return city.buildings.flatMap((b) => {
    const n = b.units.length;
    const side = Math.max(1, Math.ceil(Math.sqrt(n)));
    const cell = UNIT + GAP;
    const inner = side * cell - GAP;
    return b.units.map((u, i) => {
      const h = Math.max(u.floors * FLOOR_H, MIN_H);
      const k = n > 1 ? i / (n - 1) : 0;
      const x = b.x * LOT + LOT / 2 - inner / 2 + (i % side) * cell + UNIT / 2;
      const z = b.z * LOT + LOT / 2 - inner / 2 + Math.floor(i / side) * cell + UNIT / 2;
      return {
        key: `${b.questionId}:${u.optionId}`,
        position: [x, h / 2, z] as [number, number, number],
        scale: [UNIT, h, UNIT] as [number, number, number],
        color: hslToHex(hueOf.get(b.districtId) ?? 0, 62 - 22 * k, 45 + 27 * k)
      };
    });
  });
}

/** Camera target and distance that frame the whole city. */
export function frame(city: CitySpec): { target: [number, number, number]; radius: number } {
  const w = city.bounds.w * LOT;
  const d = city.bounds.d * LOT;
  return { target: [w / 2, 0, d / 2], radius: Math.max(w * 0.6, d * 0.8, 16) };
}
