import { expect, test } from 'vitest';
import { FLOOR_H, slotsOf } from './boxes';
import { createFrames, framesOf } from './frames';
import { sampleProject } from '../sample';

const { city } = sampleProject();
const [b] = city.buildings;
const [first, second] = b!.units;

test('a line stands at the floors of the older share, by the same rule as the towers', () => {
  const before = (q: string, o: string) => (q !== b!.questionId ? undefined : o === first!.optionId ? 0.8 : o === second!.optionId ? 0 : undefined);
  const frames = framesOf(city, before);
  expect(frames.map((f) => f.height)).toEqual([20 * FLOOR_H, 0.1]); // 1 floor is 4%, and 0% is a line on the ground
  const slot = slotsOf(b!, 0)[0]!;
  expect(frames[0]).toMatchObject({ x: slot.x, z: slot.z });
  expect(frames[0]!.width).toBeGreaterThan(slot.width); // round the tower, and not inside it
});

test('the same floors as before, or an unknown answer, have no line', () => {
  expect(framesOf(city, () => undefined)).toEqual([]);
  expect(framesOf(city, (q, o) => city.buildings.find((x) => x.questionId === q)!.units.find((u) => u.optionId === o)!.floors / 25)).toEqual([]);
});

test('with a question open, only its own answers have lines', () => {
  const other = city.buildings.at(-1)!;
  const of = (sel: Parameters<typeof framesOf>[2]) => framesOf(city, () => 1, sel).length;
  expect(of({ districtId: other.districtId, questionId: other.questionId })).toBe(other.units.length);
  expect(of({ districtId: other.districtId })).toBe(city.buildings.filter((x) => x.districtId === other.districtId).reduce((n, x) => n + x.units.length, 0));
  expect(of({})).toBe(city.buildings.reduce((n, x) => n + x.units.length, 0));
});

test('the mesh grows with the list, and an empty list hides it', () => {
  const f = createFrames();
  const one = { x: 0, z: 0, width: 2, height: 3 };
  f.fill([one], false);
  expect([f.mesh.visible, f.mesh.count]).toEqual([true, 8]);
  f.fill(Array.from({ length: 200 }, () => one), true);
  expect(f.mesh.count).toBe(1600);
  expect(f.mesh.instanceMatrix.count).toBeGreaterThanOrEqual(1600);
  f.setNight(true);
  f.fill([], true);
  expect(f.mesh.visible).toBe(false);
  f.dispose();
});
