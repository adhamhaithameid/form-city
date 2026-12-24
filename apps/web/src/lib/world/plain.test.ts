import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { CATALOG, MODEL_NAMES, model, plainOf } from './catalog';
import { P, box, rod } from './geo';
import { plain } from './plain';

const triangles = (g: ReturnType<typeof model>) => g.attributes.position.count / 3;
const sizeOf = (g: ReturnType<typeof model>) => {
  g.computeBoundingBox();
  return g.boundingBox!.getSize(new Vector3());
};

test.each(MODEL_NAMES)('the plain %s has the same attributes, the same place, and not more triangles', (name) => {
  const [full, light] = [model(name), plainOf(name)];
  expect(Object.keys(light.attributes).sort()).toEqual(Object.keys(full.attributes).sort());
  const n = light.attributes.position.count;
  for (const a of Object.values(light.attributes)) expect(a.count).toBe(n);
  expect(triangles(light)).toBeGreaterThan(0);
  expect(triangles(light)).toBeLessThanOrEqual(triangles(full));
  expect(Array.from(light.attributes.position.array).every(Number.isFinite)).toBe(true);
  // Nobody may see a house get smaller. A point moves by less than the smallest detail, on each side.
  const [a, b] = [sizeOf(full), sizeOf(light)];
  for (const k of ['x', 'y', 'z'] as const) expect(a[k] - b[k], k).toBeLessThan(0.45);
});

test('the library loses most of its triangles', () => {
  const houses = Object.keys(CATALOG.structures); // they keep their windows, and there are few
  expect(plainOf('house.flats')).toBe(model('house.flats'));
  const sum = (of: typeof model) => MODEL_NAMES.filter((n) => !houses.includes(n)).reduce((n, name) => n + triangles(of(name)), 0);
  expect(sum(plainOf) / sum(model)).toBeLessThan(0.35);
});

test('a thin board and a thin pipe keep both sides', () => {
  const board = sizeOf(plain(box(2, 0.02, 1, 0, 1, 0, P.wood), 0.3));
  expect(board.x).toBeCloseTo(2, 1);
  expect(board.y).toBeCloseTo(0.02, 2);
  expect(triangles(plain(rod(0.03, 2, 0, 1, 0, 'x', P.steel, 12), 0.3))).toBeGreaterThan(6);
});
