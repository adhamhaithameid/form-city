import { expect, test } from 'vitest';
import { MODEL_NAMES } from '../world/catalog';
import { ASSETS, factsOf, findAssets, oneBuilding, stepAsset } from './assets';

test('every asset has its own id, and the ids are safe in a link', () => {
  expect(new Set(ASSETS.map((a) => a.id)).size).toBe(ASSETS.length);
  for (const a of ASSETS) expect(decodeURIComponent(encodeURIComponent(a.id))).toBe(a.id);
});

test('no model of the library is missing from the studio', () => {
  const shown = new Set(ASSETS.flatMap((a) => (a.type === 'model' ? [a.model] : [])));
  expect(MODEL_NAMES.filter((m) => !shown.has(m))).toEqual([]);
});

test('search takes words in any order and ignores case; an empty search shows everything', () => {
  expect(findAssets(ASSETS, '  ')).toHaveLength(ASSETS.length);
  const people = findAssets(ASSETS, 'PEOPLE cap');
  expect(people.map((a) => a.id)).toEqual(['person/cap']);
  expect(findAssets(ASSETS, 'cap people')).toEqual(people);
  expect(findAssets(ASSETS, 'nothing like this')).toEqual([]);
});

test('steps wrap at both ends, start at the top for an unknown id, and stop on an empty list', () => {
  const list = ASSETS.slice(0, 3);
  expect(stepAsset(list, list[2]!.id, 1)).toBe(list[0]);
  expect(stepAsset(list, list[0]!.id, -1)).toBe(list[2]);
  expect(stepAsset(list, 'gone', 1)).toBe(list[1]);
  expect(stepAsset([], 'gone', 1)).toBeUndefined();
});

test('facts give triangles and a size in metres', () => {
  const f = factsOf('bench');
  expect(Number.isInteger(f.triangles)).toBe(true);
  expect(f.triangles).toBeGreaterThan(0);
  for (const v of f.size) expect(v).toBeGreaterThan(0.2);
  expect(Math.max(...f.size)).toBeLessThan(4); // a bench, not a bus
});

test('a finished building is a city with one lot', () => {
  const a = ASSETS.find((x) => x.type === 'building')!;
  if (a.type !== 'building') throw new Error('no building');
  expect(oneBuilding(a).buildings.map((b) => b.units[0]!.floors)).toEqual([a.floors]);
});
