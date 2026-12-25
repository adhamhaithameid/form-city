import { expect, test } from 'vitest';
import { MeshBasicMaterial, PerspectiveCamera, type InstancedMesh } from 'three';
import { makeBatch, type Placed } from './batch';
import { model, plainOf } from './catalog';

const triangles = (b: ReturnType<typeof makeBatch>, i: number) => b.trianglesOf(i);
const of = (name: Placed['model']) => model(name).attributes.position.count / 3;

test('a thing gets more detail when you come near, and gives it back when you leave', () => {
  const b = makeBatch(new MeshBasicMaterial());
  b.fill([{ model: 'tree.oak', x: 0, z: 0 }, { model: 'bench', x: 0, z: 0 }, { model: 'mountain', x: 0, z: 0 }]);
  const seen = (away: number) => { b.detail(away, 0, 0, 40); return [triangles(b, 0), triangles(b, 1)]; };
  const plainBench = plainOf('bench').attributes.position.count / 3;
  expect(seen(300)).toEqual([of('tree.oak.low'), plainBench]);
  expect(seen(95)).toEqual([of('tree.oak.far'), plainBench]);
  expect(seen(70)).toEqual([of('tree.oak.mid'), plainBench]);
  expect(seen(30)).toEqual([of('tree.oak.mid'), of('bench')]);
  expect(seen(10)).toEqual([of('tree.oak'), of('bench')]);
  expect(seen(21)).toEqual([of('tree.oak'), of('bench')]); // a little longer than it took to get it, so nothing flickers
  expect(seen(43)).toEqual([of('tree.oak.mid'), of('bench')]);
  expect(seen(110)).toEqual([of('tree.oak.far'), plainBench]);
  expect(seen(300)).toEqual([of('tree.oak.low'), plainBench]);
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

test('equal things are one drawing order, and only what the camera sees is drawn', () => {
  const b = makeBatch(new MeshBasicMaterial());
  const row = Array.from({ length: 40 }, (_, i): Placed => ({ model: i % 2 ? 'bench' : 'tree.oak', x: 0, z: i < 20 ? -20 - i : 20 + i, tint: [i / 40, 0, 0] }));
  b.fill(row);
  const orders = () => (b.mesh.children as InstancedMesh[]).filter((m) => m.visible && m.count).map((m) => m.count);
  expect(orders()).toEqual([20, 20]);
  const eye = new PerspectiveCamera(60, 1.5, 0.1, 500); // looks along -z
  eye.updateMatrixWorld();
  b.sort(eye);
  expect(orders()).toEqual([10, 10]);
  const [trees] = b.mesh.children as InstancedMesh[];
  expect([0, 1, 9].map((k) => trees!.geometry.attributes.aTint!.getX(k) * 40)).toEqual([0, 2, 18].map((v) => expect.closeTo(v, 4)));
  b.sort(eye, 1); // the shadow of a tree behind you can still fall in front of you, and nobody misses that of a bench
  expect(orders()).toEqual([20, 10]);
  b.sort(null);
  expect(orders()).toEqual([20, 20]);
});

test('after `ready`, no new shape is built when you come near', () => {
  const b = makeBatch(new MeshBasicMaterial());
  b.fill([{ model: 'tree.oak', x: 0, z: 0 }, { model: 'bench', x: 3, z: 0 }]);
  b.ready();
  const shapes = b.mesh.children.length;
  expect(shapes).toBe(6); // four versions of a tree, and two of a bench
  for (const away of [300, 100, 60, 5]) { b.detail(away, 0, 0, 40); b.sort(null); }
  expect(b.mesh.children.length).toBeLessThanOrEqual(shapes);
});

test('rare things far away are joined into one drawing order, at their places and with their colours', () => {
  const b = makeBatch(new MeshBasicMaterial());
  b.fill([{ model: 'bench', x: 100, z: 0, tint: [0.2, 0.4, 0.6] }, { model: 'hydrant', x: -100, z: 0 }]);
  const seen = () => (b.mesh.children as InstancedMesh[]).filter((m) => m.count && m.visible);
  b.detail(0, 90, 0, 40); // from high above
  b.sort(null);
  expect(seen()).toHaveLength(1);
  const g = seen()[0]!.geometry;
  const n = plainOf('bench').attributes.position.count;
  expect(g.attributes.position!.count).toBe(n + plainOf('hydrant').attributes.position.count);
  expect(Math.abs(g.attributes.position!.getX(0) - 100)).toBeLessThan(2);
  expect(Math.abs(g.attributes.position!.getX(n) + 100)).toBeLessThan(2);
  expect(g.attributes.aTint!.getZ(0)).toBeCloseTo(0.6);
  b.detail(100, 0, 0, 40); // on the street, each has an order of its own
  b.sort(null);
  expect(seen()).toHaveLength(2);
});
