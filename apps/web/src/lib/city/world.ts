/**
 * Everything around the buildings: which blocks are built, park, or open land, and where trees, benches, and lamps stand.
 * Pure and deterministic: a place depends only on its block, so the same city always gets the same trees.
 * All of it is decoration. It never reads an answer, a count, or a floor (PLAN 7.2).
 */
import type { CitySpec } from '@form-city/city';
import type { Placed } from '../world/batch';
import type { ModelName } from '../world/catalog';
import { PARK_LAMP, lampSpots } from '../world/ground';
import { dressOutskirts, dry, planOutskirts, type Outskirts } from './outskirts';
import { PITCH, WALK, h2, roadCentre, type RGB } from '../world/units';

/** Block kinds, with the numbers that the ground shader reads. */
export const BUILT = 0;
export const PARK = 2;
export const OPEN = 3;

export interface BlockMap {
  /** Blocks on each side of the square map. */
  n: number;
  /** The first block of the map. One block of open land surrounds the city. */
  org: [number, number];
  kinds: Uint8Array;
  at(i: number, j: number): number;
}

export interface World {
  map: BlockMap;
  /** Trees, plants, lamps, benches, and the other things in the streets and parks. */
  props: Placed[];
  /** The light of each lamp. */
  lights: { x: number; y: number; z: number }[];
  /** River, roads, rails, and the lake around the city. */
  land: Outskirts;
}

/** A lot with a question is built. Every other lot inside the city is a park, and all the land outside is open. */
export function blockMap(city: CitySpec): BlockMap {
  const { w, d } = city.bounds;
  const n = Math.max(w, d) + 2;
  const kinds = new Uint8Array(n * n).fill(OPEN);
  const index = (i: number, j: number) => (j + 1) * n + i + 1;
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) kinds[index(i, j)] = PARK;
  for (const b of city.buildings) kinds[index(b.x, b.z)] = BUILT;
  return { n, org: [-1, -1], kinds, at: (i, j) => (i < -1 || j < -1 || i >= n - 1 || j >= n - 1 ? OPEN : kinds[index(i, j)]) };
}

/** Is there a road between two blocks that touch? Two green blocks run into each other with no road, as the ground draws it. */
const road = (a: number, b: number) => a === BUILT || b === BUILT;
export const avenueOpen = (m: BlockMap, i: number, z: number) => road(m.at(i, Math.round(z / PITCH)), m.at(i + 1, Math.round(z / PITCH)));
export const streetOpen = (m: BlockMap, j: number, x: number) => road(m.at(Math.round(x / PITCH), j), m.at(Math.round(x / PITCH), j + 1));

const EDGE = 6; // blocks of open land around the city that have trees
const TREES: ModelName[] = ['tree.broadleaf', 'tree.round', 'tree.oak', 'tree.pine', 'tree.birch', 'tree.cypress', 'tree.broadleaf', 'tree.pine'];
/** Greens from yellow to blue, all a little muted, so the buildings carry the strong colours. */
const green = (t: number, model: ModelName, autumn = false): RGB => {
  // In autumn, trees that lose their leaves turn yellow, orange, or red. Needles stay green.
  if (autumn && model !== 'tree.pine' && model !== 'tree.cypress' && model !== 'tree.palm') return t < 0.35 ? [0.72, 0.5 + 0.1 * t, 0.12] : t < 0.75 ? [0.74, 0.26 + 0.18 * t, 0.07] : [0.56, 0.13, 0.07];
  const deep = model === 'tree.pine' || model === 'tree.cypress';
  return deep ? [0.13 + 0.06 * t, 0.24 + 0.07 * t, 0.13 + 0.03 * t] : [0.27 + 0.14 * t, 0.4 + 0.08 * t, 0.13 + 0.05 * (1 - t)];
};

export type Density = 'off' | 'low' | 'normal';

/** The things of one park block: lamps, a fountain, benches, flower beds, and animals. */
function dressPark(i: number, j: number, flowers: boolean, props: Placed[], lights: World['lights']) {
  const [bx, bz] = [i * PITCH, j * PITCH];
  for (const [dx, dz] of PARK_LAMP) {
    props.push({ model: 'lamp.park', x: bx + dx, z: bz + dz });
    lights.push({ x: bx + dx, y: 2.25, z: bz + dz });
  }
  props.push({ model: 'fountain', x: bx, z: bz, s: 1.15 });
  for (const [dx, dz, ry] of [[4.6, 2.1, Math.PI], [-4.6, -2.1, 0], [2.1, -4.6, -Math.PI / 2], [-2.1, 4.6, Math.PI / 2]] as const) props.push({ model: 'bench', x: bx + dx, z: bz + dz, ry, s: 1.15 });
  if (flowers) for (const [dx, dz, ry] of [[6.4, -1.9, 0], [-6.4, 1.9, 0], [1.9, 6.4, Math.PI / 2], [-1.9, -6.4, Math.PI / 2]] as const) props.push({ model: 'flowerbed', x: bx + dx, z: bz + dz, ry });
  // Pigeons round the fountain, a dog by a bench, and now and then a cat.
  for (let k = 0; k < 7; k++) props.push({ model: 'pigeon', x: bx + Math.cos(h2(i, j, 300 + k) * 6.3) * (2.5 + h2(i, j, 310 + k) * 1.6), z: bz + Math.sin(h2(i, j, 300 + k) * 6.3) * (2.5 + h2(i, j, 310 + k) * 1.6), ry: h2(i, j, 320 + k) * 6.3 });
  const fur: RGB[] = [[0.62, 0.45, 0.28], [0.2, 0.18, 0.17], [0.85, 0.78, 0.66], [0.45, 0.3, 0.2]];
  props.push({ model: 'dog', x: bx + 5.6, z: bz + 1.6, ry: h2(i, j, 330) * 6.3, tint: fur[Math.floor(h2(i, j, 331) * 4)] });
  if (h2(i, j, 332) < 0.6) props.push({ model: 'cat', x: bx - 3.7, z: bz - 1.9, ry: h2(i, j, 333) * 6.3, tint: fur[Math.floor(h2(i, j, 334) * 4)] });
  props.push({ model: 'bin', x: bx + 5.8, z: bz + 1.8 }, { model: 'sign.way', x: bx - 2.4, z: bz - 2.4, s: 1.2, ry: 0.6 });
}

/** One plant on green land: mostly trees, then bushes, grass, flowers, and rocks. `t` is its number in the block. */
function plant(i: number, j: number, t: number, x: number, z: number, park: boolean, autumn: boolean): Placed {
  const pick = h2(i, j, 500 + t);
  const tone = h2(i, j, 103 + t * 4);
  if (pick < 0.68) {
    const model = TREES[Math.floor((pick / 0.68) * TREES.length)];
    return { model, x, z, ry: tone * 6.3, s: 0.95 + h2(i, j, 102 + t * 4) * 0.7, tint: green(tone, model, autumn) };
  }
  if (pick < 0.86) return { model: 'bush', x, z, ry: tone * 6.3, s: 0.9 + tone * 0.8, tint: green(tone, 'bush', autumn) };
  if (pick < 0.92 || park) return { model: 'grass', x, z, s: 1.2 + tone };
  if (pick < 0.97) return { model: 'flowers', x, z, ry: tone * 6.3, s: 1.2 + tone * 0.6 };
  return { model: 'rock', x, z, ry: tone * 6.3, s: 0.6 + tone * 1.3 };
}

/** What stands at one place along a street. Often nothing. */
function streetThing(pick: number, tone: number, trees: number, x: number, z: number, ry: number, autumn: boolean): Placed | null {
  if (pick < 0.55 * trees) return { model: 'tree.round', x, z, ry: tone * 6, s: 0.62 + tone * 0.16, tint: green(tone, 'tree.round', autumn) };
  if (pick < 0.62) return { model: 'bench', x, z, ry };
  if (pick < 0.68) return { model: 'planter', x, z };
  if (pick < 0.73) return { model: 'bin', x, z };
  if (pick < 0.77) return { model: 'hydrant', x, z };
  if (pick < 0.81) return { model: 'postbox', x, z, ry };
  if (pick < 0.85) return { model: 'bus.shelter', x, z, ry: ry + Math.PI, s: 0.95, tint: [0.3, 0.42, 0.55] };
  return null;
}

/** Bollards at each site, and the lights of each crossing. */
function corners(city: CitySpec, map: BlockMap): Placed[] {
  const { w, d } = city.bounds;
  const props: Placed[] = [];
  // Bollards keep cars off the corners of each site.
  for (const b of city.buildings)
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) for (const [dx, dz] of [[12.4, 10.9], [10.9, 12.4]] as const) props.push({ model: 'bollard', x: b.x * PITCH + sx * dx, z: b.z * PITCH + sz * dz });
  // A traffic light on two corners of each crossing that has roads both ways.
  for (let j = -1; j < d; j++)
    for (let i = -1; i < w; i++) {
      const [x, z] = [roadCentre(i), roadCentre(j)];
      const near = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].filter(([a, b]) => map.at(a, b) === BUILT).length;
      if (near < 2) continue;
      props.push({ model: 'traffic.light', x: x - 3.8, z: z + 3.8, ry: 0 }, { model: 'traffic.light', x: x + 3.8, z: z - 3.8, ry: Math.PI });
    }
  return props;
}

export function planWorld(city: CitySpec, density: Density = 'normal', autumn = false): World {
  const map = blockMap(city);
  const { w, d } = city.bounds;
  const props: Placed[] = [];
  const lights: World['lights'] = [];
  const land = planOutskirts(city);
  const { lake } = land;
  if (w === 0) return { map, props, lights, land };
  props.push(...dressOutskirts(land));
  const some = density === 'normal' ? 1 : density === 'low' ? 0.45 : 0;

  for (let j = -EDGE; j < d + EDGE; j++) {
    for (let i = -EDGE; i < w + EDGE + 3; i++) {
      const kind = map.at(i, j);
      if (kind === BUILT) continue;
      const [bx, bz] = [i * PITCH, j * PITCH];
      const reach = PITCH / 2 - WALK - 1.4;
      if (kind === PARK) {
        dressPark(i, j, some > 0, props, lights);
      }
      // Trees thin out with distance from the city. They stand in loose groups, not in a pattern.
      const away = Math.max(-i, i - (w - 1), -j, j - (d - 1), 0);
      const count = Math.round((kind === PARK ? 26 : 26 / (0.7 + away * 0.55)) * some);
      const [gx, gz] = [(h2(i, j, 20) - 0.5) * reach, (h2(i, j, 21) - 0.5) * reach];
      for (let t = 0; t < count; t++) {
        const loose = kind === PARK || h2(i, j, 700 + t) < 0.45 ? 1 : 0.42;
        const px = (h2(i, j, 100 + t * 4) * 2 - 1) * reach * loose + (loose < 1 ? gx : 0);
        const pz = (h2(i, j, 101 + t * 4) * 2 - 1) * reach * loose + (loose < 1 ? gz : 0);
        // Clear of the paths, the round plaza, the benches, and the lake.
        if (kind === PARK && (Math.abs(px) < 3.4 || Math.abs(pz) < 3.4 || Math.hypot(px, pz) < 7)) continue;
        if (!dry(land, bx + px, bz + pz)) continue;
        props.push(plant(i, j, t, bx + px, bz + pz, kind === PARK, autumn));
      }
    }
  }
  // Palms and reeds round the lake.
  if (some)
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2 + h2(k, 1, 30) * 0.1;
      const palm = h2(k, 2, 31) < 0.35;
      const off = palm ? 4 + h2(k, 3, 32) * 4 : 0.6;
      const [x, z] = [lake.x + Math.cos(a) * (lake.r + off), lake.z + (Math.sin(a) * (lake.r + off)) / 1.15];
      props.push(palm ? { model: 'tree.palm', x, z, ry: a * 3, s: 1.1 + h2(k, 4, 33) * 0.5, tint: [0.34, 0.45, 0.17] } : { model: 'reeds', x, z, s: 1.4 });
    }

  // Along the streets: small trees, so that a building with one floor still shows, and things that streets have.
  const crossing = (v: number) => Math.abs((((v % PITCH) + PITCH) % PITCH) - PITCH / 2) < WALK + 1.4;
  const GAP = 7;
  const row = (alongZ: boolean, line: number, from: number, to: number, open: (v: number) => boolean) => {
    for (let k = Math.floor(from / GAP); k * GAP < to; k++) {
      const v = k * GAP + 3.5;
      if (crossing(v) || !open(v)) continue;
      for (const side of [-1, 1]) {
        const salt = (alongZ ? 40 : 50) + (side > 0 ? 1 : 0);
        const off = roadCentre(line) + side * 4;
        const [x, z] = alongZ ? [off, v] : [v, off];
        const ry = alongZ ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI;
        const pick = h2(line, k, salt);
        const tone = h2(line, k, salt + 8);
        // The board of a question needs a free view from the south.
        const board = !alongZ && side < 0 && Math.abs(v - Math.round(v / PITCH) * PITCH) < 5;
        if (board) continue;
        // Nothing stands in the way of a path that comes out of a park.
        const block = roadCentre(line) + side * PITCH / 2;
        const beside = alongZ ? map.at(Math.round(block / PITCH), Math.round(v / PITCH)) : map.at(Math.round(v / PITCH), Math.round(block / PITCH));
        if (beside === PARK && Math.abs(v - Math.round(v / PITCH) * PITCH) < 3.4) continue;
        const thing = streetThing(pick, tone, some, x, z, ry, autumn);
        if (thing) props.push(thing);
      }
    }
  };
  for (let i = -1; i < w; i++) row(true, i, -PITCH / 2, (d - 0.5) * PITCH, (z) => avenueOpen(map, i, z));
  for (let j = -1; j < d; j++) row(false, j, -PITCH / 2, (w - 0.5) * PITCH, (x) => streetOpen(map, j, x));

  for (const l of lampSpots({ i0: -1, i1: w, j0: -1, j1: d }, (i, z) => avenueOpen(map, i, z), (j, x) => streetOpen(map, j, x))) {
    props.push({ model: 'lamp', x: l.x, z: l.z, ry: Math.atan2(-l.az, l.ax) });
    lights.push({ x: l.x + l.ax * 0.75, y: 3.3, z: l.z + l.az * 0.75 });
  }
  for (const l of land.lamps) {
    props.push({ model: 'lamp', x: l.x, z: l.z, ry: Math.atan2(-l.az, l.ax) });
    lights.push({ x: l.x + l.ax * 0.75, y: 3.3, z: l.z + l.az * 0.75 });
  }
  props.push(...corners(city, map));
  return { map, props, lights, land };
}
