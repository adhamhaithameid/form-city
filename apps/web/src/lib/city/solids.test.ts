import { expect, test } from 'vitest';
import type { CitySpec } from '@form-city/city';
import { MODEL_NAMES, model } from '../world/catalog';
import { ROAD } from '../world/units';
import { pushOut } from './camera/explore';
import { makeField, partsOf, solidsOf } from './solids';
import { makeTerrain } from './terrain';
import { FOOT_BRIDGE, onTime, planOutskirts, railPace, riverAt, roadCar, stepRoad } from './outskirts';
import { coreOf } from './wilds';
import { LOOP, along, makeFleet, stepTraffic } from '../world/traffic';

const city: CitySpec = { version: 3, bounds: { w: 2, d: 2 }, legend: { mode: 'share', perFloor: 4, text: '' }, districts: [{ id: 's', title: 'S', x: 0, z: 0, w: 2, d: 2 }], buildings: [0, 1, 2, 3].map((i) => ({ questionId: `q${i}`, districtId: 's', kind: 'single', archetype: 'residential.house', x: i % 2, z: i >> 1, seed: i, units: [{ optionId: 'o', floors: 5 }] })) };

test('every model that stands in the way is solid, and no part is larger than the model', () => {
  const open = MODEL_NAMES.filter((n) => partsOf(n).length === 0);
  for (const n of ['house.flats', 'bench', 'lamp', 'fountain', 'tree.oak', 'car.sedan', 'bus', 'bin', 'statue', 'pylon', 'fence', 'hedge', 'dog'] as const) expect(open).not.toContain(n);
  for (const n of ['grass', 'flowers', 'bridge.road', 'tram.track'] as const) expect(open).toContain(n);
  for (const n of MODEL_NAMES) for (const p of partsOf(n)) {
    const b = model(n).boundingBox!;
    if (n.startsWith('tree.')) continue;
    expect(p.x0).toBeGreaterThanOrEqual(b.min.x - 1e-6);
    expect(p.z1).toBeLessThanOrEqual(b.max.z + 1e-6);
  }
});

test('you walk through a gate, and not through its pillars', () => {
  const near = makeField(solidsOf({ model: 'gate', x: 40, z: 8, ry: Math.PI / 2 }));
  const at = (x: number, z: number) => { const p = { x, z }; pushOut(p, 0, 0.28, near(x, z)); return p; };
  expect(at(40, 8)).toEqual({ x: 40, z: 8 });
  expect(Math.hypot(at(40, 14.6).x - 40, at(40, 14.6).z - 14.6)).toBeGreaterThan(0.3);
});

test('the bridges carry you over the river, and the water stops you beside them', () => {
  const land = planOutskirts(city);
  const t = makeTerrain(land, FOOT_BRIDGE, coreOf(land, city.bounds));
  for (const z of [land.road.z, land.south.z, FOOT_BRIDGE]) {
    const x = riverAt(land.river, z);
    expect(t.wet(x, z)).toBe(false);
    expect(t.height(x, z)).toBeGreaterThan(1);
    expect(t.wet(x, z + ROAD + 6)).toBe(true);
    // The way up has no step.
    for (let d = -30; d < 30; d += 0.1) expect(Math.abs(t.height(x + d, z) - t.height(x + d + 0.1, z))).toBeLessThan(0.07);
  }
  expect(t.wet(land.lake.x, land.lake.z)).toBe(true);
  expect(t.paved(0, land.south.z)).toBe(true);
  expect(t.paved(0, land.south.z + 12)).toBe(false);
});

const FAR_ENOUGH = 0.9; // units between the side or the front of a vehicle and a person
test('a city car stops in front of a person who steps on the road, and drives on after that', () => {
  const loops = [{ x: 0, z: 0, i: 0, j: 0 }];
  const cars = makeFleet(loops, 9);
  for (let f = 0; f < 600; f++) stepTraffic(cars, loops, f / 30, 1 / 30);
  for (const where of [3, 20, 47, 80]) {
    const p = along(loops[0], where);
    const you = { x: p.x, z: p.z, r: 0.3 };
    // Nobody can stop for a person who falls from the sky onto the bonnet: only cars that are away from that place count.
    const apart = (c: (typeof cars)[number]) => { const q = along(loops[0], c.s); return Math.hypot(q.x - you.x, q.z - you.z) - c.len / 2; };
    const count = cars.filter((c) => apart(c) > 2);
    let least = Infinity;
    for (let f = 0; f < 1500; f++) { stepTraffic(cars, loops, 20 + f / 30, 1 / 30, you); for (const c of count) least = Math.min(least, apart(c)); }
    expect(least).toBeGreaterThan(FAR_ENOUGH);
    const before = cars.map((c) => c.s);
    for (let f = 0; f < 900; f++) stepTraffic(cars, loops, 70 + f / 30, 1 / 30);
    expect(cars.some((c, i) => Math.abs(c.s - before[i]!) % LOOP > 5)).toBe(true);
  }
});

test('on the country road the cars stop for you, keep apart, and catch up with their plan', () => {
  const land = planOutskirts(city);
  const n = 14;
  const list = onTime(n);
  const you = { x: 40, z: roadCar(land, 0, n, 0).z, r: 0.3 };
  let clock = 0;
  let least = Infinity;
  for (let f = 0; f < 60 * 30; f++) {
    stepRoad(list, land, (clock += 1 / 30), 1 / 30, false, you);
    const at = list.map((c, i) => roadCar(land, i, n, clock, false, c.late));
    for (const [i, a] of at.entries()) {
      if (a.z === you.z && a.x < you.x) least = Math.min(least, you.x - a.x);
      for (const [k, b] of at.entries()) if (k !== i && a.z === b.z && Math.abs(a.x) < 600 && Math.abs(b.x) < 600) expect(Math.abs(a.x - b.x)).toBeGreaterThan(5);
    }
  }
  expect(least).toBeGreaterThan(2 + FAR_ENOUGH);
  expect(Math.max(...list.map((c) => c.late))).toBeGreaterThan(100);
  for (let f = 0; f < 400 * 30; f++) stepRoad(list, land, (clock += 1 / 30), 1 / 30, false, null);
  expect(list.every((c) => c.late === 0)).toBe(true);
});

test('a tram stops before you, and not when you stand beside the track', () => {
  const ride = (z: number) => { let [x, pace] = [0, 1]; for (let f = 0; f < 600; f++) { pace = railPace(pace, 1 / 30, x, 1, 3, 0, { x: 40, z, r: 0.3 }); x += (6 * pace) / 30; } return x; };
  expect(40 - ride(0) - 3).toBeGreaterThan(FAR_ENOUGH);
  expect(ride(4)).toBeGreaterThan(100);
});
