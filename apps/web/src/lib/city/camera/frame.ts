import type { CitySpec } from '@form-city/city';
import type { Selection } from '../../explorer/explorer';
import { FLOOR_H, LOT, boxesOf } from '../boxes';

export type Vec3 = [number, number, number];
/** Where the camera looks, and how far away it stands along `VIEW_DIR`. */
export interface Frame {
  target: Vec3;
  distance: number;
}

export const FOV = 42;
/** Unit vector from the target to the camera. */
export const VIEW_DIR: Vec3 = (() => {
  const v: Vec3 = [0.8, 0.88, 1.05];
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
})();
const PAD = 1.08; // a little air around what we frame
const MIN_DISTANCE = 12;

interface Box3 {
  min: Vec3;
  max: Vec3;
}

const heightOf = (city: CitySpec, keep: (b: CitySpec['buildings'][number]) => boolean) =>
  Math.max(0.5, ...city.buildings.filter(keep).flatMap((b) => b.units.map((u) => u.floors * FLOOR_H)));

/**
 * Fit a world box into a view of the given aspect (width / height). The right `insetRight` fraction of the
 * view is kept free for a side panel: the box fills the rest. Pure.
 */
export function fitBox(box: Box3, aspect: number, insetRight = 0): Frame {
  const tanV = Math.tan((FOV * Math.PI) / 360);
  const tanH = tanV * aspect;
  const usable = Math.max(0.2, 1 - insetRight); // half-width of the free area, in NDC units
  const center: Vec3 = [0, 1, 2].map((i) => (box.min[i]! + box.max[i]!) / 2) as Vec3;
  // Camera basis: forward looks at the target.
  const f = VIEW_DIR.map((c) => -c) as Vec3;
  const rx = Math.hypot(f[0], f[2]);
  const right: Vec3 = [-f[2] / rx, 0, f[0] / rx];
  const up: Vec3 = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let distance = MIN_DISTANCE;
  for (const x of [box.min[0], box.max[0]])
    for (const y of [box.min[1], box.max[1]])
      for (const z of [box.min[2], box.max[2]]) {
        const p: Vec3 = [x - center[0], y - center[1], z - center[2]];
        // A corner at depth d from the camera needs |side| <= d * tan * share. Depth is distance + dot(p, f).
        const need = Math.max(Math.abs(dot(p, right)) / (tanH * usable), Math.abs(dot(p, up)) / tanV) - dot(p, f);
        distance = Math.max(distance, need * PAD);
      }
  // Shift the look-at point right, so the box sits in the free area, left of the panel.
  const shift = insetRight * distance * tanH;
  return { target: [center[0] + right[0] * shift, center[1], center[2] + right[2] * shift], distance };
}

/** The box around everything drawn, plus half a unit of margin. Falls back to the lot grid for an empty city. */
export function contentBox(city: CitySpec): Box3 {
  const boxes = boxesOf(city);
  if (!boxes.length) return { min: [0, 0, 0], max: [city.bounds.w * LOT, 0.5, city.bounds.d * LOT] };
  const min: Vec3 = [Infinity, 0, Infinity];
  const max: Vec3 = [-Infinity, 0.5, -Infinity];
  for (const b of boxes)
    for (const i of [0, 1, 2] as const) {
      min[i] = Math.min(min[i], b.position[i] - b.scale[i] / 2 - 0.5);
      max[i] = Math.max(max[i], b.position[i] + b.scale[i] / 2 + 0.5);
    }
  min[1] = 0;
  return { min, max };
}

/** Frame the whole city, so the drawn buildings fill the view. */
export function fitFrame(city: CitySpec, aspect: number, insetRight = 0): Frame {
  return fitBox(contentBox(city), aspect, insetRight);
}

/** Camera goal for a selection: the whole city, one district, or one building. */
export function focusFrame(city: CitySpec, sel: Selection, aspect: number, insetRight = 0): Frame {
  const building = city.buildings.find((b) => b.questionId === sel.questionId);
  if (building) {
    const h = heightOf(city, (b) => b === building);
    return fitBox({ min: [building.x * LOT, 0, building.z * LOT], max: [(building.x + 1) * LOT, h, (building.z + 1) * LOT] }, aspect, insetRight);
  }
  const district = city.districts.find((d) => d.id === sel.districtId);
  if (district) {
    const h = heightOf(city, (b) => b.districtId === district.id);
    return fitBox({ min: [district.x * LOT, 0, 0], max: [(district.x + district.w) * LOT, h, district.d * LOT] }, aspect, insetRight);
  }
  return fitFrame(city, aspect, insetRight);
}

/** Camera position for a frame. */
export const eyeOf = (f: Frame): Vec3 => [f.target[0] + VIEW_DIR[0] * f.distance, f.target[1] + VIEW_DIR[1] * f.distance, f.target[2] + VIEW_DIR[2] * f.distance];
