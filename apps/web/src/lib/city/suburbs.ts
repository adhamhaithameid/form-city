/**
 * What stands outside the city, and the roads that lead there: a village, public buildings, farms, and industry. Pure and
 * deterministic: it reads the size of the city, and never an answer. All of it is decoration (ADR-0015), so it stands
 * outside the blocks, behind roads and grass, and no answer can be read from it.
 */
import type { Placed } from '../world/batch';
import type { ModelName } from '../world/catalog';
import { ROAD, h2, type RGB } from '../world/units';

/** A strip of ground from one point to another, `half` wide to each side of its middle. */
export interface Way {
  kind: 'wood' | 'meadow' | 'lawn' | 'yard' | 'drive' | 'lane' | 'road';
  a: readonly [number, number];
  b: readonly [number, number];
  half: number;
}
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Suburbs {
  /** The road to the south, along x, and where it meets the road that comes from the city. */
  south: { z: number; spur: number };
  ways: Way[];
  props: Placed[];
  /** Ground that is taken: no tree stands there. */
  taken: Rect[];
  /** Lamps along the southern roads. */
  lamps: { x: number; z: number; ax: number; az: number }[];
  /** Hubs of the wind turbines and of the old mill: their sails turn. */
  spinning: Placed[];
}

/** One lot: what stands on it, its width and depth, and what its ground is. */
interface Lot {
  model: ModelName;
  w: number;
  d: number;
  ground?: 'lawn' | 'yard';
  /** Half the width of the way from the road to the door. */
  drive?: number;
  extra?: (Placed & { model: ModelName })[];
}
const home = (model: ModelName, w: number, d = 5.4): Lot => ({ model, w, d, ground: 'lawn', drive: 0.42 });
const big = (model: ModelName, w: number, d: number, extra: Lot['extra'] = []): Lot => ({ model, w, d, ground: 'yard', drive: 1.5, extra });

/** Walls of the houses: cream, pink, blue, sage, ochre, grey. All are pale, so the towers of the city keep the strong colours. */
const WALLS: RGB[] = [[0.86, 0.8, 0.68], [0.84, 0.72, 0.65], [0.68, 0.76, 0.8], [0.72, 0.77, 0.66], [0.85, 0.74, 0.52], [0.8, 0.79, 0.76]];
const CARS: [ModelName, RGB][] = [['car.sedan', [0.75, 0.2, 0.16]], ['car.suv', [0.85, 0.86, 0.87]], ['car.sedan', [0.2, 0.34, 0.5]], ['car.van', [0.4, 0.46, 0.42]]];

const LISTS: Record<'near' | 'far' | 'lane' | 'north', { east: Lot[]; west: Lot[] }> = {
  // Between the tram and the southern road: low houses, so nothing hides the city.
  near: {
    east: [home('shop', 5), home('house.cottage', 5), home('house.family', 6.4), home('house.terrace', 6.6), { ...home('school', 11, 7), drive: 1 }, home('house.modern', 5.6), home('house.cottage', 5), home('fire.station', 8), home('house.family', 6.4), home('house.cabin', 5), home('house.cottage', 5)],
    west: [home('house.family', 6.4), home('house.cottage', 5), home('house.modern', 5.6), home('house.terrace', 6.6), home('house.cabin', 5), home('house.tiny', 3.6), home('house.cottage', 5)]
  },
  far: {
    east: [home('house.modern', 5.6), home('church', 6, 8), home('house.cottage', 5), big('supermarket', 10, 9), home('house.flats', 7.4), big('hospital', 12, 8), home('mosque', 7, 7), { ...big('stadium', 17, 13), ground: 'lawn' }, big('warehouse', 11, 8), big('factory', 14, 8)],
    west: [home('house.cottage', 5), home('house.terrace', 6.6), home('house.tiny', 3.6), home('house.family', 6.4), home('mill', 5, 5), { ...home('barn', 6, 8), extra: [{ model: 'silo', x: 4.4, z: -1.2 }] }]
  },
  // The second street of the village.
  lane: {
    east: [home('house.cottage', 5), home('house.tiny', 3.6), home('house.family', 6.4), home('house.modern', 5.6), home('house.terrace', 6.6), home('house.cabin', 5)],
    west: [home('house.family', 6.4), home('house.cottage', 5), home('house.flats', 7.4), home('house.cabin', 5), home('house.cottage', 5), home('house.tiny', 3.6)]
  },
  // Along the country road to the north: work and energy.
  north: { east: [big('data.center', 22, 12), big('warehouse', 11, 8), big('factory', 14, 8)], west: [big('fuel.station', 9, 7), big('warehouse', 11, 8)] }
};

/**
 * `free` says if a point is clear of water, rails, and the roads that were there before. `north.from` is the part of the
 * country road that its own works site takes.
 */
export function planSuburbs(o: { north: { z: number; spur: number; works: Rect }; cityEdge: { south: number; north: number }; tramZ: number; spur: number; free: (x: number, z: number) => boolean; bridge: (z: number) => number; railZ: number }): Suburbs {
  const z = o.tramZ + 19;
  const lane = z + 27;
  const reach = 46; // the second street goes this far to each side
  const ways: Way[] = [];
  const props: Placed[] = [];
  const taken: Rect[] = [];
  const lamps: Suburbs['lamps'] = [];
  const spinning: Placed[] = [];
  const over = (r: Rect) => taken.some((t) => r.x0 < t.x1 && r.x1 > t.x0 && r.z0 < t.z1 && r.z1 > t.z0);
  const clear = (r: Rect) => {
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (!o.free(r.x0 + ((r.x1 - r.x0) * i) / 4, r.z0 + ((r.z1 - r.z0) * j) / 4)) return false;
    return !over(r);
  };

  // ── Roads ──
  const FAR = 640;
  ways.push({ kind: 'road', a: [-FAR, z], b: [FAR, z], half: ROAD }, { kind: 'road', a: [o.spur, o.cityEdge.south + ROAD], b: [o.spur, z], half: ROAD });
  ways.push({ kind: 'lane', a: [o.spur, z], b: [o.spur, lane], half: 2.1 }, { kind: 'lane', a: [o.spur - reach, lane], b: [o.spur + reach, lane], half: 2.1 });
  taken.push({ x0: -FAR, x1: FAR, z0: z - ROAD - 1.4, z1: z + ROAD + 1.4 }, { x0: o.spur - ROAD - 1.4, x1: o.spur + ROAD + 1.4, z0: o.cityEdge.south, z1: z }, { x0: o.spur - 3.4, x1: o.spur + 3.4, z0: z, z1: lane + 3 }, { x0: o.spur - reach - 3, x1: o.spur + reach + 3, z0: lane - 3.2, z1: lane + 3.2 });
  const cross = o.bridge(z);
  props.push({ model: 'bridge.road', x: cross, z, tint: [0.42, 0.36, 0.3] });
  props.push({ model: 'sign.stop', x: o.spur - 4, z: z - 5.2, ry: Math.PI }, { model: 'sign.way', x: o.spur + 5, z: z - 5.4, s: 1.3, ry: Math.PI }, { model: 'sign.stop', x: o.spur + 3, z: z + 5, ry: 0 });

  // ── Lots: from the crossing outwards, one after the other, and past everything that is in the way. ──
  let seed = 0;
  /** `side` is -1 for the north side of the street. The front of each building looks at the street. */
  const settle = (street: number, edge: number, side: 1 | -1, dir: 1 | -1, from: number, to: number, list: Lot[]) => {
    let x = from;
    for (const lot of list) {
      seed++;
      const at = (mid: number): Rect => { const near = street + side * (edge + 1.6); const far = near + side * lot.d; return { x0: mid - lot.w / 2, x1: mid + lot.w / 2, z0: Math.min(near, far), z1: Math.max(near, far) }; };
      let mid = x + (dir * lot.w) / 2;
      while (Math.abs(mid - from) < to && !clear(at(mid))) mid += dir * 3;
      if (Math.abs(mid - from) >= to) continue;
      const r = at(mid);
      taken.push(r);
      const ry = side < 0 ? 0 : Math.PI;
      const back = side * (edge + 1.6 + lot.d * (lot.ground === 'yard' ? 0.5 : 0.56));
      const place = { x: mid, z: street + back };
      props.push({ model: lot.model, ...place, ry, tint: WALLS[Math.floor(h2(seed, 3, 900) * WALLS.length)] });
      for (const e of lot.extra ?? []) props.push({ ...e, x: mid + e.x * -side, z: place.z + e.z * -side, ry });
      ways.push({ kind: lot.ground ?? 'lawn', a: [mid, r.z0], b: [mid, r.z1], half: lot.w / 2 }, { kind: 'drive', a: [mid, street + side * (edge - 0.3)], b: [mid, street + back - side * 0.5], half: lot.drive ?? 0.42 });
      if (lot.model === 'mill') spinning.push({ model: 'mill.sails', x: mid, y: 4.45, z: place.z - side * 1.14, ry });
      // Now and then, a car stands beside a house.
      if (lot.ground === 'lawn' && lot.w > 5 && h2(seed, 5, 901) < 0.6) {
        const [model, tint] = CARS[Math.floor(h2(seed, 6, 902) * CARS.length)];
        props.push({ model, x: mid + lot.w * 0.38, z: street + side * (edge + 3.2), ry: h2(seed, 7) < 0.5 ? 0 : Math.PI, tint });
      }
      x = mid + dir * (lot.w / 2 + 1.1 + h2(seed, 8, 903) * 1.6);
    }
  };
  const beside = ROAD + 2.4;
  for (const [dir, key] of [[1, 'east'], [-1, 'west']] as const) {
    settle(z, ROAD, -1, dir, o.spur + dir * beside, 260, LISTS.near[key]);
    settle(z, ROAD, 1, dir, o.spur + dir * beside, 300, LISTS.far[key]);
    settle(lane, 2.1, dir, 1, o.spur + 3.6, reach - 6, LISTS.lane.east.slice(dir > 0 ? 0 : 3).concat(LISTS.lane.east.slice(0, dir > 0 ? 0 : 3)));
    settle(lane, 2.1, dir, -1, o.spur - 3.6, reach - 6, LISTS.lane.west.slice(dir > 0 ? 0 : 3).concat(LISTS.lane.west.slice(0, dir > 0 ? 0 : 3)));
  }
  taken.push(o.north.works);
  settle(o.north.z, ROAD, 1, 1, o.north.spur + beside, 330, LISTS.north.east);
  settle(o.north.z, ROAD, 1, -1, o.north.spur - beside, 120, LISTS.north.west);

  // ── The open land: wind, sun, power, and radio. ──
  const wind = o.railZ - 34;
  for (let i = 0; i < 6; i++) {
    const [x, tz] = [cross + 20 + i * 34 + h2(i, 1, 910) * 10, wind - h2(i, 2, 910) * 26];
    props.push({ model: 'turbine.mast', x, z: tz });
    spinning.push({ model: 'turbine.rotor', x, y: 14.18, z: tz + 0.72 });
  }
  for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) props.push({ model: 'solar.row', x: cross - 34 - i * 6.6, z: z - 10 - row * 3 });
  taken.push({ x0: cross - 66, x1: cross - 30, z0: z - 21, z1: z - 8 });
  for (let i = -6; i < 9; i++) props.push({ model: 'pylon', x: cross + i * 32 + 8, z: o.railZ - 14 });
  props.push({ model: 'radio.mast', x: o.spur + 62, z: lane + 24 }, { model: 'water.tower', x: o.spur - 58, z: lane + 14, tint: [0.7, 0.74, 0.76] }, { model: 'greenhouse', x: cross + 14, z: z + 26 }, { model: 'greenhouse', x: cross + 18, z: z + 26 }, { model: 'greenhouse', x: cross + 22, z: z + 26 });
  taken.push({ x0: cross + 11, x1: cross + 25, z0: z + 21, z1: z + 31 }, { x0: o.spur + 59, x1: o.spur + 66, z0: lane + 21, z1: lane + 27 }, { x0: o.spur - 61, x1: o.spur - 55, z0: lane + 11, z1: lane + 17 });

  // Lamps on the road from the city, through the village, and on the second street.
  for (let x = o.spur - 63; x < o.spur + 78; x += 14) if (Math.abs(x - o.spur) > 5 && Math.abs(x - cross) > 24) lamps.push({ x, z: z - ROAD - 0.9, ax: 0, az: 1 });
  for (let x = o.spur - reach + 5; x < o.spur + reach; x += 14) if (Math.abs(x - o.spur) > 5) lamps.push({ x, z: lane - 2.7, ax: 0, az: 1 });
  return { south: { z, spur: o.spur }, ways, props, taken, lamps, spinning };
}
