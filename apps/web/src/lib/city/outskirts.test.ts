import type { CitySpec } from '@form-city/city';
import { describe, expect, test } from 'vitest';
import { PITCH } from '../world/units';
import { BANK, BOATS, FAR, boatAt, dressOutskirts, dry, planOutskirts, riverAt, roadCar, roadCount, roadHeight, trainAt, tramAt } from './outskirts';
import { planWorld } from './world';

const city = (w: number, d: number): CitySpec => ({
  version: 3, bounds: { w, d }, legend: { mode: 'share', perFloor: 4, text: '' },
  districts: Array.from({ length: w }, (_, x) => ({ id: `s${x}`, title: `S${x}`, x, z: 0, w: 1, d })),
  buildings: Array.from({ length: w * d }, (_, i) => ({ questionId: `q${i}`, districtId: `s${i % w}`, kind: 'single', archetype: 'residential.house', x: i % w, z: Math.floor(i / w), seed: i, units: [{ optionId: 'o', floors: 5 }] }))
});
const SIZES = [[1, 1], [5, 2], [3, 6], [9, 9]] as const;

describe.each(SIZES)('a city of %i x %i', (w, d) => {
  const c = city(w, d);
  const land = planOutskirts(c);
  const inCity = (x: number, z: number) => x > -PITCH / 2 && x < (w - 0.5) * PITCH && z > -PITCH / 2 && z < (d - 0.5) * PITCH;
  const inLake = (x: number, z: number) => Math.hypot(x - land.lake.x, (z - land.lake.z) * 1.15) < land.lake.r;

  test('water, road, and rails never enter the city, and they do not meet the lake', () => {
    for (let z = -400; z < 600; z += 5) expect(riverAt(land.river, z) + land.river.half).toBeLessThan(-PITCH / 2 - 5);
    expect(land.road.z).toBeLessThan(-PITCH / 2 - 10);
    expect(land.rail.z).toBeLessThan(land.road.z - 10);
    for (let x = -300; x < 600; x += 5) for (const z of [land.road.z, land.rail.z]) expect(inLake(x, z)).toBe(false);
    expect(land.tram.z).toBeGreaterThan((d - 0.5) * PITCH + 8);
  });

  test('no tree stands on water, on a road, or on rails', () => {
    const plants = planWorld(c).props.filter((p) => /^(tree|bush|grass|flowers|rock)/.test(p.model) && p.model !== 'tree.palm' && !inCity(p.x, p.z));
    expect(plants.length).toBeGreaterThan(50);
    const wet = plants.filter((p) => !dry(land, p.x, p.z, 0));
    expect(wet.map((p) => `${p.model} ${p.x.toFixed(0)},${p.z.toFixed(0)}`)).toEqual([]);
  });

  test('ten minutes: cars keep to their lane and apart, the tram stays on its track, and boats stay on the lake', () => {
    const n = roadCount(false);
    let last = tramAt(land, 0);
    for (let t = 0; t < 600; t += 0.5) {
      const cars = Array.from({ length: n }, (_, i) => roadCar(land, i, n, t));
      for (const a of cars) {
        expect(Math.abs(a.x)).toBeLessThanOrEqual(FAR);
        expect(a.y).toBeCloseTo(roadHeight(land, a.x));
        for (const b of cars) if (a !== b && a.z === b.z && Math.abs(a.x) < FAR - 20 && Math.abs(b.x) < FAR - 20) expect(Math.abs(a.x - b.x)).toBeGreaterThan(6);
      }
      const x = tramAt(land, t);
      expect(x).toBeGreaterThan(land.tram.x0 + 4.5);
      expect(x).toBeLessThan(land.tram.x1 - 4.5);
      expect(Math.abs(x - last)).toBeLessThan(6); // it drives, it does not jump
      last = x;
      for (let i = 0; i < BOATS; i++) { const b = boatAt(land, i, t); expect(inLake(b.x, b.z)).toBe(true); }
    }
  });
});

test('a car on the bridge is over the water, and on the ground everywhere else', () => {
  const land = planOutskirts(city(3, 2));
  const x = riverAt(land.river, land.road.z);
  expect(roadHeight(land, x)).toBeGreaterThan(1.2);
  expect(roadHeight(land, x - 30)).toBe(0);
  expect(roadHeight(land, land.road.spur)).toBe(0);
});

test('the train comes, waits at the halt, and leaves', () => {
  const land = planOutskirts(city(3, 2));
  const places = Array.from({ length: 226 }, (_, i) => trainAt(land, i / 2));
  expect(places.filter((p) => p === land.rail.halt).length).toBeGreaterThan(16);
  expect(Math.max(...places)).toBeLessThanOrEqual(FAR);
  expect(Math.min(...places)).toBeGreaterThanOrEqual(-FAR);
});

test('there is a bridge for each road, one for the rails, and one for people, all over the river', () => {
  const land = planOutskirts(city(4, 3));
  const bridges = dressOutskirts(land).filter((p) => p.model.startsWith('bridge'));
  expect(bridges.map((b) => b.model).sort()).toEqual(['bridge.foot', 'bridge.rail', 'bridge.road', 'bridge.road']);
  for (const b of bridges) expect(b.x).toBeCloseTo(riverAt(land.river, b.z));
  expect(bridges.find((b) => b.model === 'bridge.rail')!.y).toBe(BANK);
});
