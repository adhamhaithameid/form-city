import { expect, test } from 'vitest';
import { PITCH } from '../world/units';
import { ENTER, ahead, boarding, call, canEnter, doorOf, noRide, park, stepRide, stopFor } from './ride';
import { startBody } from './camera/explore';

const open = () => false;
test('the car stops at the kerb of your block, looks the way of the traffic, and leaves the crossing free', () => {
  const only = (i: number, j: number) => i === 0 && j === 0;
  const at = stopFor(5, 14, 0, only, open);
  expect(at.z).toBeGreaterThan(PITCH / 2 - 3.2); // on the road, on your side
  expect(at.z).toBeLessThan(PITCH / 2);
  expect(ahead(at.yaw).x).toBeCloseTo(-1); // south of a block the traffic goes to -x
  expect(ahead(stopFor(14, 3, 0, only, open).yaw).z).toBeCloseTo(1);
  expect(ahead(stopFor(2, -14, 0, only, open).yaw).x).toBeCloseTo(1);
  expect(ahead(stopFor(-14, 2, 0, only, open).yaw).z).toBeCloseTo(-1);
  expect(Math.abs(stopFor(13, 15, 0, only, open).x)).toBeLessThan(9);
});
test('in the open land it comes to your side, and never into the water', () => {
  const at = stopFor(300, 300, 0, open, (x) => x > 301);
  expect(Math.hypot(at.x - 300, at.z - 300)).toBeCloseTo(2.2);
  expect(at.x).toBeLessThan(301);
});

test('the whole ride: it comes, sounds its horn two times, you get in, drive, and get out beside it', () => {
  const r = noRide();
  const stop = { x: 5, z: 13.2, yaw: Math.PI / 2 };
  call(r, stop, false);
  expect(canEnter(r, 5, 12.4)).toBe(false);
  const heard: string[] = [];
  let seconds = 0;
  const run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) { const h = stepRide(r, 1 / 60); if (h) heard.push(h); } };
  let last = Infinity;
  while (r.state === 'coming') {
    stepRide(r, 1 / 60);
    seconds += 1 / 60;
    const far = Math.hypot(r.car.x - stop.x, r.car.z - stop.z);
    expect(far).toBeLessThanOrEqual(last);
    last = far;
  }
  expect(seconds).toBeLessThan(7);
  expect(last).toBeLessThan(0.05);
  run(3);
  expect(heard).toEqual(['horn', 'horn']);
  const d = doorOf(r.car);
  expect(canEnter(r, d.x + 1, d.z)).toBe(true);
  expect(canEnter(r, d.x + 9, d.z)).toBe(false);

  Object.assign(r, { state: 'entering', t: 0, from: { x: d.x + 1, z: d.z, yaw: 0 } });
  expect(boarding(r)).toMatchObject({ inside: 0, door: 0, over: false });
  run(ENTER.open + 0.1);
  expect(boarding(r).door).toBeGreaterThan(0.9);
  run(1.2);
  expect(boarding(r)).toMatchObject({ inside: 1, over: true });
  expect(boarding(r).door).toBeCloseTo(0);
  expect(Math.hypot(boarding(r).you.x - r.car.x, boarding(r).you.z - r.car.z)).toBeLessThan(0.3);
  expect(heard.at(-1)).toBe('door');

  park(r, { ...startBody(100, 0.7, 40, 1), v: 3 });
  Object.assign(r, { state: 'leaving', t: 0 });
  expect(boarding(r).inside).toBe(1);
  run(ENTER.done);
  const end = boarding(r);
  expect(end).toMatchObject({ inside: 0, over: true });
  expect(Math.hypot(end.you.x - 100, end.you.z - 40)).toBeCloseTo(0.78, 1);
});
test('with no motion the car is there at once', () => {
  const r = noRide();
  call(r, { x: 1, z: 2, yaw: 0 }, true);
  expect(r.state).toBe('waiting');
  expect([r.car.x, r.car.z]).toEqual([1, 2]);
});
