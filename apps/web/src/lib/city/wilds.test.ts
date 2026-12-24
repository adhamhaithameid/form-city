import { expect, test } from 'vitest';
import type { CitySpec } from '@form-city/city';
import { ROAD } from '../world/units';
import { dry, planOutskirts, riverAt } from './outskirts';
import { NET, WORLD, netRoad, planWilds, strip, stripAt } from './wilds';

const city = (floors: number): CitySpec => ({ version: 3, bounds: { w: 3, d: 2 }, legend: { mode: 'share', perFloor: 4, text: '' }, districts: [{ id: 's', title: 'S', x: 0, z: 0, w: 3, d: 2 }], buildings: [0, 1, 2, 3].map((i) => ({ questionId: `q${i}`, districtId: 's', kind: 'single', archetype: 'residential.house', x: i % 3, z: Math.floor(i / 3), seed: i, units: [{ optionId: 'o', floors }] })) });
const land = planOutskirts(city(5));
const wilds = planWilds(land, { w: 3, d: 2 });

test('the strips of the net have no hole, and each road is the border of two of them', () => {
  for (let i = -4; i < 5; i++) expect(strip(i, 10, 700)[1]).toBe(strip(i + 1, 10, 700)[0]);
  for (let v = -900; v < 1800; v += 7) {
    const [lo, hi] = strip(stripAt(v, 10, 700), 10, 700);
    expect(v).toBeGreaterThanOrEqual(lo);
    expect(v).toBeLessThanOrEqual(hi);
    expect([lo, hi]).toContain(netRoad(v, 10, 700));
  }
});

test('the same place always has the same land, and the answers never change it', () => {
  const other = planWilds(planOutskirts(city(25)), { w: 3, d: 2 });
  other.near(-2000, 3000, 400); // come from another side
  expect(other.near(900, -700, 400)).toEqual(wilds.near(900, -700, 400));
});

test('there is land in every direction, to the edge of the world, and it has all its kinds', () => {
  const kinds = new Set<string>();
  for (let x = -WORLD; x <= WORLD; x += 800) for (let z = -WORLD; z <= WORLD; z += 800) {
    const pieces = wilds.near(x, z, 200);
    if (Math.hypot(x, z) > 900) expect(pieces.flatMap((p) => p.props).length).toBeGreaterThan(10);
    for (const p of pieces) kinds.add(p.kind);
  }
  expect([...kinds].sort()).toEqual(['energy', 'farm', 'forest', 'lake', 'meadow', 'mountains', 'town', 'village']);
});

test('nothing stands on a road, on the rails, in the river, or in a lake', () => {
  const small = /^(reeds|pier|rowboat|sailboat|turbine.rotor)/;
  for (const [x, z] of [[0, 900], [900, 0], [-900, -900], [-60, 2500], [3000, 2000]]) {
    const pieces = wilds.near(x!, z!, 500);
    const lakes = pieces.flatMap((p) => p.lake ?? []);
    for (const p of pieces.flatMap((q) => q.props)) {
      if (small.test(p.model)) continue;
      const where = `${p.model} ${p.x.toFixed(0)},${p.z.toFixed(0)}`;
      expect(Math.min(Math.abs(p.x - netRoad(p.x, wilds.core.x0, wilds.core.x1)), Math.abs(p.z - netRoad(p.z, wilds.core.z0, wilds.core.z1))), where).toBeGreaterThan(ROAD);
      expect(dry(land, p.x, p.z, 0), where).toBe(true);
      expect(lakes.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < l.r * 0.95), where).toBe(false);
    }
  }
});

test('a bridge stands where a road of the net meets the river, and a crossing where it meets the rails', () => {
  const far = wilds.crossings(land.river.x, wilds.core.z1 + 3 * NET, 400).filter((p) => p.model === 'bridge.road');
  expect(far.length).toBeGreaterThan(1);
  for (const b of far) { expect(b.x).toBeCloseTo(riverAt(land.river, b.z)); expect(netRoad(b.z, wilds.core.z0, wilds.core.z1)).toBe(b.z); }
  const rails = wilds.crossings(wilds.core.x1 + NET, land.rail.z, 400).filter((p) => p.model === 'rail.crossing');
  expect(rails.length).toBeGreaterThan(1);
  for (const r of rails) expect(netRoad(r.x, wilds.core.x0, wilds.core.x1)).toBe(r.x);
});
