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
  /** Distance walked: it moves the legs. */
  walked: number;
}

interface Spec {
  /** Height of the eyes over the ground, for modes that stay on it. */
  eye?: number;
  radius: number;
  speed: number;
  run: number;
  accel: number;
  /** Turns with the side keys, like a wheel. */
  steer?: number;
  /** Never slower than this. */
  glide?: number;
  minY?: number;
  maxY?: number;
  /** Stays on the asphalt. */
  road?: boolean;
  /** Distance and height of the camera behind the player. */
  chase: [back: number, up: number];
}

export const MODES: Record<ExploreId, Spec> = {
  walk: { eye: 0.72, radius: 0.28, speed: 2.4, run: 5.6, accel: 9, chase: [2.3, 0.5] },
  car: { eye: 0.72, radius: 0.6, speed: 12, run: 22, accel: 3, steer: 1.6, road: true, chase: [4.6, 1.35] },
  bird: { radius: 0.5, speed: 15, run: 34, accel: 1.8, steer: 1.1, glide: 7, minY: 1.2, maxY: 170, chase: [2.8, 0.7] }
};

/** A jump of a person: about 0.4 units, a little more than in the real world. */
const GRAVITY = 10;
const JUMP = 2.9;

export const startBody = (x: number, y: number, z: number, yaw: number): Body => ({ x, y, z, yaw, pitch: 0, v: 0, vs: 0, vy: 0, roll: 0, air: 0, walked: 0 });

/** Is this point on asphalt? `open(i, j)` says if block (i, j) is built, so a road runs beside it. */
export function onRoad(x: number, z: number, built: (i: number, j: number) => boolean, margin = 0.5): boolean {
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
function pushOut(p: { x: number; z: number }, y: number, r: number, solids: readonly Solid[]) {
  for (const s of solids) {
    if (y > s.h + 0.2 || p.x < s.x0 - r || p.x > s.x1 + r || p.z < s.z0 - r || p.z > s.z1 + r) continue;
    const nx = Math.max(s.x0, Math.min(p.x, s.x1));
    const nz = Math.max(s.z0, Math.min(p.z, s.z1));
    const [dx, dz] = [p.x - nx, p.z - nz];
    const d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-6) {
      p.x = nx + (dx / d) * r;
      p.z = nz + (dz / d) * r;
      continue;
    }
    // Inside the box: leave by the nearest side.
    const sides = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z];
    const k = sides.indexOf(Math.min(...sides));
    if (k === 0) p.x = s.x0 - r;
    else if (k === 1) p.x = s.x1 + r;
    else if (k === 2) p.z = s.z0 - r;
    else p.z = s.z1 + r;
  }
}

const near = (v: number, goal: number, step: number) => v + Math.max(-step, Math.min(step, goal - v));

export interface Place {
  solids: readonly Solid[];
  built: (i: number, j: number) => boolean;
  /** The ground is a little higher on a site than on a street. */
  groundAt?: (x: number, z: number) => number;
  /** The edge of the world that you can reach. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

/** One step. Long frames are cut into short ones, so nobody can pass through a wall. */
export function move(b: Body, id: ExploreId, d: Drive, dt: number, place: Place) {
  const steps = Math.max(1, Math.ceil(dt / 0.02));
  for (let i = 0; i < steps; i++) step(b, id, d, dt / steps, place);
}

function step(b: Body, id: ExploreId, d: Drive, dt: number, place: Place) {
  const m = MODES[id];
  const top = d.run ? m.run : m.speed;
  if (m.steer) {
    // A wheel turns only while it rolls. In reverse it turns the other way.
    const grip = m.glide ? 1 : Math.max(-1, Math.min(1, b.v / 3));
    b.yaw -= d.side * m.steer * grip * dt;
    const goal = m.glide ? Math.max(m.glide, m.glide + (d.run ? 1 : d.forward) * (top - m.glide)) : d.forward * (d.forward < 0 ? top * 0.35 : top);
    b.v = near(b.v, goal, (Math.abs(goal) < Math.abs(b.v) ? m.accel * 2.2 : m.accel) * dt * 3);
    b.vs = 0;
    b.roll = near(b.roll, d.side * grip * (m.road ? 0.03 : 0.38), dt * 1.8);
  } else {
    const len = Math.max(1, Math.hypot(d.forward, d.side));
    b.v += ((d.forward / len) * top - b.v) * (1 - Math.exp(-m.accel * dt));
    b.vs += ((d.side / len) * top - b.vs) * (1 - Math.exp(-m.accel * dt));
  }
  const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const flat = m.eye ? 1 : Math.cos(b.pitch);
  const dx = (-s * b.v * flat + c * b.vs) * dt;
  const dz = (-c * b.v * flat - s * b.vs) * dt;
  const p = { x: b.x + dx, z: b.z + dz };
  if (m.road && !onRoad(p.x, p.z, place.built)) {
    // Slide along the kerb. Head on, stop.
    if (onRoad(p.x, b.z, place.built)) p.z = b.z;
    else if (onRoad(b.x, p.z, place.built)) p.x = b.x;
    else {
      p.x = b.x;
      p.z = b.z;
      b.v *= 0.2;
    }
    b.v *= 1 - Math.min(1, dt * 1.5);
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
    const climb = Math.sin(b.pitch) * b.v + d.up * top * 0.6;
    b.vy += (climb - b.vy) * (1 - Math.exp(-4 * dt));
    b.y = Math.max(m.minY ?? 0, Math.min(m.maxY ?? 200, b.y + b.vy * dt));
  }
  const before = { ...p };
  pushOut(p, m.eye ? 0 : b.y, m.radius, place.solids);
  if (Math.hypot(p.x - before.x, p.z - before.z) > 0.6 * Math.abs(b.v) * dt && m.steer) b.v *= 1 - Math.min(1, dt * 4); // a wall slows you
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

/** How far the camera can stand behind the player before it meets a wall. */
export function clearBehind(b: Body, back: number, up: number, solids: readonly Solid[]): number {
  const [s, c] = [Math.sin(b.yaw) * Math.cos(b.pitch), Math.cos(b.yaw) * Math.cos(b.pitch)];
  for (let d = 0.3; d < back; d += 0.15) {
    const [x, y, z] = [b.x + s * d, b.y + up - Math.sin(b.pitch) * d, b.z + c * d];
    if (solids.some((o) => y < o.h && x > o.x0 - 0.15 && x < o.x1 + 0.15 && z > o.z0 - 0.15 && z < o.z1 + 0.15)) return Math.max(0.3, d - 0.3);
  }
  return back;
}
