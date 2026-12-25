/**
 * Your car, as a person has one: you call it, it comes along the street, and it sounds its horn. You walk to the door, get in,
 * and drive. When you get out, it stays where you left it. Pure: no Three.js.
 */
import { PITCH } from '../world/units';
import type { Body } from './camera/explore';

export type RideState = 'none' | 'coming' | 'waiting' | 'entering' | 'driving' | 'leaving';
export interface Spot { x: number; z: number; yaw: number }
export interface Ride {
  state: RideState;
  /** The place of the car while you do not drive it, and its speed. */
  car: Spot & { v: number; rolled: number; push: number };
  stop: Spot;
  /** Seconds in this state. */
  t: number;
  /** Where you stood when you began to get in. */
  from: Spot;
}
export const noRide = (): Ride => ({ state: 'none', car: { x: 0, z: 0, yaw: 0, v: 0, rolled: 0, push: 0 }, stop: { x: 0, z: 0, yaw: 0 }, t: 0, from: { x: 0, z: 0, yaw: 0 } });

const KERB = 2.75; // from the middle of the road: the traffic can still pass
const WAY = 30; // units that the car comes along the street
const FAST = 11;
const BRAKE = 4.4;
/** How near the door you must be. */
const REACH = 2.6;
/** Seconds for each part of the move: walk to the door, open it, sit down, close it. */
export const ENTER = { walk: 0.7, open: 1, sit: 1.6, done: 2.1 };

/** The way that a body with this yaw looks, and the way to its left. */
export const ahead = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const left = (yaw: number) => ({ x: -Math.cos(yaw), z: Math.sin(yaw) });
/** The place beside the door of the driver. */
export const doorOf = (c: Spot): Spot => { const [l, a] = [left(c.yaw), ahead(c.yaw)]; return { x: c.x + l.x * 0.78 + a.x * 0.05, z: c.z + l.z * 0.78 + a.z * 0.05, yaw: c.yaw - Math.PI / 2 }; };

/** Where the car stops for you: at the nearest kerb of the city, or beside you in the open land. */
export function stopFor(x: number, z: number, yaw: number, built: (i: number, j: number) => boolean, closed: (x: number, z: number) => boolean): Spot {
  const [i, j] = [Math.round(x / PITCH), Math.round(z / PITCH)];
  if (built(i, j)) {
    const [u, v] = [x - i * PITCH, z - j * PITCH];
    const along = (s: number) => Math.max(-8, Math.min(8, s)); // never on a crossing
    const side = PITCH / 2 - KERB;
    // The traffic goes round each block with the block on its right.
    return Math.abs(u) > Math.abs(v)
      ? { x: i * PITCH + Math.sign(u) * side, z: j * PITCH + along(v), yaw: u > 0 ? Math.PI : 0 }
      : { x: i * PITCH + along(u), z: j * PITCH + Math.sign(v || 1) * side, yaw: v > 0 || v === 0 ? Math.PI / 2 : -Math.PI / 2 };
  }
  for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const l = left(yaw + turn);
    const at = { x: x - l.x * 2.2, z: z - l.z * 2.2, yaw: yaw + turn };
    if (!closed(at.x, at.z)) return at;
  }
  return { x, z, yaw };
}

/** Send the car. `now` puts it there at once, for a person who wants no motion. */
export function call(r: Ride, stop: Spot, now: boolean) {
  const a = ahead(stop.yaw);
  const far = now ? 0 : WAY;
  Object.assign(r, { state: now ? 'waiting' : 'coming', stop, t: 0 });
  Object.assign(r.car, { x: stop.x - a.x * far, z: stop.z - a.z * far, yaw: stop.yaw, v: now ? 0 : FAST, push: 0 });
}
export const canEnter = (r: Ride, x: number, z: number) => { const d = doorOf(r.car); return r.state === 'waiting' && Math.hypot(d.x - x, d.z - z) < REACH; };

/** One step of the car while you do not drive it. Returns what you hear now. */
export function stepRide(r: Ride, dt: number): 'horn' | 'door' | null {
  const was = r.t;
  r.t += dt;
  const passed = (s: number) => was < s && r.t >= s;
  if (r.state === 'coming') {
    const a = ahead(r.stop.yaw);
    const left_ = (r.stop.x - r.car.x) * a.x + (r.stop.z - r.car.z) * a.z;
    const v = Math.min(FAST, Math.sqrt(2 * BRAKE * Math.max(0, left_)) + 0.12);
    r.car.push += ((v < r.car.v ? -0.6 : 0) - r.car.push) * Math.min(1, dt * 6);
    r.car.v = v;
    const step = Math.min(left_, v * dt);
    r.car.x += a.x * step;
    r.car.z += a.z * step;
    r.car.rolled += step;
    if (left_ - step < 0.02) Object.assign(r, { state: 'waiting', t: 0 });
    return null;
  }
  if (r.state === 'waiting') {
    r.car.v = 0;
    r.car.push *= Math.exp(-dt * 7);
    return r.t < 2 && (passed(0.3) || passed(0.85)) ? 'horn' : null;
  }
  if (r.state === 'entering' || r.state === 'leaving') {
    if (passed(r.state === 'entering' ? ENTER.done - 0.15 : ENTER.done - ENTER.walk - 0.15)) return 'door';
  }
  return null;
}

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The short way from one direction to another. */
export const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Where you and the door are while you get in or out. `inside` is 0 beside the car, and 1 on the seat. */
export function boarding(r: Ride): { you: Spot; inside: number; door: number; walks: boolean; over: boolean } {
  const t = r.state === 'leaving' ? ENTER.done - r.t : r.t;
  const d = doorOf(r.car);
  const seat = { x: mix(d.x, r.car.x, 0.82), z: mix(d.z, r.car.z, 0.82), yaw: r.car.yaw };
  const to = ease(t / ENTER.walk);
  const inside = ease((t - ENTER.open) / (ENTER.sit - ENTER.open));
  const from = r.state === 'leaving' ? d : r.from;
  const x = mix(mix(from.x, d.x, to), seat.x, inside);
  const z = mix(mix(from.z, d.z, to), seat.z, inside);
  const face = Math.hypot(d.x - from.x, d.z - from.z) > 0.15 && to < 0.9 ? Math.atan2(from.x - d.x, from.z - d.z) : d.yaw;
  return { you: { x, z, yaw: turnTo(face, seat.yaw, inside) }, inside, door: ease((t - ENTER.walk) / 0.3) * (1 - ease((t - ENTER.sit) / 0.4)), walks: to > 0 && to < 1 && r.state === 'entering', over: r.t >= (r.state === 'leaving' ? ENTER.done - ENTER.walk + 0.2 : ENTER.done) };
}

/** After you got out: the car stays here. */
export function park(r: Ride, b: Body) {
  Object.assign(r.car, { x: b.x, z: b.z, yaw: b.yaw, v: 0, push: 0, rolled: b.rolled });
}
