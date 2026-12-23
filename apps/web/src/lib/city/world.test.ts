import type { CitySpec } from '@form-city/city';
import { expect, test } from 'vitest';
import { PITCH, ROAD, WALK } from '../landing/common';
import { boxesOf } from './boxes';
import { facadeOf } from './stage';
import { BUILT, OPEN, PARK, avenueOpen, blockMap, planWorld, streetOpen } from './world';

/** Seven questions in two districts, as in the sample survey, with one empty lot. */
const city = (floors = 5): CitySpec => ({
  version: 3,
  bounds: { w: 5, d: 2 },
  legend: { mode: 'share', perFloor: 4, text: '' },
  districts: [
    { id: 'a', title: 'A', x: 0, z: 0, w: 2, d: 2 },
    { id: 'b', title: 'B', x: 3, z: 0, w: 2, d: 2 }
  ],
  buildings: [[0, 0], [1, 0], [0, 1], [1, 1], [3, 0], [4, 0], [3, 1]].map(([x, z], i) => ({
    questionId: `q${i}`, districtId: i < 4 ? 'a' : 'b', kind: 'single', archetype: 'residential.house', x: x!, z: z!, seed: i, units: [{ optionId: 'o', floors }]
  }))
});

test('a question makes a built block, an empty lot is a park, and the land outside is open', () => {
  const m = blockMap(city());
  expect(m.at(0, 0)).toBe(BUILT);
  expect(m.at(2, 0)).toBe(PARK);
  expect(m.at(4, 1)).toBe(PARK);
  expect([m.at(-1, 0), m.at(5, 0), m.at(0, 2), m.at(99, 99), m.at(-7, 3)]).toEqual([OPEN, OPEN, OPEN, OPEN, OPEN]);
});

test('every building has a road on all four sides', () => {
  const c = city();
  const m = blockMap(c);
  for (const b of c.buildings) {
    expect([avenueOpen(m, b.x - 1, b.z * PITCH), avenueOpen(m, b.x, b.z * PITCH), streetOpen(m, b.z - 1, b.x * PITCH), streetOpen(m, b.z, b.x * PITCH)]).toEqual([true, true, true, true]);
  }
});

test('there is no road between two green blocks', () => {
  const m = blockMap(city());
  expect(streetOpen(m, 0, 2 * PITCH)).toBe(false); // the two park blocks between the districts
  expect(avenueOpen(m, 7, 0)).toBe(false); // open land
});

test('the same city gets the same surroundings, and the answers never change them', () => {
  const plain = ({ trees, parks, lamps, parkLamps }: ReturnType<typeof planWorld>) => ({ trees, parks, lamps, parkLamps });
  expect(plain(planWorld(city()))).toEqual(plain(planWorld(city())));
  expect(plain(planWorld(city(25)))).toEqual(plain(planWorld(city(1))));
});

test('no tree or lamp stands on a road or on the site of a building', () => {
  const c = city();
  const w = planWorld(c);
  const at = (v: number) => v - Math.round(v / PITCH) * PITCH; // from the block centre
  expect(w.trees.length).toBeGreaterThan(100);
  expect(w.lamps.length).toBeGreaterThan(20);
  for (const t of [...w.trees, ...w.lamps]) {
    const i = Math.round(t.x / PITCH), j = Math.round(t.z / PITCH);
    const toAvenue = PITCH / 2 - Math.abs(at(t.x)), toStreet = PITCH / 2 - Math.abs(at(t.z));
    if (avenueOpen(w.map, at(t.x) > 0 ? i : i - 1, t.z)) expect(toAvenue).toBeGreaterThan(ROAD);
    if (streetOpen(w.map, at(t.z) > 0 ? j : j - 1, t.x)) expect(toStreet).toBeGreaterThan(ROAD);
    if (w.map.at(i, j) === BUILT) expect(Math.min(toAvenue, toStreet)).toBeLessThan(WALK); // on the sidewalk, not on the site
  }
});

test('an empty city has no surroundings and does not fail', () => {
  expect(planWorld({ ...city(), bounds: { w: 0, d: 0 }, districts: [], buildings: [] })).toMatchObject({ trees: [], lamps: [], parks: [] });
});

test('at night the lit share of the windows is the share of the answer', () => {
  const body = boxesOf(city(12)).filter((b) => b.questionId === 'q0' && b.part === 'body');
  expect(body.length).toBeGreaterThan(1);
  for (const b of body) expect(facadeOf(b, 0.48)).toMatchObject({ lit: 0.48, h: b.scale[1] });
  expect(facadeOf(body[0]!, undefined).lit).toBe(0); // unknown is dark, never a random look
});
