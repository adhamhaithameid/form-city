import { expect, test } from 'vitest';
import { PITCH } from '../../world/units';
import { clearBehind, look, move, pushOut, startBody, type Drive, type Place, type Solid, viewAngle } from './explore';

const still: Drive = { forward: 0, side: 0, up: 0, run: false };
const go: Drive = { ...still, forward: 1 };
const wall: Solid = { x0: -2, x1: 2, z0: -10, z1: -8, h: 10 };
const place: Place = { near: () => [wall], built: (i, j) => i === 0 && j === 0, bounds: { x0: -100, x1: 100, z0: -100, z1: 100 } };
const run = (b: ReturnType<typeof startBody>, id: Parameters<typeof move>[1], d: Drive, seconds: number, p = place, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) move(b, id, d, dt, p); return b; };

test('you walk forward, and a wall stops you, also with very long frames', () => {
  for (const dt of [1 / 60, 0.1, 0.5]) {
    const b = run(startBody(0, 0.7, 0, 0), 'walk', go, 8, place, dt);
    expect(b.z).toBeLessThan(-7);
    expect(b.z).toBeGreaterThanOrEqual(wall.z1);
  }
});

test('you slide along a wall and do not stick', () => {
  const b = run(startBody(0, 0.7, -7.5, 0), 'walk', { ...go, side: 0.6 }, 4);
  expect(b.x).toBeGreaterThan(2);
});

const street = { ...place, near: () => [], built: () => true };
const atStreet = () => startBody(0, 0.7, PITCH / 2 - 1.6, Math.PI / 2);
test('a car speeds up, brakes much faster than it rolls out, and goes back slowly', () => {
  const b = run(atStreet(), 'car', go, 3, street);
  expect(b.v).toBeGreaterThan(8);
  expect(run({ ...b }, 'car', still, 0.5, street).v).toBeGreaterThan(b.v * 0.7);
  expect(run({ ...b }, 'car', { ...still, forward: -1 }, 0.5, street).v).toBeLessThan(b.v * 0.3);
  expect(run(atStreet(), 'car', { ...still, forward: -1 }, 5, street).v).toBeCloseTo(-12 * 0.3);
});

test('the front wheels need speed to turn a car, and a fast car takes a wider bend', () => {
  const side = { ...still, side: 1 };
  expect(run(atStreet(), 'car', side, 1, street).yaw).toBe(Math.PI / 2);
  const bend = (v: number) => { const b = { ...atStreet(), v, steer: 1 }; move(b, 'car', { ...go, side: 1 }, 0.02, street); return v / Math.abs((b.yaw - Math.PI / 2) / 0.02); };
  expect(bend(12)).toBeGreaterThan(bend(3) * 2);
});

test('grass is slow for a car, and it never goes into the water', () => {
  const grass = run(startBody(0, 0.7, 0, 0), 'car', go, 6, { ...place, near: () => [], built: () => false });
  expect(grass.v).toBeLessThan(7);
  const lake: Place = { ...street, closed: (x, _z, car) => car && x < -4 };
  for (const face of [Math.PI / 2, 1.2, 2]) expect(run({ ...atStreet(), yaw: face }, 'car', go, 6, lake).x).toBeGreaterThanOrEqual(-4);
});

test('a thing that is turned pushes you out on its own sides', () => {
  const plank: Solid = { x0: -3, x1: 3, z0: -0.1, z1: 0.1, h: 1, turn: [0, 0, Math.SQRT1_2, Math.SQRT1_2] };
  const p = { x: 0.1, z: 0.1 };
  pushOut(p, 0, 0.3, [plank]);
  // The plank lies from (-,+) to (+,-), so the nearest free place is across it.
  expect(Math.hypot(p.x, p.z)).toBeCloseTo(0.4);
  expect(p.x).toBeCloseTo(p.z);
  const high = { x: 0, z: 0 };
  pushOut(high, 5, 0.3, [plank]);
  expect(high).toEqual({ x: 0, z: 0 }); // you fly over it
});

test('a bird goes up and down with the keys, and it stays between the ground and the ceiling', () => {
  const b = startBody(20, 30, 20, 0);
  expect(run(b, 'bird', { ...still, up: 1 }, 2).y).toBeGreaterThan(35);
  expect(run(b, 'bird', { ...still, up: 1 }, 60).y).toBe(170);
});

test('a jump goes up, comes down to the same height, and needs the ground', () => {
  const b = startBody(20, 0.72, 20, 0);
  const jump = { ...still, up: 1 };
  let top = 0;
  for (let i = 0; i < 12; i++) { move(b, 'walk', jump, 1 / 30, place); top = Math.max(top, b.y); }
  expect(top).toBeGreaterThan(1);
  expect(top).toBeLessThan(1.3);
  expect(run(b, 'walk', still, 1).y).toBeCloseTo(0.72);
});

test('Shift makes each way to move faster', () => {
  for (const id of ['walk', 'car', 'bird'] as const) {
    const far = (d: Drive) => { const b = run(startBody(0, 30, PITCH / 2 - 1.6, Math.PI / 2), id, d, 4, { ...place, built: () => true, near: () => [], bounds: { x0: -999, x1: 999, z0: -999, z1: 999 } }); return Math.hypot(b.x, b.z - (PITCH / 2 - 1.6)); };
    expect(far({ ...go, run: true })).toBeGreaterThan(far(go) * 1.05);
  }
});

test('a bird in the air never stops: it beats its wings to climb, and it glides when you let go', () => {
  const b = run(startBody(20, 40, 20, 0), 'bird', { ...still, forward: -1 }, 5);
  expect(b.v).toBeGreaterThan(2);
  run(b, 'bird', { ...still, up: 1 }, 1);
  expect(b.beat).toBe(1);
  const was = b.flap;
  run(b, 'bird', still, 3);
  expect(b.flap).toBeGreaterThan(was);
  expect(b.beat).toBe(0);
});

test('a bird leans into a bend, and dives faster than it glides', () => {
  const b = run(startBody(20, 40, 20, 0), 'bird', { ...still, side: 1 }, 1);
  expect(b.roll).toBeGreaterThan(0.5);
  expect(b.yaw).toBeLessThan(-0.5);
  const dive = run({ ...startBody(20, 150, 20, 0), pitch: -0.6 }, 'bird', still, 2);
  expect(dive.v).toBeGreaterThan(run(startBody(20, 150, 20, 0), 'bird', still, 2).v + 0.5);
});

test('a bird lands on its feet, walks, and flies off again', () => {
  const lawn: Place = { ...place, near: () => [], groundAt: () => 0.3 };
  const b = run(startBody(20, 4, 20, 0), 'bird', { ...still, up: -1 }, 5, lawn);
  expect(b.stand).toBe(1);
  expect(b.y).toBeCloseTo(0.5);
  expect(b.v).toBeCloseTo(0);
  expect(b.beat).toBe(0);
  const z = b.z;
  run(b, 'bird', go, 2, lawn);
  expect(z - b.z).toBeGreaterThan(1.5);
  expect(b.y).toBeCloseTo(0.5);
  run(b, 'bird', { ...still, up: 1 }, 2, lawn);
  expect(b.stand).toBe(0);
  expect(b.y).toBeGreaterThan(3);
});

test('nobody leaves the world, and looking up stops before straight up', () => {
  const b = run(startBody(50, 0.7, 0, -Math.PI / 2), 'walk', { ...go, run: true }, 60);
  expect(b.x).toBeLessThanOrEqual(100);
  look(b, 0, -100);
  expect(b.pitch).toBeLessThan(Math.PI / 2);
});

test('the camera behind the player comes closer when a wall is there', () => {
  expect(clearBehind(startBody(0, 0.7, -11, 0), 3, 0.5, () => [wall])).toBeLessThan(1.2);
  expect(clearBehind(startBody(40, 0.7, 40, 0), 3, 0.5, () => [wall])).toBe(3);
});

test('an upright phone gets a wider view, and a wide screen keeps the setting', () => {
  expect(viewAngle(65, 16 / 9)).toBe(65);
  expect(viewAngle(65, 0.5)).toBeGreaterThan(80);
  expect(viewAngle(65, 0.1)).toBe(86); // never a fish eye
  expect(viewAngle(90, 0.1)).toBe(90);
});
