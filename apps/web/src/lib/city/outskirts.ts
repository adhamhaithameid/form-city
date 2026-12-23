/**
 * The land around the city: a river to the west, a country road and a railway to the north, a tram line in front, and the
 * lake to the east. Pure and deterministic: it reads only the size of the city, never an answer. All of it is decoration.
 */
import type { CitySpec } from '@form-city/city';
import type { Placed } from '../world/batch';
import { planSuburbs, type Rect, type Suburbs } from './suburbs';
import { LANE, PITCH, ROAD, h2, roadCentre, type RGB } from '../world/units';

export interface Outskirts extends Suburbs {
  lake: { x: number; z: number; r: number };
  /** The river runs along z. Its middle at z is `riverAt`. */
  river: { x: number; half: number };
  /** The country road runs along x. A side road joins it to the city at `spur`. */
  road: { z: number; spur: number };
  /** The railway runs along x on a bank. Trains stop at `halt`. */
  rail: { z: number; halt: number };
  /** The tram runs along x in front of the city, from one end to the other, and stops at each district. */
  tram: { z: number; x0: number; x1: number; stops: number[] };
}
/** The middle of the river moves from side to side. The ground shader has the same formula. */
export const BEND = [9, 0.021, 4, 0.053] as const;
export const riverAt = (r: Outskirts['river'], z: number) => r.x + BEND[0] * Math.sin(z * BEND[1] + 1) + BEND[2] * Math.sin(z * BEND[3]);

/** How far the road, the rails, and their traffic go. The haze hides the ends. */
export const FAR = 640;
export const BANK = 1.2; // height of the railway over the land
const HUMP = 1.35; // the road rises this much to cross the river
const RAMP = 13;

export function planOutskirts(city: CitySpec): Outskirts {
  const { w, d } = city.bounds;
  const r = 30 + Math.min(30, (w + d) * 2);
  const lake = { x: (w - 0.5) * PITCH + r + 26, z: ((d - 1) / 2 - 0.4) * PITCH, r };
  const river = { x: -PITCH / 2 - 44, half: 7.5 };
  const north = Math.min(-PITCH * 1.45, lake.z - r * 1.04 - 9);
  const first = city.buildings.reduce<{ x: number; z: number } | undefined>((a, b) => (!a || b.z < a.z || (b.z === a.z && b.x < a.x) ? b : a), undefined);
  const spur = roadCentre(first?.x ?? 0);
  const stops = city.districts.map((s) => (s.x + (s.w - 1) / 2) * PITCH);
  const tram = { z: (d - 0.5) * PITCH + 10.4, x0: -PITCH / 2 - 10, x1: (w - 0.5) * PITCH + 10, stops };
  const rail = { z: north - 15, halt: spur };
  // The road to the south leaves from the last row of the city, beside its first building.
  const last = city.buildings.reduce<{ x: number; z: number } | undefined>((a, b) => (!a || b.z > a.z || (b.z === a.z && b.x < a.x) ? b : a), undefined);
  const land = { lake, river, road: { z: north, spur }, rail, tram, taken: [] as Rect[] };
  const works = { x0: spur + 5, x1: spur + 38, z0: north, z1: north + 19 };
  const suburbs = planSuburbs({
    north: { z: north, spur, works }, cityEdge: { south: ((last?.z ?? 0) + 0.5) * PITCH, north: -PITCH / 2 }, tramZ: tram.z, spur: roadCentre(last?.x ?? 0), railZ: rail.z,
    free: (x, z) => dry(land, x, z, 0) && !(x > -PITCH / 2 - 6 && x < (w - 0.5) * PITCH + 6 && z > -PITCH / 2 - 6 && z < (d - 0.5) * PITCH + 6),
    bridge: (z) => riverAt(river, z)
  });
  return { ...land, ...suburbs };
}

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Height of a road at x: flat, and up over the bridge. `z` is the middle of the road. */
export const roadHeight = (o: Pick<Outskirts, 'river' | 'road'>, x: number, z = o.road.z) => HUMP * smooth((o.river.half + 2 + RAMP - Math.abs(x - riverAt(o.river, z))) / RAMP);

/** Is this place free of water, road, rails, and tram? Trees and people ask before they stand there. */
export function dry(o: Pick<Outskirts, 'lake' | 'river' | 'road' | 'rail' | 'tram' | 'taken'>, x: number, z: number, margin = 2): boolean {
  if (Math.hypot(x - o.lake.x, (z - o.lake.z) * 1.15) < o.lake.r + 2 + margin) return false;
  if (Math.abs(x - riverAt(o.river, z)) < o.river.half + 1 + margin) return false;
  if (Math.abs(z - o.road.z) < ROAD + 1.4 + margin) return false;
  if (Math.abs(z - o.rail.z) < 4 + margin) return false;
  if (Math.abs(x - o.road.spur) < ROAD + 1.4 + margin && z < -PITCH / 2 + 5 && z > o.road.z) return false;
  if (Math.abs(z - o.tram.z) < 1.8 + margin && x > o.tram.x0 - 6 && x < o.tram.x1 + 6) return false;
  if (o.taken.some((r) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin)) return false;
  if (Math.abs(x - o.road.spur - 24) < 14 && Math.abs(z - o.road.z - 11) < 4 + margin) return false;
  return !(Math.abs(x - o.rail.halt) < 14 && Math.abs(z - o.rail.z) < 8);
}

/** The things that stand still: bridges, rails, masts, stops, a pier, and the lighthouse. `far` is false when there is no density. */
export function dressOutskirts(o: Outskirts): Placed[] {
  const out: Placed[] = [];
  const roadX = riverAt(o.river, o.road.z);
  const railX = riverAt(o.river, o.rail.z);
  out.push({ model: 'bridge.road', x: roadX, z: o.road.z, tint: [0.36, 0.5, 0.47] }, { model: 'bridge.rail', x: railX, y: BANK, z: o.rail.z, tint: [0.45, 0.24, 0.2] });
  // The foot bridge lies where the first street of the city meets the river.
  const footZ = roadCentre(0) - 8;
  out.push({ model: 'bridge.foot', x: riverAt(o.river, footZ), z: footZ });

  // Rails: sleepers near the city, a plain strip far away. The bridge brings its own.
  const gap = 12;
  const near = 200;
  const track = (from: number, to: number) => {
    for (let x = from; x < to - 0.1; x += 8) if (Math.abs(x + 4 - railX) > gap + 2) out.push({ model: 'rail.bank', x: x + 4, z: o.rail.z, ry: Math.PI / 2 });
  };
  const start = railX + gap - 0.4;
  track(start, start + near);
  track(railX - gap + 0.4 - 72, railX - gap + 0.4);
  for (const [a, b] of [[-FAR, railX - gap + 0.4 - 72], [start + near, FAR]]) out.push({ model: 'rail.strip', x: (a + b) / 2, z: o.rail.z, ry: Math.PI / 2, s: [1, 1, (b - a) / 8] });
  for (let x = railX - 72; x < start + near; x += 24) if (Math.abs(x - railX) > gap) out.push({ model: 'rail.mast', x, y: BANK, z: o.rail.z - 1.6 });
  // The halt: a platform on the city side, with a path from the road.
  for (const k of [-1, 0, 1]) out.push({ model: 'platform', x: o.rail.halt + k * 5.6, y: BANK + 0.02, z: o.rail.z + 1.5, tint: [0.32, 0.45, 0.5] }, { model: 'platform.base', x: o.rail.halt + k * 5.6, z: o.rail.z + 1.5 });
  out.push({ model: 'steps', x: o.rail.halt + 9.4, y: 0, z: o.rail.z + 1.5, ry: Math.PI / 2, s: [1.4, 3.1, 1.5] }, { model: 'clock', x: o.rail.halt - 9.6, z: o.rail.z + 4.4, s: 0.9, tint: [0.35, 0.45, 0.5] });

  // The tram line, its wire, and the stops.
  for (let x = o.tram.x0; x < o.tram.x1 - 0.1; x += 8) out.push({ model: 'tram.track', x: x + 4, z: o.tram.z, ry: Math.PI / 2 });
  for (let x = o.tram.x0; x <= o.tram.x1; x += 16) if (Math.abs(x - o.south.spur) > ROAD + 0.4) out.push({ model: 'tram.mast', x, z: o.tram.z + 1.35 });
  for (const s of o.tram.stops) for (const k of [0, 1]) out.push({ model: 'tram.stop', x: s + k * 3.2 - 1.6, z: o.tram.z + 1.6, ry: Math.PI, tint: [0.28, 0.42, 0.5] });

  // Signs where the side road meets the country road.
  out.push({ model: 'sign.stop', x: o.road.spur - 4, z: o.road.z + 5.2, ry: 0 }, { model: 'sign.way', x: o.road.spur + 5, z: o.road.z + 5.4, s: 1.3, ry: 0.4 });

  // A works site beside the country road: diggers level the ground for the next street.
  const site = { x: o.road.spur + 26, z: o.road.z + 11 };
  out.push({ model: 'excavator', x: site.x, z: site.z, ry: 2.2 }, { model: 'truck.dump', x: site.x - 5.4, z: site.z + 0.6, ry: 1.7 }, { model: 'soil', x: site.x + 3.1, z: site.z - 0.6, s: 1.6 }, { model: 'soil', x: site.x + 5.4, z: site.z + 0.9 }, { model: 'containers', x: site.x - 9.6, z: site.z + 0.8, ry: 0.3 }, ...[-2, -1, 0, 1, 2].map((k): Placed => ({ model: 'cone', x: site.x + k * 3.4 - 1, z: site.z - 3.6 })));

  // The lake: a pier with rowing boats on the city side, a lighthouse on the far side.
  const { lake } = o;
  out.push({ model: 'pier', x: lake.x - lake.r * 0.99, z: lake.z + 6, ry: Math.PI / 2 });
  for (const [k, c] of [[0, [0.72, 0.24, 0.2]], [1, [0.2, 0.42, 0.55]], [2, [0.86, 0.66, 0.26]]] as [number, RGB][]) out.push({ model: 'rowboat', x: lake.x - lake.r * 0.99 + 3 + k * 2.1, y: 0.02, z: lake.z + 7.7 + h2(k, 1) * 0.3, ry: 0.15 - h2(k, 2) * 0.4, tint: c });
  const a = -0.9;
  out.push({ model: 'lighthouse', x: lake.x + Math.cos(a) * (lake.r + 3), z: lake.z + (Math.sin(a) * (lake.r + 3)) / 1.15 });
  out.push(...o.props);
  return out;
}

// ── What moves out there. All of it is a function of the clock, so nothing can drift or touch. ──

/** A place that goes from `a` to `b` in `time` seconds, slow at both ends. */
const ease = (a: number, b: number, t: number) => a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t))));

/** The tram goes from stop to stop, waits, and comes back. It has a cab at each end, so it never turns. */
export function tramAt(o: Outskirts, clock: number): number {
  const points = [o.tram.x0 + 5, ...o.tram.stops.filter((s) => s > o.tram.x0 + 8 && s < o.tram.x1 - 8), o.tram.x1 - 5];
  const way = [...points, ...points.slice(1, -1).reverse()];
  const WAIT = 5;
  const legs = way.map((p, i) => { const q = way[(i + 1) % way.length]; return { p, q, run: 2.5 + Math.abs(q - p) / 6 }; });
  let t = clock % legs.reduce((n, l) => n + l.run + WAIT, 0);
  for (const l of legs) {
    if (t < WAIT) return l.p;
    t -= WAIT;
    if (t < l.run) return ease(l.p, l.q, t / l.run);
    t -= l.run;
  }
  return points[0];
}

/** The train comes out of the haze, stops at the halt, and leaves on the other side. */
export function trainAt(o: Outskirts, clock: number): number {
  const RUN = 46;
  const WAIT = 9;
  const PAUSE = 12;
  const t = (clock + 30) % (2 * RUN + WAIT + PAUSE);
  if (t < RUN) return o.rail.halt - (FAR + o.rail.halt) * (1 - t / RUN) ** 2;
  if (t < RUN + WAIT) return o.rail.halt;
  if (t < 2 * RUN + WAIT) return o.rail.halt + (FAR - o.rail.halt) * ((t - RUN - WAIT) / RUN) ** 2;
  return FAR;
}

const WAYFARERS: [Placed['model'], RGB][] = [['car.sedan', [0.86, 0.87, 0.88]], ['truck', [0.2, 0.4, 0.62]], ['car.suv', [0.24, 0.26, 0.3]], ['car.van', [0.9, 0.9, 0.87]], ['bus', [0.72, 0.3, 0.22]], ['car.sedan', [0.62, 0.16, 0.14]], ['car.suv', [0.3, 0.44, 0.36]]];
/** Vehicles on the country road. One lane has one speed, so they never meet. */
export const roadCount = (small: boolean) => (small ? 6 : 14);
export function roadCar(o: Outskirts, i: number, n: number, clock: number, south = false): Placed {
  const middle = south ? o.south.z : o.road.z;
  const east = i % 2 === 0;
  const [model, tint] = WAYFARERS[(i + (south ? 3 : 0)) % WAYFARERS.length];
  const slot = Math.floor(i / 2) / Math.ceil(n / 2) + h2(i, south ? 6 : 5) * 0.06;
  const speed = east ? 9.5 : 8.6;
  const s = (((slot * 2 * FAR + clock * speed) % (2 * FAR)) + 2 * FAR) % (2 * FAR);
  const x = east ? s - FAR : FAR - s;
  return { model, x, y: roadHeight(o, x, middle), z: middle + (east ? LANE : -LANE), ry: east ? Math.PI / 2 : -Math.PI / 2, tint };
}

/** Boats keep their own circles on the lake: two sails, and one ship. */
export const BOATS = 4;
export function boatAt(o: Outskirts, i: number, clock: number): Placed {
  const { lake } = o;
  const ship = i === 0;
  const r = lake.r * [0.62, 0.36, 0.42, 0.18][i];
  const a = clock * [0.022, -0.05, 0.043, -0.06][i] + i * 2.1;
  const turn = i % 2 ? -1 : 1;
  const [dx, dz] = [-Math.sin(a) * turn, Math.cos(a) * turn];
  return { model: ship ? 'ship' : 'sailboat', x: lake.x + Math.cos(a) * r, y: (ship ? -0.28 : 0.02) + Math.sin(clock * 0.7 + i) * 0.02, z: lake.z + (Math.sin(a) * r) / 1.15, ry: Math.atan2(dx, dz), s: ship ? 0.8 : 1, tint: ([[0.2, 0.36, 0.5], [0.86, 0.32, 0.24], [0.94, 0.93, 0.9], [0.24, 0.48, 0.62]] as RGB[])[i] };
}
