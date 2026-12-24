/** Many different models in one draw call. Give it a list of placed models; it builds one BatchedMesh. */
import { BatchedMesh, Matrix4, Quaternion, Vector3, Vector4, type BufferGeometry, type Material } from 'three';
import { MODEL_NAMES, model, plainOf, type ModelName } from './catalog';
import type { RGB } from './units';

export interface Placed {
  model: ModelName;
  x: number;
  y?: number;
  z: number;
  ry?: number;
  /** Turns it round its own front axis: the sails of a mill. */
  rz?: number;
  /** Tips it forward: the arm of a digger. The order is ry, rx, rz. */
  rx?: number;
  /** One number, or a size for each axis. */
  s?: number | [number, number, number];
  tint?: RGB;
  faded?: boolean;
}

const FAR_NAMES = new Set(MODEL_NAMES.filter((n) => n.endsWith('.far')));
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
const FRONT = new Vector3(0, 0, 1);
const q = new Quaternion();
const spin = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();
function matrixOf(p: Placed, out = new Matrix4()) {
  const s = p.s ?? 1;
  scale.set(...(typeof s === 'number' ? ([s, s, s] as const) : s));
  q.setFromAxisAngle(UP, p.ry ?? 0);
  if (p.rx) q.multiply(spin.setFromAxisAngle(SIDE, p.rx));
  if (p.rz) q.multiply(spin.setFromAxisAngle(FRONT, p.rz));
  return out.compose(pos.set(p.x, p.y ?? 0, p.z), q, scale);
}

/**
 * One mesh that shows any list of placed models. Fill it again at any time: it keeps its memory and grows when it must.
 * `light` is for a phone or a weak computer: every model has a simple version for far away there, and not only the trees and the cars.
 */
export function makeBatch(material: Material, light = false) {
  let maxVertices = 20000;
  let maxInstances = 256;
  let vertices = 0;
  const mesh = new BatchedMesh(maxInstances, maxVertices, 0, material);
  mesh.sortObjects = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // each model is tested by itself
  mesh.visible = false; // an empty mesh has no shape to draw
  const ids = new Map<ModelName | `${ModelName}.plain`, number>();
  /** Models that have a simple version for far away, with where they stand: trees, cars, lamps. */
  const simple = new Map<number, { x: number; z: number; near: number; far: number; now: number }>();
  let used = 0; // instances that exist
  let shown = 0;
  const m = new Matrix4();
  const c = new Vector4();
  const idOf = (name: ModelName, plain = false) => {
    const key = plain ? (`${name}.plain` as const) : name;
    let id = ids.get(key);
    if (id === undefined) {
      const g: BufferGeometry = plain ? plainOf(name) : model(name);
      vertices += g.attributes.position.count;
      if (vertices > maxVertices) mesh.setGeometrySize((maxVertices = Math.ceil(vertices * 1.6)), 0);
      id = mesh.addGeometry(g);
      ids.set(key, id);
    }
    return id;
  };
  const nameOf = (id: number) => [...ids].find(([, v]) => v === id)![0].replace(/\.(far|plain)$/, '') as ModelName;
  return {
    mesh,
    get count() {
      return shown;
    },
    fill(items: Placed[]) {
      simple.clear();
      if (items.length > maxInstances) mesh.setInstanceCount((maxInstances = Math.ceil(items.length * 1.4)));
      items.forEach((item, i) => {
        const made = `${item.model}.far` as ModelName;
        const far = FAR_NAMES.has(made) ? idOf(made) : light ? idOf(item.model, true) : -1;
        const geometry = far >= 0 ? far : idOf(item.model);
        if (far >= 0) simple.set(i, { x: item.x, z: item.z, near: -1, far, now: far });
        if (i >= used) {
          mesh.addInstance(geometry);
          used++;
        } else mesh.setGeometryIdAt(i, geometry);
        mesh.setVisibleAt(i, true);
        mesh.setMatrixAt(i, matrixOf(item, m));
        const t = item.tint;
        mesh.setColorAt(i, c.set(t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1, item.faded ? 0 : 1));
      });
      for (let i = items.length; i < shown; i++) mesh.setVisibleAt(i, false);
      shown = items.length;
      mesh.visible = shown > 0;
    },
    /** Give the things near the camera all their detail. Call it when the camera has moved. Returns true when something changed. */
    detail(x: number, y: number, z: number, reach: number): boolean {
      let changed = false;
      for (const [i, t] of simple) {
        const close = Math.hypot(t.x - x, y, t.z - z) < (t.now === t.far ? reach : reach * 1.15);
        const want = close ? (t.near < 0 ? (t.near = idOf(nameOf(t.far))) : t.near) : t.far;
        if (want === t.now) continue;
        mesh.setGeometryIdAt(i, want);
        t.now = want;
        changed = true;
      }
      return changed;
    },
    /** Move one model without a new list: for things that move on every frame. */
    move(i: number, p: Placed) {
      mesh.setMatrixAt(i, matrixOf(p, m));
      const t = simple.get(i);
      if (t) [t.x, t.z] = [p.x, p.z];
    },
    dispose: () => mesh.dispose()
  };
}
