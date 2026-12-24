import type { CitySpec } from '@form-city/city';
import type { Selection } from '../../explorer/explorer';
import { FLOOR_H, LOT, boxesOf } from '../boxes';

export type Vec3 = [number, number, number];
/** Where the camera looks, and how far away it stands along `VIEW_DIR`. */
export interface Frame {
  target: Vec3;
  distance: number;
  /** Unit vector from the target to the camera. */
  dir: Vec3;
}

/** Where a hand moved the camera, measured from the frame that the app would choose. So it fits a screen of another shape. */
export interface Look {
  dir: Vec3;
  /** Distance, as a part of the distance of the frame. */
  zoom: number;
  /** How far the target moved, in distances of the frame. */
  shift: Vec3;
}
const each = (f: (i: 0 | 1 | 2) => number): Vec3 => [f(0), f(1), f(2)];
/** Undefined when the camera is where the app put it. */
export function lookOf(now: Frame, goal: Frame): Look | undefined {
  const look = { dir: now.dir, zoom: now.distance / goal.distance, shift: each((i) => (now.target[i] - goal.target[i]) / goal.distance) };
  const moved = Math.max(Math.abs(look.zoom - 1), ...look.shift.map(Math.abs), ...each((i) => Math.abs(now.dir[i] - goal.dir[i])));
  return moved < 0.01 ? undefined : look;
}
export const frameOf = (look: Look, goal: Frame): Frame => ({ dir: look.dir, distance: goal.distance * look.zoom, target: each((i) => goal.target[i] + look.shift[i] * goal.distance) });

export const FOV = 42;
/** Unit vector from the target to the camera. */
export const VIEW_DIR: Vec3 = (() => {
  const v: Vec3 = [0.5, 0.78, 1.05]; // a little from the side, so two walls of each building show
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
})();
const TALL_DIR: Vec3 = (() => {
  const v: Vec3 = [1, 1.02, 0.5];
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
})();
const PAD = 1.08; // a little air around what we frame
const MIN_DISTANCE = 30;
/** Room over a building for what stands on its roof, and for the sign of the answer over that. */
const HEADROOM = 5;

/** Fractions of the view height that panels cover. */
export interface Cover {
  top: number;
  bottom: number;
}
const NO_COVER: Cover = { top: 0, bottom: 0 };

interface Box3 {
  min: Vec3;
  max: Vec3;
}

const heightOf = (city: CitySpec, keep: (b: CitySpec['buildings'][number]) => boolean) =>
  Math.max(0.5, ...city.buildings.filter(keep).flatMap((b) => b.units.map((u) => u.floors * FLOOR_H)));

/**
 * Fit a world box into a view of the given aspect (width / height). The right `insetRight` fraction of the
 * view is kept free for a side panel: the box fills the rest. A negative number is a panel on the left. `cover` does the same for panels at the top and bottom
 * of a phone. Pure.
 */
function fitBox(box: Box3, aspect: number, insetRight = 0, cover: Cover = NO_COVER, dir: Vec3 = VIEW_DIR): Frame {
  const tanV = Math.tan((FOV * Math.PI) / 360);
  const tanH = tanV * aspect;
  const usable = Math.max(0.2, 1 - Math.abs(insetRight)); // half-width of the free area, in NDC units
  const center: Vec3 = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2) as Vec3;
  // Camera basis: forward looks at the target.
  const f = dir.map((c) => -c) as Vec3;
  const rx = Math.hypot(f[0], f[2]);
  const right: Vec3 = [-f[2] / rx, 0, f[0] / rx];
  const up: Vec3 = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const high = Math.max(0.2, 1 - cover.top - cover.bottom); // half-height of the free band, in NDC units
  // Near corners look larger, so the middle of the box is not the middle of its picture. Keep each side apart, and
  // move the camera until both sides need the same distance.
  const need = { right: -Infinity, left: -Infinity, above: -Infinity, below: -Infinity };
  for (const x of [box.min[0], box.max[0]])
    for (const y of [box.min[1], box.max[1]])
      for (const z of [box.min[2], box.max[2]]) {
        const p: Vec3 = [x - center[0], y - center[1], z - center[2]];
        // A corner at depth d from the camera needs |side| <= d * tan * share. Depth is distance + dot(p, f).
        const q = dot(p, f);
        const u = dot(p, up) / tanV;
        const s = dot(p, right) / (tanH * usable);
        need.right = Math.max(need.right, s - q);
        need.left = Math.max(need.left, -s - q);
        need.above = Math.max(need.above, (u - (1 - 2 * cover.top) * q) / high);
        need.below = Math.max(need.below, (-u - (1 - 2 * cover.bottom) * q) / high);
      }
  const distance = Math.max(MIN_DISTANCE, Math.max(need.right + need.left, need.above + need.below) * 0.5 * PAD);
  const across = ((need.right - need.left) / 2) * tanH * usable;
  const upward = ((need.above - need.below) / 2) * high * tanV;
  // Shift the look-at point right, so the box sits in the free area, left of the panel.
  const shift = insetRight * distance * tanH + across;
  // Move the view down by `drop`, so the box sits in the free band. Then slide the look-at point along the view ray
  // back to the height of the box: the picture is the same, and the camera turns around the city, not around a point under it.
  const drop = (cover.bottom - cover.top) * distance * tanV - upward;
  const slide = (up[1] * drop) / f[1];
  return {
    target: [center[0] + right[0] * shift - up[0] * drop + f[0] * slide, center[1], center[2] + right[2] * shift - up[2] * drop + f[2] * slide],
    distance: distance + slide,
    dir
  };
}

/** The box around everything drawn, plus half a unit of margin. Falls back to the lot grid for an empty city. */
export function contentBox(city: CitySpec): Box3 {
  const boxes = boxesOf(city);
  if (!boxes.length) return { min: [-LOT / 2, 0, -LOT / 2], max: [(city.bounds.w - 0.5) * LOT, 0.5, (city.bounds.d - 0.5) * LOT] };
  const min: Vec3 = [Infinity, 0, Infinity];
  const max: Vec3 = [-Infinity, 0.5, -Infinity];
  for (const b of boxes)
    for (const i of [0, 1, 2] as const) {
      min[i] = Math.min(min[i], b.position[i] - b.scale[i] / 2 - 0.5);
      max[i] = Math.max(max[i], b.position[i] + b.scale[i] / 2 + 0.5);
    }
  min[1] = 0;
  max[1] += HEADROOM / 2; // from far away only the sign of the top answer shows, and it is small
  return { min, max };
}

/** Frame the whole city, so the drawn buildings fill the view. */
export function fitFrame(city: CitySpec, aspect: number, insetRight = 0, cover?: Cover): Frame {
  return fitBox(contentBox(city), aspect, insetRight, cover);
}

/** Camera goal for a selection: the whole city, one district, or one building. */
export function focusFrame(city: CitySpec, sel: Selection, aspect: number, insetRight = 0, cover?: Cover): Frame {
  const building = city.buildings.find((b) => b.questionId === sel.questionId);
  if (building) {
    const h = heightOf(city, (b) => b === building);
    return fitBox({ min: [(building.x - 0.4) * LOT, 0, (building.z - 0.4) * LOT], max: [(building.x + 0.4) * LOT, h + HEADROOM, (building.z + 0.4) * LOT] }, aspect, insetRight, cover);
  }
  const district = city.districts.find((d) => d.id === sel.districtId);
  if (district) {
    const h = heightOf(city, (b) => b.districtId === district.id);
    const count = city.buildings.filter((b) => b.districtId === district.id).length || 1; // a short row does not reach the last lot
    return fitBox({ min: [(district.x - 0.5) * LOT, 0, (district.z - 0.5) * LOT], max: [(district.x + Math.min(district.w, count) - 0.5) * LOT, h, (district.z + district.d - 0.5) * LOT] }, aspect, insetRight, cover);
  }
  // On a tall screen, look along the city, so that its long side runs up the screen.
  return aspect < 0.8 ? fitBox(contentBox(city), aspect, insetRight, cover, TALL_DIR) : fitFrame(city, aspect, insetRight, cover);
}

/** From straight above, like a map. A little tilt keeps "north" up. */
const TOP_DIR: Vec3 = [0, Math.cos(0.02), Math.sin(0.02)];
export const topFrame = (city: CitySpec, aspect: number, cover?: Cover): Frame => fitBox(contentBox(city), aspect, 0, cover, TOP_DIR);

/** Camera position for a frame. */
export const eyeOf = (f: Frame): Vec3 => [f.target[0] + f.dir[0] * f.distance, f.target[1] + f.dir[1] * f.distance, f.target[2] + f.dir[2] * f.distance];

/** The path of a film: once round the city, down over the roofs in the middle, and back up. `t` goes from 0 to 1. `tall` is the highest roof. */
export function flyover(whole: Frame, tall: number, t: number): { eye: Vec3; target: Vec3 } {
  const dip = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
  const angle = Math.atan2(whole.dir[0], whole.dir[2]) + 2 * Math.PI * t;
  const flat = Math.hypot(whole.dir[0], whole.dir[2]) * whole.distance;
  const r = flat * (1 - 0.42 * dip);
  const y = Math.max(tall + 5, whole.dir[1] * whole.distance * (1 - 0.6 * dip));
  return { eye: [whole.target[0] + Math.sin(angle) * r, y, whole.target[2] + Math.cos(angle) * r], target: [whole.target[0], tall * 0.3 * dip, whole.target[2]] };
}
