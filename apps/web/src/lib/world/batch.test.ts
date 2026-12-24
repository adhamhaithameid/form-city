import { expect, test } from 'vitest';
import { MeshBasicMaterial } from 'three';
import { makeBatch, type Placed } from './batch';
import { model, plainOf } from './catalog';

const triangles = (b: ReturnType<typeof makeBatch>, i: number) => b.mesh.getGeometryRangeAt(b.mesh.getGeometryIdAt(i))!.count / 3;
const of = (name: Placed['model']) => model(name).attributes.position.count / 3;

test('a thing gets more detail when you come near, and gives it back when you leave', () => {
  const b = makeBatch(new MeshBasicMaterial());
  b.fill([{ model: 'tree.oak', x: 0, z: 0 }, { model: 'bench', x: 0, z: 0 }, { model: 'mountain', x: 0, z: 0 }]);
  const seen = (away: number) => { b.detail(away, 0, 0, 40); return [triangles(b, 0), triangles(b, 1)]; };
  const plainBench = plainOf('bench').attributes.position.count / 3;
  expect(seen(300)).toEqual([of('tree.oak.far'), plainBench]);
  expect(seen(70)).toEqual([of('tree.oak.mid'), plainBench]);
  expect(seen(30)).toEqual([of('tree.oak.mid'), of('bench')]);
  expect(seen(10)).toEqual([of('tree.oak'), of('bench')]);
  expect(seen(21)).toEqual([of('tree.oak'), of('bench')]); // a little longer than it took to get it, so nothing flickers
  expect(seen(43)).toEqual([of('tree.oak.mid'), of('bench')]);
  expect(seen(300)).toEqual([of('tree.oak.far'), plainBench]);
  expect(b.detail(300, 0, 0, 40)).toBe(false); // nothing changed
  b.move(1, { model: 'bench', x: 299, z: 0 });
  expect(b.detail(300, 0, 0, 40)).toBe(true);
  expect(triangles(b, 1)).toBe(of('bench'));
});

test('things that are always near have only their real version', () => {
  const b = makeBatch(new MeshBasicMaterial(), true);
  b.fill([{ model: 'car.sedan', x: 500, z: 0 }]);
  expect(triangles(b, 0)).toBe(of('car.sedan'));
  expect(b.detail(0, 0, 0, 40)).toBe(false);
});
