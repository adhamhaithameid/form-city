import { expect, test } from 'vitest';
import { LOOP, along, green, makeFleet, stepTraffic, type Loop } from './traffic';
import { LANE, PITCH, ROAD } from './units';

const loops: Loop[] = [[0, 0], [1, 0], [0, 1], [1, 1], [3, 0]].map(([i, j]) => ({ x: i! * PITCH, z: j! * PITCH, i: i!, j: j! }));

test('a loop stays on the asphalt, in the lane beside its block, with no jump', () => {
  let last = along({ x: 0, z: 0 }, 0);
  last = { ...last };
  for (let s = 0; s <= LOOP; s += 0.1) {
    const p = along({ x: 0, z: 0 }, s);
    const out = Math.max(Math.abs(p.x), Math.abs(p.z));
    expect(out).toBeLessThanOrEqual(PITCH / 2 - LANE + 1e-9); // never over the centre line
    expect(out).toBeGreaterThan(PITCH / 2 - ROAD); // never on the sidewalk
    expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.11);
    last = { ...p };
  }
});

test('five minutes of traffic: no car goes back, leaves its lane, or touches another', () => {
  const cars = makeFleet(loops, 90);
  expect(cars.length).toBeGreaterThan(8);
  const dt = 1 / 30;
  let moved = 0;
  let bad = 0;
  for (let f = 0; f < 5 * 60 * 30; f++) {
    const before = cars.map((c) => c.s);
    stepTraffic(cars, loops, f * dt, dt);
    cars.forEach((c, i) => {
      if (c.v < 0) bad++;
      moved += (c.s - before[i]! + LOOP) % LOOP;
    });
    for (const a of cars)
      for (const b of cars) {
        if (a === b || a.loop !== b.loop) continue;
        const gap = (((b.s - a.s) % LOOP) + LOOP) % LOOP;
        if (Math.min(gap, LOOP - gap) < (a.len + b.len) / 2 - 0.05) bad++;
      }
  }
  expect(bad).toBe(0);
  expect(moved / cars.length).toBeGreaterThan(300); // they do drive
});

test('cars stop at a red light', () => {
  const one = [loops[0]!];
  const car = { ...makeFleet(one, 1)[0]!, s: 20, v: 5, len: 2 };
  const red = Array.from({ length: 200 }, (_, i) => i / 5).find((t) => [0, 1, 2, 3].every((k) => !green(one[0]!, 0, t + k)))!;
  for (let f = 0; f < 300; f++) stepTraffic([car], one, red, 1 / 30); // the clock stands still at red
  expect(car.v).toBeLessThan(0.05);
  expect(car.s).toBeLessThan(LOOP / 4);
});
