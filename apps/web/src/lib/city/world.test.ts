import type { CitySpec } from '@form-city/city';
import { expect, test } from 'vitest';
import { PITCH, ROAD, WALK } from '../world/units';
import { boxesOf } from './boxes';
import { bodyOf } from './stage';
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
  const plain = ({ props, lights, land }: ReturnType<typeof planWorld>) => ({ props, lights, land });
  expect(plain(planWorld(city()))).toEqual(plain(planWorld(city())));
  expect(plain(planWorld(city(25)))).toEqual(plain(planWorld(city(1))));
});

test('nothing stands on a road or on the site of a building', () => {
  const w = planWorld(city());
  const at = (v: number) => v - Math.round(v / PITCH) * PITCH; // from the block centre
  expect(w.props.length).toBeGreaterThan(300);
  for (const t of w.props) {
    const i = Math.round(t.x / PITCH), j = Math.round(t.z / PITCH);
    const toAvenue = PITCH / 2 - Math.abs(at(t.x)), toStreet = PITCH / 2 - Math.abs(at(t.z));
    if (avenueOpen(w.map, at(t.x) > 0 ? i : i - 1, t.z)) expect(toAvenue, t.model).toBeGreaterThan(ROAD);
    if (streetOpen(w.map, at(t.z) > 0 ? j : j - 1, t.x)) expect(toStreet, t.model).toBeGreaterThan(ROAD);
    if (w.map.at(i, j) === BUILT) expect(Math.min(toAvenue, toStreet), t.model).toBeLessThan(WALK); // on the sidewalk, not on the site
  }
});

test('density changes the trees, and never the lamps', () => {
  const count = (d: 'off' | 'low' | 'normal') => {
    const w = planWorld(city(), d);
    return { trees: w.props.filter((p) => p.model.startsWith('tree')).length, lamps: w.props.filter((p) => p.model === 'lamp').length };
  };
  const [off, low, normal] = [count('off'), count('low'), count('normal')];
  expect(off.trees).toBe(0);
  expect(low.trees).toBeGreaterThan(0);
  expect(normal.trees).toBeGreaterThan(low.trees);
  expect([off.lamps, low.lamps]).toEqual([normal.lamps, normal.lamps]);
});

test('an empty city has no surroundings and does not fail', () => {
  expect(planWorld({ ...city(), bounds: { w: 0, d: 0 }, districts: [], buildings: [] })).toMatchObject({ props: [], lights: [] });
});

test('at night the lit share of the windows is the share of the answer', () => {
  const body = boxesOf(city(12)).filter((b) => b.questionId === 'q0' && b.part === 'body');
  expect(body.length).toBeGreaterThan(1);
  for (const b of body) expect(bodyOf(b, 0.48)).toMatchObject({ lit: 0.48, h: b.scale[1] });
  expect(bodyOf(body[0]!, undefined).lit).toBe(0); // unknown is dark, never a random look
});
