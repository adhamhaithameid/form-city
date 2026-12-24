/** A plain copy of a model for a computer that cannot draw many triangles: points that are near each other become one point. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Which of six ways does a normal point? Points on two sides of a thin board or a pipe must not become one, or it would go away. */
function side(x: number, y: number, z: number): number {
  const [a, b, c] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  if (b >= a && b >= c) return y < 0 ? 1 : 0;
  if (a >= c) return x < 0 ? 3 : 2;
  return z < 0 ? 5 : 4;
}

const STEPS = 4096; // more cells than the longest model has on one side

/** `cell` is the size of the smallest detail that stays. The geometry has no index, as every model of the library. */
export function plain(g: BufferGeometry, cell: number): BufferGeometry {
  const at = g.attributes.position.array;
  const normal = g.attributes.normal.array;
  const count = g.attributes.position.count;
  const step = (v: number) => Math.round(v / cell) + STEPS / 2;
  const groups = new Map<number, number>();
  const groupOf = new Uint32Array(count);
  const sums: number[] = []; // x, y, z, how many
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
    const key = ((step(x) * STEPS + step(y)) * STEPS + step(z)) * 6 + side(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]);
    let id = groups.get(key);
    if (id === undefined) groups.set(key, (id = sums.push(0, 0, 0, 0) / 4 - 1));
    groupOf[i] = id;
    [x, y, z, 1].forEach((v, k) => (sums[id * 4 + k] += v));
  }
  // A triangle with two corners in one group has no area now.
  const kept: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [groupOf[i], groupOf[i + 1], groupOf[i + 2]];
    if (a !== b && b !== c && a !== c) kept.push(i, i + 1, i + 2);
  }
  const out = new BufferGeometry();
  for (const [name, { array, itemSize }] of Object.entries(g.attributes)) {
    const Kind = array.constructor as Float32ArrayConstructor;
    const values = new Kind(kept.length * itemSize);
    kept.forEach((i, n) => {
      for (let k = 0; k < itemSize; k++) values[n * itemSize + k] = name === 'position' ? sums[groupOf[i] * 4 + k] / sums[groupOf[i] * 4 + 3] : array[i * itemSize + k];
    });
    out.setAttribute(name, new BufferAttribute(values, itemSize, (g.attributes[name] as BufferAttribute).normalized));
  }
  return out;
}

const size = new Vector3();
const left = new Vector3();
const MOST_LOST = 0.4; // units: how much shorter a plain model may be
const triangles = (g: BufferGeometry) => g.attributes.position.count / 3;

/** The plain copy of a whole model. The size of the smallest detail follows the size of the model: more for a house than for a bench. */
export function plainModel(g: BufferGeometry): BufferGeometry {
  g.boundingBox!.getSize(size);
  let cell = Math.min(0.3, Math.max(0.08, Math.max(size.x, size.y, size.z) / 14));
  // A thin thing, such as a rail or a rotor, can go away. Then the model keeps smaller details.
  for (let i = 0; i < 4; i++, cell /= 2) {
    const p = plain(g, cell);
    p.computeBoundingBox();
    p.boundingBox!.getSize(left).sub(size);
    if (triangles(p) >= Math.max(12, triangles(g) * 0.1) && Math.min(left.x, left.y, left.z) > -MOST_LOST) return p;
  }
  return g;
}
