import type { CitySpec } from '@form-city/city';
import { expect, test } from 'vitest';
import { FLOOR_H, LOT, boxesOf, focusFrame, frame, hslToHex } from './boxes';

const city = (units: number[][]): CitySpec => ({
  version: 1,
  bounds: { w: 9, d: 1 },
  legend: { mode: 'share', perFloor: 4, text: '' },
  districts: [{ id: 's1', title: 'S', x: 0, w: 4, d: 1 }],
  buildings: units.map((fl, i) => ({
    questionId: `q${i}`,
    districtId: 's1',
    kind: 'single',
    x: i,
    z: 0,
    seed: 1,
    units: fl.map((floors, j) => ({ optionId: `o${j}`, floors }))
  }))
});

test('height is floors x floor height, and the box sits on the ground', () => {
  const [b] = boxesOf(city([[10]]));
  expect(b!.scale[1]).toBe(10 * FLOOR_H);
  expect(b!.position[1]).toBe((10 * FLOOR_H) / 2);
});

test('a single unit is centred in its lot', () => {
  const [b] = boxesOf(city([[3]]));
  expect(b!.position[0]).toBeCloseTo(LOT / 2);
  expect(b!.position[2]).toBeCloseTo(LOT / 2);
});

test('units stay inside their lot, and the next building starts in the next lot', () => {
  const boxes = boxesOf(city([[1, 2, 3, 4, 5, 6, 7, 8, 9], [1]]));
  const first = boxes.slice(0, 9);
  for (const b of first) {
    expect(b.position[0]).toBeGreaterThan(0);
    expect(b.position[0]).toBeLessThan(LOT);
    expect(b.position[2]).toBeGreaterThan(0);
    expect(b.position[2]).toBeLessThan(LOT);
  }
  expect(boxes[9]!.position[0]).toBeGreaterThan(LOT);
});

test('zero floors still gets a thin marker; keys are unique', () => {
  const boxes = boxesOf(city([[0, 5], [0]]));
  expect(boxes[0]!.scale[1]).toBeGreaterThan(0);
  expect(new Set(boxes.map((b) => b.key)).size).toBe(boxes.length);
});

test('frame centres on the city and never goes below the minimum radius', () => {
  expect(frame(city([[1]]))).toEqual({ target: [22.5, 0, 2.5], radius: 27 });
  expect(frame({ ...city([]), bounds: { w: 0, d: 0 } }).radius).toBe(16);
});

test('hslToHex gives known colors', () => {
  expect(hslToHex(0, 100, 50)).toBe('#ff0000');
  expect(hslToHex(120, 100, 50)).toBe('#00ff00');
  expect(hslToHex(240, 100, 50)).toBe('#0000ff');
  expect(hslToHex(0, 0, 100)).toBe('#ffffff');
  expect(hslToHex(200, 50, 40)).toMatch(/^#[0-9a-f]{6}$/);
});

test('boxes of different districts get different colors', () => {
  const c = city([[5], [5]]);
  c.districts.push({ id: 's2', title: 'T', x: 5, w: 4, d: 1 });
  c.buildings[1]!.districtId = 's2';
  const [a, b] = boxesOf(c);
  expect(a!.color).not.toBe(b!.color);
});

test('outside the selection, boxes fade to grey; the selection keeps its color', () => {
  const c = city([[5], [5]]);
  const all = boxesOf(c);
  const sel = boxesOf(c, { districtId: 's1', questionId: 'q0' });
  expect(sel[0]!.color).toBe(all[0]!.color);
  expect(sel[1]!.color).not.toBe(all[1]!.color);
  expect(boxesOf(c, { districtId: 's1' })[1]!.color).toBe(all[1]!.color); // same district stays lit
});

test('boxes know their question, option, and district for hit testing', () => {
  expect(boxesOf(city([[5]]))[0]).toMatchObject({ questionId: 'q0', optionId: 'o0', districtId: 's1' });
});

test('focus: city, district, and building frames', () => {
  const c = city([[1], [2]]);
  expect(focusFrame(c, {})).toEqual(frame(c));
  expect(focusFrame(c, { districtId: 's1' }).target).toEqual([10, 0, 2.5]);
  expect(focusFrame(c, { districtId: 's1', questionId: 'q1' })).toEqual({ target: [LOT * 1.5, 3, LOT / 2], radius: LOT * 3 });
});
