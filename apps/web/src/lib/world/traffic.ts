/**
 * Traffic. Each loop goes round one built block, with the block on its right. So every lane belongs to one block:
 * two loops never share a lane, and a car never leaves the road or meets another loop. Pure: no Three.js.
 */
import { LANE, PITCH, h2 } from './units';
import type { ModelName } from './catalog';
import type { RGB } from './units';

const SIDE = PITCH - 2 * LANE; // one side of a loop
const R = 2.2; // corner radius
const STRAIGHT = SIDE - 2 * R;
const ARC = (Math.PI / 2) * R;
const LEG = STRAIGHT + ARC;
export const LOOP = 4 * LEG;
/** Where a car stops for a red light, from the start of a leg. */
const STOP = STRAIGHT - 1.5;

export interface Car {
  loop: number;
  model: ModelName;
  tint: RGB;
  len: number;
  vmax: number;
  s: number;
  v: number;
}
export interface Loop {
  x: number;
  z: number;
  i: number;
  j: number;
}

/** Position and heading at distance `s` round the block at (x, z). Clockwise from above: +x on the far side, then +z, -x, -z. */
export function along(loop: { x: number; z: number }, s: number, out = { x: 0, z: 0, yaw: 0 }) {
  const t = ((s % LOOP) + LOOP) % LOOP;
  const leg = Math.floor(t / LEG);
  const u = t - leg * LEG;
  const h = SIDE / 2;
  // In the frame of a leg: forward is a, right (toward the block) is b.
  let a: number, b: number, turn: number;
  if (u <= STRAIGHT) [a, b, turn] = [-h + R + u, -h, 0];
  else {
    turn = (u - STRAIGHT) / R;
    [a, b] = [h - R + Math.sin(turn) * R, -h + R - Math.cos(turn) * R];
  }
  const ang = (leg * Math.PI) / 2; // 0: forward is +x, right is +z
  const [c, sn] = [Math.cos(ang), Math.sin(ang)];
  out.x = loop.x + a * c - b * sn;
  out.z = loop.z + a * sn + b * c;
  out.yaw = Math.PI / 2 - (ang + turn); // models face +z
  return out;
}

const CYCLE = 18;
/** Is the light at the end of this leg green? Roads along x and roads along z take turns. */
export function green(loop: Loop, leg: number, time: number) {
  const [ci, cj] = [[1, 0], [1, 1], [0, 1], [0, 0]][leg]; // the corner ahead
  const t = (time + h2(loop.i + ci, loop.j + cj, 9) * CYCLE) % CYCLE;
  return leg % 2 === 0 ? t < 8 : t >= 9 && t < 17;
}

const PAINT: RGB[] = [[0.93, 0.93, 0.92], [0.2, 0.22, 0.26], [0.72, 0.2, 0.18], [0.18, 0.34, 0.56], [0.55, 0.58, 0.6], [0.86, 0.66, 0.3], [0.24, 0.44, 0.36], [0.6, 0.75, 0.82]];
const FLEET: [ModelName, number, number][] = [
  ['car.sedan', 2.1, 6], ['car.suv', 2.3, 6], ['car.taxi', 2.1, 6.4], ['car.van', 2.6, 5.4], ['car.sedan', 2.1, 6.2], ['bus', 5.3, 4.8], ['truck', 3.8, 4.8], ['car.suv', 2.3, 5.8], ['car.ambulance', 2.6, 6.4]
];

/** Two to four vehicles for each loop. The same block always gets the same ones. */
export function makeFleet(loops: Loop[], max: number): Car[] {
  const cars: Car[] = [];
  loops.forEach((l, k) => {
    const n = 2 + Math.floor(h2(l.i, l.j, 61) * 3);
    for (let c = 0; c < n && cars.length < max; c++) {
      const [model, len, vmax] = FLEET[Math.floor(h2(l.i, l.j, 62 + c) * FLEET.length)];
      cars.push({ loop: k, model, len, vmax: vmax * (0.9 + 0.2 * h2(l.i, l.j, 70 + c)), tint: PAINT[Math.floor(h2(l.i, l.j, 80 + c) * PAINT.length)], s: ((c + 0.2 + 0.4 * h2(l.i, l.j, 90 + c)) / n) * LOOP, v: 0 });
    }
  });
  return cars;
}

/** You, on the street. `r` is about how wide you are. */
export interface Player { x: number; z: number; r: number; /** Your car, when you stand beside it. */ also?: { x: number; z: number; r: number } }
/** The room that a vehicle leaves between its front and you. */
const SAFE = 1.6;
const LOOK = 10; // units that a driver looks ahead
const spot = { x: 0, z: 0, yaw: 0 };
/** How far the front of a vehicle may still go before it must stand. `at` gives its way ahead. */
export function roomFor(you: Player, len: number, at: (ahead: number) => { x: number; z: number }): number {
  for (let d = -len / 2; d < LOOK + len / 2; d += 0.4) {
    const p = at(d);
    if (Math.hypot(p.x - you.x, p.z - you.z) < 1.15 + you.r || (you.also && Math.hypot(p.x - you.also.x, p.z - you.also.z) < 0.85 + you.also.r)) return d - len / 2 - SAFE;
  }
  return Infinity;
}

/** Move every car by `dt` seconds. Cars keep a gap, stop at a red light, and stop for you. */
export function stepTraffic(cars: Car[], loops: Loop[], time: number, dt: number, you?: Player | null) {
  const byLoop = new Map<number, Car[]>();
  for (const c of cars) (byLoop.get(c.loop) ?? byLoop.set(c.loop, []).get(c.loop)!).push(c);
  for (const [k, list] of byLoop) {
    list.sort((a, b) => a.s - b.s);
    list.forEach((c, i) => {
      const next = list[(i + 1) % list.length];
      let gap = list.length > 1 ? next.s - c.s + (i === list.length - 1 ? LOOP : 0) - (c.len + next.len) / 2 : 99;
      const t = c.s % LOOP;
      const leg = Math.floor(t / LEG);
      const stop = STOP - c.len / 2 - (t - leg * LEG);
      if (stop > -0.4 && !green(loops[k], leg, time)) gap = Math.min(gap, stop + 0.8);
      const near = you && Math.hypot(loops[k].x - you.x, loops[k].z - you.z) < PITCH + 8;
      if (near) gap = Math.min(gap, 0.4 + Math.max(0, roomFor(you, c.len, (d) => along(loops[k], c.s + d, spot))));
      const want = c.vmax * Math.min(1, Math.max(0, (gap - 0.8) / 6));
      c.v += Math.max(-14 * dt, Math.min(3.2 * dt, want - c.v));
      c.v = Math.max(0, Math.min(c.v, Math.max(0, gap - 0.4) / Math.max(dt, 1e-3))); // never into the car ahead
    });
    for (const c of list) c.s += c.v * dt;
    if (list.every((c) => c.s >= LOOP)) for (const c of list) c.s -= LOOP;
  }
}
