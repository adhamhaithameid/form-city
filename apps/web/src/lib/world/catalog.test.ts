import { expect, test } from 'vitest';
import { MODEL_NAMES, model } from './catalog';
import { fitLines } from './signs';

test.each(MODEL_NAMES)('%s has a sound shape and every attribute of the shared material', (name) => {
  const g = model(name);
  const n = g.attributes.position.count;
  expect(n).toBeGreaterThan(0);
  expect(n % 3).toBe(0);
  for (const a of ['normal', 'color', 'mat', 'surf']) expect(g.attributes[a]?.count, a).toBe(n);
  for (const a of ['position', 'normal', 'color']) expect(Array.from(g.attributes[a]!.array).every(Number.isFinite), a).toBe(true);
  expect(n / 3).toBeLessThan(13000);
});

test('things of the street stand on the ground', () => {
  for (const name of ['lamp', 'bench', 'car.sedan', 'bus', 'tree.oak', 'fountain', 'dog'] as const) expect(model(name).boundingBox!.min.y, name).toBeGreaterThan(-0.06);
});

test('sizes are real: 1 unit is 2.5 m', () => {
  const size = (name: Parameters<typeof model>[0]) => { const b = model(name).boundingBox!; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => v * 2.5); };
  const [w, h, l] = size('car.sedan');
  expect(w).toBeGreaterThan(1.7); expect(w).toBeLessThan(2.3);
  expect(h).toBeGreaterThan(1.35); expect(h).toBeLessThan(1.65);
  expect(l).toBeGreaterThan(4.4); expect(l).toBeLessThan(5.1);
  expect(size('bus')[2]).toBeGreaterThan(11);
});

test('fitLines wraps words, cuts the last line, and never returns a line that is too wide', () => {
  const measure = (s: string) => [...s].length * 10;
  expect(fitLines('How often do you visit', 120, 2, measure)).toEqual(['How often do', 'you visit']);
  const long = fitLines('one two three four five six seven', 90, 2, measure);
  expect(long).toHaveLength(2);
  expect(long[1]!.endsWith('…')).toBe(true);
  for (const text of ['x'.repeat(300), 'a '.repeat(200), '👩‍👩‍👧 family of words here', 'ما هي كليتك المفضلة في الجامعة']) for (const l of fitLines(text, 100, 2, measure)) expect(measure(l)).toBeLessThanOrEqual(100);
  expect(fitLines('   ', 100, 2, measure)).toEqual([]);
});
