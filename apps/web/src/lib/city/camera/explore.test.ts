import { expect, test } from 'vitest';
import { PITCH } from '../../world/units';
import { clearBehind, look, move, onRoad, startBody, type Drive, type Place, type Solid, viewAngle } from './explore';

const still: Drive = { forward: 0, side: 0, up: 0, run: false };
const go: Drive = { ...still, forward: 1 };
const wall: Solid = { x0: -2, x1: 2, z0: -10, z1: -8, h: 10 };
const place: Place = { solids: [wall], built: (i, j) => i === 0 && j === 0, bounds: { x0: -100, x1: 100, z0: -100, z1: 100 } };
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

test('a car never leaves the road, whatever the driver does', () => {
  const b = startBody(0, 0.7, PITCH / 2 - 1.6, Math.PI / 2);
  let far = 0;
  for (let f = 0; f < 3000; f++) {
    move(b, 'car', { forward: 1, side: Math.sin(f / 40), up: 0, run: f % 200 > 100 }, 1 / 30, place);
    expect(onRoad(b.x, b.z, place.built)).toBe(true);
    far = Math.max(far, Math.abs(b.x));
  }
  expect(far).toBeGreaterThan(5);
});

test('a drone hovers when you let go, and it stays between the ground and the ceiling', () => {
  const b = run(startBody(20, 30, 20, 0), 'drone', go, 2);
  run(b, 'drone', still, 6);
  expect(Math.abs(b.v)).toBeLessThan(0.05);
  expect(run(b, 'drone', { ...still, up: -1 }, 30).y).toBeGreaterThan(0.5);
  expect(run(b, 'drone', { ...still, up: 1 }, 60).y).toBeLessThanOrEqual(160);
});

test('a bird never stops', () => {
  const b = run(startBody(20, 40, 20, 0), 'bird', { ...still, forward: -1 }, 5);
  expect(b.v).toBeGreaterThan(5);
});

test('nobody leaves the world, and looking up stops before straight up', () => {
  const b = run(startBody(50, 0.7, 0, -Math.PI / 2), 'walk', { ...go, run: true }, 60);
  expect(b.x).toBeLessThanOrEqual(100);
  look(b, 0, -100);
  expect(b.pitch).toBeLessThan(Math.PI / 2);
});

test('the camera behind the player comes closer when a wall is there', () => {
  expect(clearBehind(startBody(0, 0.7, -11, 0), 3, 0.5, [wall])).toBeLessThan(1.2);
  expect(clearBehind(startBody(40, 0.7, 40, 0), 3, 0.5, [wall])).toBe(3);
});

test('an upright phone gets a wider view, and a wide screen keeps the setting', () => {
  expect(viewAngle(65, 16 / 9)).toBe(65);
  expect(viewAngle(65, 0.5)).toBeGreaterThan(80);
  expect(viewAngle(65, 0.1)).toBe(86); // never a fish eye
  expect(viewAngle(90, 0.1)).toBe(90);
});
