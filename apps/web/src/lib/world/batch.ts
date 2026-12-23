/** Many different models in one draw call. Give it a list of placed models; it builds one BatchedMesh. */
import { BatchedMesh, Matrix4, Quaternion, Vector3, Vector4, type BufferGeometry, type Material } from 'three';
import { MODEL_NAMES, model, type ModelName } from './catalog';
import type { RGB } from './units';

export interface Placed {
  model: ModelName;
  x: number;
  y?: number;
  z: number;
  ry?: number;
  /** One number, or a size for each axis. */
  s?: number | [number, number, number];
  tint?: RGB;
  faded?: boolean;
}

const UP = new Vector3(0, 1, 0);
const q = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();
export function matrixOf(p: Placed, out = new Matrix4()) {
  const s = p.s ?? 1;
  scale.set(...(typeof s === 'number' ? ([s, s, s] as const) : s));
  return out.compose(pos.set(p.x, p.y ?? 0, p.z), q.setFromAxisAngle(UP, p.ry ?? 0), scale);
}

/** One mesh that shows any list of placed models. Fill it again at any time: it keeps its memory and grows when it must. */
export function makeBatch(material: Material) {
  let maxVertices = 20000;
  let maxInstances = 256;
  let vertices = 0;
  const mesh = new BatchedMesh(maxInstances, maxVertices, 0, material);
  mesh.sortObjects = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // each model is tested by itself
  mesh.visible = false; // an empty mesh has no shape to draw
  const ids = new Map<ModelName, number>();
  /** Trees and bushes that have a simple version, with where they stand. */
  let trees: { i: number; x: number; z: number; near: number; far: number; now: number }[] = [];
  let used = 0; // instances that exist
  let shown = 0;
  const m = new Matrix4();
  const c = new Vector4();
  const idOf = (name: ModelName) => {
    let id = ids.get(name);
    if (id === undefined) {
      const g: BufferGeometry = model(name);
      vertices += g.attributes.position.count;
      if (vertices > maxVertices) mesh.setGeometrySize((maxVertices = Math.ceil(vertices * 1.6)), 0);
      id = mesh.addGeometry(g);
      ids.set(name, id);
    }
    return id;
  };
  const nameOf = (id: number) => [...ids].find(([, v]) => v === id)![0].replace('.far', '') as ModelName;
  return {
    mesh,
    get count() {
      return shown;
    },
    fill(items: Placed[]) {
      trees = [];
      if (items.length > maxInstances) mesh.setInstanceCount((maxInstances = Math.ceil(items.length * 1.4)));
      items.forEach((item, i) => {
        const simple = `${item.model}.far` as ModelName;
        const far = MODEL_NAMES.includes(simple) ? idOf(simple) : -1;
        const geometry = far >= 0 ? far : idOf(item.model);
        if (far >= 0) trees.push({ i, x: item.x, z: item.z, near: -1, far, now: far });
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
    /** Give the plants near the camera all their leaves. Call it when the camera has moved. Returns true when something changed. */
    detail(x: number, y: number, z: number, reach: number): boolean {
      let changed = false;
      for (const t of trees) {
        const close = Math.hypot(t.x - x, y, t.z - z) < (t.now === t.far ? reach : reach * 1.15);
        const want = close ? (t.near < 0 ? (t.near = idOf(nameOf(t.far))) : t.near) : t.far;
        if (want === t.now) continue;
        mesh.setGeometryIdAt(t.i, want);
        t.now = want;
        changed = true;
      }
      return changed;
    },
    /** Move one model without a new list: for things that move on every frame. */
    move: (i: number, p: Placed) => void mesh.setMatrixAt(i, matrixOf(p, m)),
    dispose: () => void mesh.dispose()
  };
}
export type Batch = ReturnType<typeof makeBatch>;
