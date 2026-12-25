/**
 * Moving through the city: on foot, as a bird, and by car. Pure: numbers in, numbers out.
 * Collision is a circle against simple boxes. There is no physics engine (PLAN 9.2).
 */
import { PITCH, ROAD } from '../../world/units';
import type { ExploreId } from './types';

export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Height of the top. */
  h: number;
  /** Height of the underside. A bird can fly below it. */
  low?: number;
  /** A thing that stands at x, z and is turned (cosine and sine). Then the box above is in its own space. */
  turn?: readonly [x: number, z: number, cos: number, sin: number];
}

/** What the player wants: -1 to 1 on each axis. */
export interface Drive {
  forward: number;
  side: number;
  up: number;
  run: boolean;
}

export interface Body {
  x: number;
  y: number;
  z: number;
  /** 0 looks along -z. Positive turns left, as in Three.js. */
  yaw: number;
  pitch: number;
  /** Speed along the view, and to the side. */
  v: number;
  vs: number;
  vy: number;
  /** Lean into a turn. */
  roll: number;
  /** How high the feet are in a jump. 0 is on the ground. */
  air: number;
  /** Where the front wheels point, from -1 to 1, and how hard the car speeds up or brakes. */
  steer: number;
  push: number;
  /** The way that the wheels rolled, forward and back. */
  rolled: number;
  /** Distance walked: it moves the legs. */
  walked: number;
  /** A bird: where its wings are in a beat, how strong it beats, and 1 when it stands on its feet. */
  flap: number;
  beat: number;
  stand: number;
}

interface Spec {
  /** Height of the eyes over the ground, for modes that stay on it. */
  eye?: number;
  radius: number;
  speed: number;
  run: number;
  accel: number;
  /** How fast a lean turns it. */
  steer?: number;
  /** Never slower than this. */
  glide?: number;
  maxY?: number;
  /** Has wheels: it steers, and it is slow on grass. */
  wheels?: boolean;
  /** Distance and height of the camera behind the player. */
  chase: [back: number, up: number];
}

export const MODES: Record<ExploreId, Spec> = {
  walk: { eye: 0.72, radius: 0.28, speed: 2.4, run: 5.6, accel: 9, chase: [2.5, 0.28] },
  car: { eye: 0.72, radius: 0.6, speed: 12, run: 22, accel: 3, wheels: true, chase: [4.6, 0.95] },
  bird: { radius: 0.32, speed: 14, run: 30, accel: 1.8, steer: 2.1, glide: 6.5, maxY: 170, chase: [2.1, 0.5] }
};

/** A jump of a person: about 0.4 units, a little more than in the real world. */
const GRAVITY = 10;
const JUMP = 2.9;

export const startBody = (x: number, y: number, z: number, yaw: number): Body => ({ x, y, z, yaw, pitch: 0, v: 0, vs: 0, vy: 0, roll: 0, air: 0, steer: 0, push: 0, rolled: 0, walked: 0, flap: 0, beat: 0, stand: 0 });

/** Is this point on asphalt? `open(i, j)` says if block (i, j) is built, so a road runs beside it. */
function onRoad(x: number, z: number, built: (i: number, j: number) => boolean, margin = 0.5): boolean {
  const i = Math.round(x / PITCH);
  const j = Math.round(z / PITCH);
  const u = x - i * PITCH;
  const v = z - j * PITCH;
  const [ni, nj] = [i + Math.sign(u), j + Math.sign(v)];
  const reach = PITCH / 2 - ROAD + margin;
  const besideX = Math.abs(u) > reach;
  const besideZ = Math.abs(v) > reach;
  if (besideX && besideZ) return [[i, j], [ni, j], [i, nj], [ni, nj]].some(([a, b]) => built(a, b)); // a crossing
  if (besideX) return built(i, j) || built(ni, j);
  if (besideZ) return built(i, j) || built(i, nj);
  return false;
}

/** The view of an upright phone is narrow. There it opens up, so that you see a street and not one wall. */
export function viewAngle(fov: number, aspect: number): number {
  const least = (2 * Math.atan(Math.tan((25 * Math.PI) / 180) / aspect) * 180) / Math.PI;
  return Math.max(fov, Math.min(86, least));
}

/** Push a circle out of every box that it touches. It slides along a wall and never sticks. */
export function pushOut(p: { x: number; z: number }, y: number, r: number, solids: readonly Solid[]) {
  for (const s of solids) {
    if (!s.turn) { pushBox(p, y, r, s); continue; }
    // Go into the space of the thing, and come back.
    const [x, z, c, n] = s.turn;
    const [dx, dz] = [p.x - x, p.z - z];
    const own = { x: dx * c - dz * n, z: dx * n + dz * c };
    if (pushBox(own, y, r, s)) [p.x, p.z] = [x + own.x * c + own.z * n, z - own.x * n + own.z * c];
  }
}
/** Returns true when the box moved the circle. */
function pushBox(p: { x: number; z: number }, y: number, r: number, s: Solid): boolean {
    if (y > s.h + 0.2 || y < (s.low ?? 0) - 1 || p.x < s.x0 - r || p.x > s.x1 + r || p.z < s.z0 - r || p.z > s.z1 + r) return false;
    const nx = Math.max(s.x0, Math.min(p.x, s.x1));
    const nz = Math.max(s.z0, Math.min(p.z, s.z1));
    const [dx, dz] = [p.x - nx, p.z - nz];
    const d = Math.hypot(dx, dz);
    if (d >= r) return false;
    if (d > 1e-6) {
      p.x = nx + (dx / d) * r;
      p.z = nz + (dz / d) * r;
      return true;
    }
    // Inside the box: leave by the nearest side.
    const sides = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z];
    const k = sides.indexOf(Math.min(...sides));
    if (k === 0) p.x = s.x0 - r;
    else if (k === 1) p.x = s.x1 + r;
    else if (k === 2) p.z = s.z0 - r;
    else p.z = s.z1 + r;
    return true;
}

const near = (v: number, goal: number, step: number) => v + Math.max(-step, Math.min(step, goal - v));

export interface Place {
  /** What stands near a point. */
  near: (x: number, z: number) => readonly Solid[];
  built: (i: number, j: number) => boolean;
  /** The ground is a little higher on a site than on a street. */
  groundAt?: (x: number, z: number) => number;
  /** Water, and for a car also the squares where people walk. */
  closed?: (x: number, z: number, car: boolean) => boolean;
  /** Roads outside the grid of the city. */
  paved?: (x: number, z: number) => boolean;
  /** The edge of the world that you can reach. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

/** One step. Long frames are cut into short ones, so nobody can pass through a wall. */
export function move(b: Body, id: ExploreId, d: Drive, dt: number, place: Place) {
  const steps = Math.max(1, Math.ceil(dt / 0.02));
  for (let i = 0; i < steps; i++) step(b, id, d, dt / steps, place);
}

const AXLES = 1.17; // units between the front and the rear wheels
const LOCK = 0.62; // the most that the front wheels turn, in radians
const GRIP = 13; // units each second, each second: more than this, and the tyres slide

/** A car: an engine that gets weaker with speed, brakes, front wheels that take a moment to turn, and tyres that hold only so much. */
function drive(b: Body, d: Drive, dt: number, place: Place, fast: number) {
  const hand = d.up > 0; // Space is the hand brake
  const smooth = onRoad(b.x, b.z, place.built, 1.4) || (place.paved?.(b.x, b.z) ?? false);
  const top = smooth ? fast : fast * 0.5;
  const was = b.v;
  const slow = d.forward * b.v < -0.1; // the pedal against the movement is the brake
  if (hand) b.v = near(b.v, 0, 11 * dt);
  else if (slow) b.v = near(b.v, 0, 17 * dt);
  else if (d.forward > 0) b.v = b.v > top ? near(b.v, top, 9 * dt) : Math.min(top, b.v + (1.2 + 8 * (1 - b.v / top)) * d.forward * dt);
  else if (d.forward < 0) b.v = near(b.v, -top * 0.3, 5 * dt);
  else b.v = near(b.v, 0, (1.4 + Math.abs(b.v) * 0.16) * dt); // it rolls out
  b.steer = near(b.steer, d.side, (d.side === 0 ? 5 : 3.4) * dt);
  if (!hand) b.rolled += b.v * dt;
  const speed = Math.max(0.01, Math.abs(b.v));
  const most = (GRIP * (smooth ? 1 : 0.6) * (hand ? 1.7 : 1)) / speed;
  const turn = Math.max(-most, Math.min(most, (b.v * Math.tan(b.steer * LOCK)) / AXLES));
  b.yaw -= turn * dt;
  // In a fast bend the car drifts a little to the outside.
  b.vs = (b.vs - turn * b.v * (hand ? 0.5 : 0.05) * dt) * Math.exp(-(hand ? 1.4 : 7) * dt);
  b.push += ((b.v - was) / Math.max(dt, 1e-4) / 12 - b.push) * (1 - Math.exp(-9 * dt));
  b.roll = near(b.roll, Math.max(-1, Math.min(1, (turn * b.v) / GRIP)) * 0.05, dt * 0.4);
}

const FEET = 0.2; // from the middle of the bird to the ground
/**
 * A bird. It leans into a bend, and the lean turns it. It beats its wings to go up or to be quick, and glides when it can. Down
 * gives speed, and up takes it. Near the ground it slows down, puts out its legs, and lands. Then it walks, until it flies off.
 */
function fly(b: Body, d: Drive, dt: number, floor: number, top: number, m: Spec) {
  const down = b.y <= floor + 0.01;
  if (b.stand > 0.5 && down) {
    if (d.up > 0 || (d.run && d.forward > 0)) {
      // It jumps, and the wings do the rest.
      Object.assign(b, { vy: 4.2, v: Math.max(b.v, 4), beat: 1, flap: 0, y: floor + 0.05, stand: 0.45 });
      return;
    }
    b.v = near(b.v, d.forward * 1.1, 5 * dt);
    b.yaw -= d.side * 2.2 * dt;
    b.stand = near(b.stand, 1, 2.6 * dt);
    b.roll = near(b.roll, 0, 3 * dt);
    b.beat = near(b.beat, 0, 4 * dt);
    b.vy = 0;
    return;
  }
  const high = b.y - floor;
  const lands = high < 2.6 && d.up <= 0 && d.forward <= 0 && b.vy <= 0.3;
  const goal = lands ? 2.4 + high : -Math.sin(b.pitch) * 9 + ( d.run ? m.run : d.forward > 0 ? m.speed : d.forward < 0 ? m.glide! * 0.6 : m.glide!);
  b.v = near(b.v, Math.max(2.4, goal), 6.5 * dt);
  b.vs = 0;
  b.roll = near(b.roll, d.side * 0.68, dt * 2.4);
  b.yaw -= b.roll * m.steer! * Math.min(1.25, 8 / Math.max(5, b.v) + 0.35) * dt;
  const climb = Math.sin(b.pitch) * b.v + d.up * top * 0.42 - (lands ? 0.9 : 0.15);
  b.vy += (climb - b.vy) * (1 - Math.exp(-3.4 * dt));
  const works = d.up > 0 || d.run || d.forward > 0 || b.vy > 0.8 || lands ? 1 : 0;
  b.beat = near(b.beat, works * (lands ? 0.8 : 1), 2.6 * dt);
  b.stand = near(b.stand, high < 0.7 && lands ? 0.45 : 0, 2 * dt);
}

function step(b: Body, id: ExploreId, d: Drive, dt: number, place: Place) {
  const m = MODES[id];
  const floor = id === 'bird' ? (place.groundAt?.(b.x, b.z) ?? 0) + FEET : 0;
  const top = d.run ? m.run : m.speed;
  if (m.wheels) drive(b, d, dt, place, top);
  else if (id === 'bird') {
    fly(b, d, dt, floor, top, m);
    b.flap += dt * (7 + 7 * b.beat) * (d.run ? 1.25 : 1) * b.beat;
  } else {
    const len = Math.max(1, Math.hypot(d.forward, d.side));
    b.v += ((d.forward / len) * top - b.v) * (1 - Math.exp(-m.accel * dt));
    b.vs += ((d.side / len) * top - b.vs) * (1 - Math.exp(-m.accel * dt));
  }
  const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const flat = m.eye || b.stand > 0.5 ? 1 : Math.cos(b.pitch);
  const dx = (-s * b.v * flat + c * b.vs) * dt;
  const dz = (-c * b.v * flat - s * b.vs) * dt;
  const p = { x: b.x + dx, z: b.z + dz };
  if (m.eye && place.closed) {
    // Slide along the edge of the water. Head on, stop.
    const no = (x: number, z: number) => place.closed!(x, z, m.wheels ?? false) && !place.closed!(b.x, b.z, m.wheels ?? false);
    if (no(p.x, p.z)) {
      if (!no(p.x, b.z)) p.z = b.z;
      else if (!no(b.x, p.z)) p.x = b.x;
      else [p.x, p.z] = [b.x, b.z];
      b.v *= 1 - Math.min(1, dt * 6);
    }
  }
  if (m.eye) {
    const feet = near(b.y - b.air, (place.groundAt?.(p.x, p.z) ?? 0) + m.eye, dt * 1.6);
    if (id === 'walk') {
      if (d.up > 0 && b.air === 0) b.vy = JUMP;
      b.vy -= GRAVITY * dt;
      b.air = Math.max(0, b.air + b.vy * dt);
      if (b.air === 0) b.vy = 0;
    }
    b.y = feet + b.air;
  }
  else {
    b.y = Math.max(floor, Math.min(m.maxY ?? 200, b.y + b.vy * dt));
    if (b.y === floor && b.vy <= 0) b.stand = Math.max(b.stand, 0.55); // it has touched the ground
  }
  const before = { ...p };
  pushOut(p, m.eye ? b.air : b.y, m.radius, place.near(p.x, p.z));
  if (Math.hypot(p.x - before.x, p.z - before.z) > 0.6 * Math.abs(b.v) * dt && id !== 'walk') b.v *= 1 - Math.min(1, dt * 4); // a wall slows you
  p.x = Math.max(place.bounds.x0, Math.min(place.bounds.x1, p.x));
  p.z = Math.max(place.bounds.z0, Math.min(place.bounds.z1, p.z));
  b.walked += Math.hypot(p.x - b.x, p.z - b.z);
  b.x = p.x;
  b.z = p.z;
}

/** Look around. Pitch stops before straight up and straight down. */
export function look(b: Body, dx: number, dy: number) {
  b.yaw -= dx;
  b.pitch = Math.max(-1.35, Math.min(1.35, b.pitch - dy));
}

function inBox(o: Solid, x: number, y: number, z: number, m: number): boolean {
  if (y > o.h || y < (o.low ?? 0) - m) return false;
  if (o.turn) {
    const [ox, oz, c, n] = o.turn;
    [x, z] = [(x - ox) * c - (z - oz) * n, (x - ox) * n + (z - oz) * c];
  }
  return x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m;
}

/** How far the camera can stand behind the player before it meets a wall. */
export function clearBehind(b: Body, back: number, up: number, solids: (x: number, z: number) => readonly Solid[]): number {
  const [s, c] = [Math.sin(b.yaw) * Math.cos(b.pitch), Math.cos(b.yaw) * Math.cos(b.pitch)];
  for (let d = 0.3; d < back; d += 0.15) {
    const [x, y, z] = [b.x + s * d, b.y + up - Math.sin(b.pitch) * d, b.z + c * d];
    // A lamp post or a trunk may stand between you and the camera. A wall may not.
    if (solids(x, z).some((o) => o.x1 - o.x0 > 0.7 && o.z1 - o.z0 > 0.3 && inBox(o, x, y, z, 0.15))) return Math.max(0.3, d - 0.3);
  }
  return back;
}
