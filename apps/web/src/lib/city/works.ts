/**
 * The building site beside the country road. Machines dig a hole, pour the ground, lift every floor into place with a
 * crane, and finish the walls. Then the house is taken down floor by floor, and the next one starts.
 * All of it is a function of the clock, so it always looks the same at the same time, and nothing can drift. It is
 * decoration: it stands outside the city and reads no answer.
 */
import type { Placed } from '../world/batch';
import type { ModelName } from '../world/catalog';
import { ARM } from '../world/models/machines';
import { HOUSE } from '../world/models/works';
import { LANE, ROAD, type RGB } from '../world/units';
import type { Box } from './boxes';

export const FLOORS = 5;
const DIG = 38; // seconds for each part of the work
const POUR = 16;
const FRAME = 13; // each floor of the frame
const WALL = 6; // each finished floor
const REST = 24;
const DOWN = 4; // to take one floor down
const T1 = DIG;
const T2 = T1 + POUR;
const T3 = T2 + FRAME * FLOORS;
const T4 = T3 + WALL * FLOORS;
const T5 = T4 + REST;
export const CYCLE = T5 + DOWN * (FLOORS + 1) + 4;

/** What makes noise on the site now, and how loud, from 0 to 1. */
export interface Noise { kind: 'digger' | 'hammer' | 'mixer' | 'crane' | 'reverse' | 'bulldozer'; x: number; y: number; z: number; level: number }

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** A value that goes from key to key: [time, value]. */
const keys = (t: number, list: readonly (readonly [number, number])[]) => {
  const i = list.findIndex(([at]) => at > t);
  if (i === -1) return list[list.length - 1][1];
  if (i === 0) return list[0][1];
  const [[a, va], [b, vb]] = [list[i - 1], list[i]];
  return mix(va, vb, smooth((t - a) / (b - a)));
};
const HIDDEN = -60;
/** The country road, from the middle of the site. */
export const TO_ROAD = ROAD + 9;

const COME = 12;
const GO = 13;
/**
 * A truck comes along the road, turns in at the gate, and stops at `z`. Later it backs out, and drives on.
 * `in` is 1 while it stands on the site.
 */
function drive(t: number, comes: number, goes: number, gate: number, z: number) {
  const lane = -TO_ROAD - LANE;
  const [a, b] = [t - comes, t - goes];
  const turned = (k: number): [number, number, number] => { const q = smooth(k) * (Math.PI / 2); return [gate + 3 * (1 - Math.sin(q)), lane + 3 * (1 - Math.cos(q)), -Math.PI / 2 + q]; };
  const straight = (k: number): [number, number, number] => [gate, mix(lane + 3, z, smooth(k)), 0];
  const pose = (p: [number, number, number], more: { in?: number; reverse?: boolean } = {}) => ({ x: p[0], z: p[1], ry: p[2], on: true, moves: true, in: more.in ?? 0, reverse: more.reverse ?? false });
  if (a < 0 || b > GO) return { ...pose([gate + 200, lane, 0]), on: false, moves: false };
  if (a < 8) return pose([gate + 3 + 100 * (1 - a / 8) ** 1.4, lane, -Math.PI / 2]);
  if (a < 10) return pose(turned((a - 8) / 2));
  if (a < COME) return pose(straight((a - 10) / 2));
  if (b < 0) return { ...pose([gate, z, 0], { in: 1 }), moves: false };
  if (b < 3) return pose(straight(1 - b / 3), { reverse: true });
  if (b < 5.5) return pose(turned(1 - (b - 3) / 2.5), { reverse: true });
  return pose([gate + 3 - 106 * ((b - 5.5) / (GO - 5.5)) ** 1.6, lane, -Math.PI / 2]);
}

/** How far the house is at a time of the cycle. `frame` and `walls` count floors, with parts of a floor. */
export function progress(t: number) {
  if (t >= T5) { const left = Math.max(0, FLOORS - Math.max(0, t - T5 - DOWN) / DOWN); return { pit: 1, slab: t < CYCLE - 4 ? 1 : 1 - clamp((t - CYCLE + 4) / 3), frame: left, walls: left, roof: t < T5 + DOWN * 0.6 ? 1 : 0, down: true }; }
  return { pit: smooth(t / (DIG * 0.7)), slab: smooth((t - T1 - 3) / (POUR - 5)), frame: Math.min(FLOORS, Math.max(0, (t - T2) / FRAME)), walls: Math.min(FLOORS, Math.max(0, (t - T3) / WALL)), roof: t >= T4 - 1 ? 1 : 0, down: false };
}

/** What a part of the site needs: the time, and where to put its models and its noise. */
interface Site {
  /** Seconds in this cycle, and seconds in all. */
  t: number;
  clock: number;
  p: ReturnType<typeof progress>;
  put: (model: ModelName, x: number, y: number, z: number, more?: Omit<Placed, 'model' | 'x' | 'y' | 'z'>, on?: boolean) => void;
  noise: (kind: Noise['kind'], x: number, y: number, z: number, level: number) => void;
}
const [hx, hz] = [-8.5, 1.2]; // the house
const F = HOUSE.floor;
const base = 0.26;

/** The hole, the ground floor, the frame, the walls, and the scaffold. */
function house({ t, clock, p, put }: Site) {
  put('site.pit', hx, 0, hz, { s: [1, 1, Math.max(0.05, p.pit)] }, p.pit > 0.02);
  put('site.slab', hx, 0.02, hz, { s: [1, Math.max(0.05, p.slab), 1] }, p.slab > 0.02);
  const tint: RGB = Math.floor(clock / CYCLE) % 2 ? [0.72, 0.62, 0.5] : [0.62, 0.34, 0.27];
  for (let f = 0; f < FLOORS; f++) {
    // The crane brings a floor in the first part of its time. Then the columns stand, and the slab lies on them.
    const up = p.down ? (p.frame > f ? 1 : 0) : smooth((p.frame - f - 0.55) / 0.35);
    const done = p.down ? (p.walls > f ? 1 : 0) : clamp((p.walls - f) * 1.4);
    put('site.frame', hx, base + f * F, hz, { s: [1, Math.max(0.05, up), 1] }, up > 0.02 && done < 1);
    put('site.walls', hx, base + f * F, hz, { s: [1, Math.max(0.05, done), 1], tint }, done > 0.02);
    put('site.scaffold', hx, base + f * F, hz, {}, p.down ? p.frame > f : (p.frame > f + 0.95 || p.walls > 0) && t < T4 + 4 + (FLOORS - f) * 1.2);
  }
  put('site.roof', hx, base + FLOORS * F, hz, { tint }, p.roof > 0);
}

/** The crane lifts from the stack to the house, and it swings back for the next load. */
function crane({ t, put, noise }: Site) {
  const [cx, cz] = [-2.6, -2.6];
  const mast = 0.52;
  const top = 24 * mast;
  const toStack = Math.atan2(-(4.4 - cz), -0.4 - cx);
  const toHouse = Math.atan2(-(hz - cz), hx - cx);
  const turn = toHouse - Math.PI * 2 < toStack - Math.PI ? toHouse : toHouse - Math.PI * 2;
  const lifting = t > T2 && t < T3;
  const k = lifting ? ((t - T2) % FRAME) / FRAME : 0;
  const floor = Math.min(FLOORS, Math.floor((t - T2) / FRAME));
  // Between the jobs it hangs high and turns a little with the wind. It comes back to the stack in time for the first load.
  const free = lifting ? 0 : Math.min(smooth(Math.abs(t - T2) / 4), smooth(Math.abs(t - T3) / 4), smooth(t / 4), smooth((CYCLE - t) / 4));
  const yaw = lifting ? keys(k, [[0, toStack], [0.12, toStack], [0.42, turn], [0.68, turn], [1, toStack]]) : toStack + Math.sin(t * 0.13) * 0.6 * free;
  const stackR = Math.hypot(-0.4 - cx, 4.4 - cz) / 0.62;
  const houseR = Math.hypot(hx - cx, hz - cz) / 0.62;
  const reach = (lifting ? keys(k, [[0.12, stackR], [0.42, houseR], [0.68, houseR], [1, stackR]]) : stackR) * 0.62;
  const target = base + (floor + 1) * F + 1.2;
  const hook = lifting ? keys(k, [[0, 1.7], [0.05, 1.7], [0.2, top - 2], [0.42, top - 2], [0.56, target], [0.66, target], [0.75, top - 2], [0.9, top - 2], [1, 1.7]]) : mix(1.7, top - 2.4, free);
  put('crane.mast', cx, 0, cz, { s: [0.8, mast, 0.8] }); put('crane.jib', cx, top, cz, { ry: yaw, s: 0.62 });
  const [kx, kz] = [cx + Math.cos(yaw) * reach, cz - Math.sin(yaw) * reach];
  const rail = top + 0.46;
  put('crane.cable', kx, rail, kz, { ry: yaw, s: [1, rail - hook, 1] }); put('crane.hook', kx, hook, kz, { ry: yaw });
  put('crane.load', kx, hook, kz, { ry: yaw * 0.4 }, lifting && k > 0.04 && k < 0.6);
  noise('crane', cx, top, cz, lifting ? (Math.abs(k - 0.62) < 0.05 ? 0.15 : 0.75) : 0);
}

/** The digger digs the hole. When the house comes down, it clears the ground. */
function digger({ t, p, put, noise }: Site) {
  const digging = t < DIG || p.down;
  /** 0 is at rest, with the arm folded away from the house, and 1 is at work. */
  const busy = t < T2 ? Math.min(smooth(t / 1.5), 1 - smooth((t - DIG) / 3)) : Math.min(smooth((t - T5) / 2), smooth((CYCLE - t) / 3));
  const c = ((t < T2 ? Math.min(t, DIG) : t - T5) % 7.5) / 7.5;
  const [dx, dz] = [-3.6, 1.6];
  const DIGS = -Math.PI / 2 - 0.1; // looks at the hole
  const DUMPS = Math.atan2(1.6 - dx, -0.6 - dz);
  const heading = mix(0.2, keys(c, [[0, DIGS], [0.46, DIGS], [0.62, DUMPS], [0.78, DUMPS], [1, DIGS]]), busy);
  const boom = mix(0.62, keys(c, [[0, 0.52], [0.14, 0.16], [0.32, 0.2], [0.46, 0.72], [0.78, 0.74], [1, 0.52]]), busy);
  const stick = mix(1.3, keys(c, [[0, 0.75], [0.14, 0.8], [0.34, 1.65], [0.46, 1.5], [0.64, 0.95], [0.78, 0.85], [1, 0.75]]), busy);
  const bucket = mix(0.7, keys(c, [[0, 0.1], [0.14, 0.1], [0.36, 1.25], [0.62, 1.25], [0.74, -0.35], [1, 0.1]]), busy);
  const at = (x: number, y: number, z: number): [number, number, number] => [dx + Math.cos(heading) * x + Math.sin(heading) * z, y, dz - Math.sin(heading) * x + Math.cos(heading) * z];
  const e: [number, number] = [ARM.y + Math.sin(boom) * ARM.boom + Math.cos(boom) * ARM.lift, ARM.z + Math.cos(boom) * ARM.boom - Math.sin(boom) * ARM.lift];
  const w: [number, number] = [e[0] - Math.sin(stick) * ARM.stick, e[1] + Math.cos(stick) * ARM.stick];
  put('digger.tracks', dx, 0, dz, { ry: DIGS }); put('digger.body', dx, 0, dz, { ry: heading });
  put('digger.boom', ...at(ARM.x, ARM.y, ARM.z), { ry: heading, rx: -boom }); put('digger.stick', ...at(ARM.x, e[0], e[1]), { ry: heading, rx: stick }); put('digger.bucket', ...at(ARM.x, w[0], w[1]), { ry: heading, rx: bucket });
  noise('digger', dx, 1, dz, digging ? 0.55 + 0.45 * Math.sin(Math.min(1, c / 0.46) * Math.PI) : 0);
}

/** The truck that takes the earth away. */
function dumpTruck({ t, put, noise }: Site) {
  // One load goes away after the digging, and one after the old house is down. The clock of a truck may run into the next cycle.
  const truck = t < T2 ? drive(t, 0, DIG - 1, 1.6, -0.6) : drive(t, T5 - COME, CYCLE - GO - 1, 1.6, -0.6);
  const [tx, tz] = [truck.x, truck.z];
  const full = t < T2 ? clamp((t - COME) / 20) : clamp((t - T5) / (DOWN * FLOORS));
  const back = (d: number): [number, number] => [tx - Math.sin(truck.ry) * d, tz - Math.cos(truck.ry) * d];
  const hinge = back(1.7);
  put('dump.body', tx, 0, tz, { ry: truck.ry }, truck.on); put('dump.bed', hinge[0], 0.72, hinge[1], { ry: truck.ry }, truck.on); put('dump.load', hinge[0], 0.72 - 0.45 * (1 - full), hinge[1], { ry: truck.ry }, truck.on && full > 0.05);
  if (truck.moves) noise(truck.reverse ? 'reverse' : 'mixer', tx, 0.7, tz, truck.reverse ? 1 : 0.6);
}

function concrete({ t, clock, put, noise }: Site) {
  const mixer = drive(t, T1 - COME + 3, T2 - 1, 4.4, -1.4);
  put('mixer.body', mixer.x, 0, mixer.z, { ry: mixer.ry, tint: [0.2, 0.42, 0.5] }, mixer.on);
  put('mixer.drum', mixer.x - Math.sin(mixer.ry) * 0.45, 1.42, mixer.z - Math.cos(mixer.ry) * 0.45, { ry: mixer.ry, rx: 0.2, rz: clock * 1.6, tint: [0.2, 0.42, 0.5] }, mixer.on);
  if (mixer.on) noise(mixer.reverse ? 'reverse' : 'mixer', mixer.x, 1.2, mixer.z, mixer.in ? 1 : 0.6);
}

/** The bulldozer pushes earth to and fro. */
function bulldozer({ t, put, noise }: Site) {
  const pushes = t < T3;
  const run = (Math.min(t, T3) * 0.055) % 1; // it parks where it is when the walls start
  const bz = mix(keys(run, [[0, -4.2], [0.46, 2], [0.5, 2], [0.96, -4.2], [1, -4.2]]), -4.2, smooth((t - T5) / 5));
  put('bulldozer', 8.4, 0, bz, { ry: 0 });
  noise('bulldozer', 8.4, 0.8, bz, pushes ? 0.8 : 0);
  if (pushes && run >= 0.5) noise('reverse', 8.4, 0.8, bz, 0.35);
}

/** Two workers on the floor that is being made, and one on the ground. */
function workers({ t, clock, put, noise }: Site) {
  const floor = Math.min(FLOORS, Math.floor((t - T2) / FRAME));
  const level = t < T2 ? 0 : t < T3 ? Math.min(FLOORS - 1, floor) : t < T4 ? Math.min(FLOORS - 1, Math.floor((t - T3) / WALL)) : 0;
  const high = t >= T2 && t < T4;
  const WORKERS = [
    { x: hx - 1.8, z: hz + (t < T3 ? 1.2 : HOUSE.d / 2 + 0.5), ry: t < T3 ? 0.6 : Math.PI, y: high ? base + level * F + (t < T3 ? 0.02 : 0.05) : 0 },
    { x: hx + 1.6, z: hz + (t < T3 ? -0.9 : HOUSE.d / 2 + 0.5), ry: t < T3 ? 2.4 : Math.PI, y: high ? base + level * F + (t < T3 ? 0.02 : 0.05) : 0 },
    { x: 1.4, z: 5.4, ry: 2.9, y: 0 }
  ];
  WORKERS.forEach((m, i) => {
    const place = high || i === 2 ? m : { x: 8 + i * 0.8, z: 5.2, ry: 0.4 - i, y: 0 }; // a break beside the hut
    const works = high && i < 2;
    const beat = works ? ((clock * 1.7 + i * 0.37) % 1) : 0.4;
    const swing = works ? -1.5 + 1.7 * Math.min(1, Math.abs(beat - 0.2) * 1.6) * -0.9 + 0.9 : 0.9;
    put('worker', place.x, place.y, place.z, { ry: place.ry, s: 1.12 });
    put('worker.arm', place.x + Math.cos(place.ry) * 0.106, place.y + 0.63, place.z - Math.sin(place.ry) * 0.106, { ry: place.ry, rx: swing, s: 1.12 });
    if (works) noise('hammer', place.x, place.y + 0.5, place.z, 0.9);
  });
}

/** Everything on the site at a time. The list always has the same models in the same order: a batch can move them. */
export function worksAt(at: { x: number; z: number }, clock: number): { placed: Placed[]; noises: Noise[] } {
  const t = ((clock % CYCLE) + CYCLE) % CYCLE;
  const p = progress(t);
  const placed: Placed[] = [];
  const noises: Noise[] = [];
  const site: Site = {
    t, clock, p,
    put: (model, x, y, z, more = {}, on = true) => void placed.push({ model, x: at.x + x, y: on ? y : HIDDEN, z: at.z + z, ...more }),
    noise: (kind, x, y, z, level) => { if (level > 0.01) noises.push({ kind, x: at.x + x, y, z: at.z + z, level }); }
  };
  site.put('site.fence', 0, 0, 0); site.put('site.hut', 11.6, 0, 4.6, { ry: Math.PI }); site.put('site.stack', -0.4, 0, 4.4);
  site.put('soil', 12.4, 0, -2.6, { s: 1.5 + 0.7 * p.pit }); site.put('soil', 9.8, 0, -4, { s: 0.6 + 0.8 * p.pit });
  for (const part of [house, crane, digger, dumpTruck, concrete, bulldozer, workers]) part(site);
  return { placed, noises };
}

/**
 * The opening of a city: a crane at each site and scaffold round each answer, while the floors go up. `rise` is how much of
 * a district stands, from 0 to 1. The heights are those of the boxes, so the crane never shows a number of its own.
 */
export function raising(boxes: readonly Box[], rise: (districtId: string) => number, clock: number): Placed[] {
  const out: Placed[] = [];
  const top = new Map<string, number>();
  for (const b of boxes) if (b.part === 'body') top.set(b.questionId, Math.max(top.get(b.questionId) ?? 0, b.position[1] + b.scale[1] / 2));
  let i = 0;
  for (const b of boxes) {
    const k = rise(b.districtId);
    if (k >= 1 || k <= 0) continue;
    if (b.part === 'body') {
      const y = (b.position[1] - b.scale[1] / 2 + b.scale[1]) * k;
      for (const ry of [0, Math.PI / 2]) out.push({ model: 'scaffold', x: b.position[0], y: Math.max(0.1, y - 1.7), z: b.position[2], ry, s: [b.scale[0], 1.8, b.scale[2]] });
    } else if (b.part === 'podium') {
      const height = Math.max(6, (top.get(b.questionId) ?? 0) + 5);
      const [x, z] = [b.position[0] - 10.4, b.position[2] - 10.4];
      const yaw = clock * 0.9 + i++ * 1.3;
      const reach = 8 + 2.5 * Math.sin(clock * 1.1 + i);
      out.push({ model: 'crane.mast', x, z, s: [0.8, height / 24, 0.8] }, { model: 'crane.jib', x, y: height, z, ry: yaw, s: 0.9 });
      const [hx, hz] = [x + Math.cos(yaw) * reach, z - Math.sin(yaw) * reach];
      const drop = 2 + 1.4 * Math.sin(clock * 1.7 + i * 2);
      out.push({ model: 'crane.cable', x: hx, y: height + 0.68, z: hz, ry: yaw, s: [1, drop + 0.68, 1] }, { model: 'crane.hook', x: hx, y: height - drop, z: hz, ry: yaw }, { model: 'crane.load', x: hx, y: height - drop, z: hz, ry: yaw });
      out.push({ model: i % 2 ? 'mixer.body' : 'truck.dump', x: b.position[0] + 8.6, z: b.position[2] + 9.2, ry: Math.PI / 2, tint: [0.2, 0.42, 0.5] }, { model: 'excavator', x: b.position[0] - 8, z: b.position[2] + 8.8, ry: Math.sin(clock * 1.5 + i) * 0.7 + 1.2 });
    }
  }
  return out;
}
