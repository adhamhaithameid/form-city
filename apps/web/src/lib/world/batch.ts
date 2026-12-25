/**
 * Many different models as few drawing orders: equal shapes are drawn together (instancing). Give it a list of placed models.
 *
 * It was one BatchedMesh before. That is one order for three.js, but the browser on a Mac cuts it into one order for each
 * thing: 1,000 trees took 6 ms, and as instances they take less than 1.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedMesh, Matrix3, Matrix4, Quaternion, Sphere, Vector3, type Material, type PerspectiveCamera } from 'three';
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
  /** The whole place at once, for a part that hangs on another part. The numbers above are not used then. */
  at?: Matrix4;
}

const FAR_NAMES = new Set(MODEL_NAMES.filter((n) => n.endsWith('.far')));
const MID_NAMES = new Set(MODEL_NAMES.filter((n) => n.endsWith('.mid')));
const LOW_NAMES = new Set(MODEL_NAMES.filter((n) => n.endsWith('.low')));
const MIDDLE = 2; // times the near distance: where a tree has its middle version
const DISTANT = 2.6; // and from here on, a tree is so small that a few lumps look the same
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
const FRONT = new Vector3(0, 0, 1);
const q = new Quaternion();
const spin = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();
function matrixOf(p: Placed, out = new Matrix4()) {
  if (p.at) return out.copy(p.at);
  const s = p.s ?? 1;
  scale.set(...(typeof s === 'number' ? ([s, s, s] as const) : s));
  q.setFromAxisAngle(UP, p.ry ?? 0);
  if (p.rx) q.multiply(spin.setFromAxisAngle(SIDE, p.rx));
  if (p.rz) q.multiply(spin.setFromAxisAngle(FRONT, p.rz));
  return out.compose(pos.set(p.x, p.y ?? 0, p.z), q, scale);
}

/** All things of one shape. `list` says which things show, in the order of the memory of the card. */
interface Bucket { /** The card has its points. */ sent: boolean; mesh: InstancedMesh; tint: InstancedBufferAttribute; list: number[]; next: number[]; room: number; }
interface Version { x: number; z: number; near: number; mid: number; far: number; low: number }

/** A simple shape with fewer copies than this is no drawing order of its own: all of them are joined into one. */
const RARE = 16;
const HEAVY = 34000; // points of all the copies: more would only cost memory
/** One mesh from many different things. Their points are already at their places. */
function join(things: { from: BufferGeometry; at: Matrix4; tint: ArrayLike<number> }[], material: Material): InstancedMesh {
  const n = things.reduce((k, t) => k + t.from.attributes.position.count, 0);
  const all = { position: new Float32Array(n * 3), normal: new Int8Array(n * 3), color: new Uint8ClampedArray(n * 3), mat: new Float32Array(n * 3), surf: new Float32Array(n * 3), aTint: new Uint8ClampedArray(n * 4) };
  const turn = new Matrix3();
  let k = 0;
  for (const { from, at, tint } of things) {
    const { position, normal, color, mat, surf } = from.attributes;
    turn.getNormalMatrix(at);
    for (let i = 0; i < position.count; i++, k++) {
      pos.fromBufferAttribute(position, i).applyMatrix4(at).toArray(all.position, k * 3);
      pos.fromBufferAttribute(normal, i).applyNormalMatrix(turn).multiplyScalar(127).toArray(all.normal, k * 3);
      for (let j = 0; j < 3; j++) {
        all.color[k * 3 + j] = color.getComponent(i, j) * 255;
        all.mat[k * 3 + j] = j < 2 ? mat.getComponent(i, j) : 0; // no wind: these are far away
        all.surf[k * 3 + j] = surf.getComponent(i, j);
      }
      for (let j = 0; j < 4; j++) all.aTint[k * 4 + j] = tint[j] * 255;
    }
  }
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(all)) g.setAttribute(name, new BufferAttribute(a, name === 'aTint' ? 4 : 3, !(a instanceof Float32Array)));
  const mesh = new InstancedMesh(g, material, 1);
  mesh.setMatrixAt(0, new Matrix4());
  return mesh;
}

/** Smaller than this share of the picture, a thing is one point or two: it is not drawn. */
const TINY = 0.004;
const frustum = new Frustum();
const seen = new Matrix4();
const ball = new Sphere();

/**
 * Shows any list of placed models. Fill it again at any time: it keeps its memory and grows when it must.
 * Every model has a simple version for far away, and `detail` gives the real one to the things near the camera. `whole` is for
 * things that are always near, such as a room: they have only the real one. `casts` says if they throw a shadow on the map: what moves does not (shade.ts).
 */
export function makeBatch(material: Material, whole = false, casts = true) {
  const mesh = new Group();
  mesh.visible = false;
  const shapes: { geometry: BufferGeometry; bucket?: Bucket }[] = [];
  const ids = new Map<ModelName | `${ModelName}.plain`, number>();
  const names: ModelName[] = []; // the model of each thing
  const versions: Version[] = [];
  const now: number[] = []; // the shape that each thing shows
  let matrices = new Float32Array(16 * 64);
  let tints = new Float32Array(4 * 64);
  let shown = 0;
  let filled = false; // there is a new list
  let dirty = true; // a thing moved, or has another shape
  let joined: InstancedMesh | null = null;
  let inJoined = new Set<number>();
  let sum = ''; // what is joined now
  let high = false; // the eye is far over everything. On the street, things change their shape too often for a join
  let all = false; // the last sorting took everything, for the shadows
  const m = new Matrix4();
  const idOf = (name: ModelName, plain = false) => {
    const key = plain ? (`${name}.plain` as const) : name;
    let id = ids.get(key);
    if (id === undefined) {
      const geometry = plain ? plainOf(name) : model(name);
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      ids.set(key, (id = shapes.push({ geometry }) - 1));
    }
    return id;
  };
  /** Memory for `n` things of one shape. */
  const bucketOf = (id: number, n: number): Bucket => {
    const old = shapes[id].bucket;
    if (old && old.room >= n) return old;
    if (old) { mesh.remove(old.mesh); old.mesh.geometry.dispose(); old.mesh.dispose(); }
    const room = Math.ceil(n * 1.4);
    // The points belong to the model, and all batches share them. Only the list of places is new.
    const geometry = new BufferGeometry();
    for (const [name, a] of Object.entries(shapes[id].geometry.attributes)) geometry.setAttribute(name, a);
    const tint = new InstancedBufferAttribute(new Float32Array(room * 4), 4);
    tint.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aTint', tint);
    const one = new InstancedMesh(geometry, material, room);
    one.instanceMatrix.setUsage(DynamicDrawUsage);
    one.frustumCulled = false;
    one.castShadow = casts;
    one.receiveShadow = true;
    mesh.add(one);
    return (shapes[id].bucket = { sent: false, mesh: one, tint, list: [], next: old?.next ?? [], room });
  };
  const place = (i: number, p: Placed) => {
    matrixOf(p, m).toArray(matrices, i * 16);
    dirty = true;
  };
  /**
   * Join the rare things, when they are not the same as before. Trees are not among them: they change their shape often. On
   * the street nothing is joined, and the join waits for the next time that you go up.
   */
  const joinRare = () => {
    if (joined) joined.visible = high;
    if (!high) return void (inJoined = new Set());
    const copies = new Map<number, number>();
    for (let i = 0; i < shown; i++) copies.set(now[i], (copies.get(now[i]) ?? 0) + 1);
    const rare = Array.from({ length: shown }, (_, i) => i).filter((i) => copies.get(now[i])! < RARE && copies.get(now[i])! * shapes[now[i]].geometry.attributes.position.count < HEAVY && now[i] === versions[i].far && versions[i].low === versions[i].far);
    inJoined = new Set(rare);
    const next = rare.map((i) => `${i}:${now[i]}`).join();
    if (next === sum && !filled) return;
    [sum, filled] = [next, false];
    if (joined) { mesh.remove(joined); joined.geometry.dispose(); joined.dispose(); joined = null; }
    if (!rare.length) return;
    joined = join(rare.map((i) => ({ from: shapes[now[i]].geometry, at: new Matrix4().fromArray(matrices, i * 16), tint: tints.subarray(i * 4, i * 4 + 4) })), material);
    Object.assign(joined, { frustumCulled: false, castShadow: true, receiveShadow: true });
    mesh.add(joined);
  };
  return {
    mesh,
    get count() {
      return shown;
    },
    /** The triangles of the shape that thing `i` shows now. */
    trianglesOf: (i: number) => shapes[now[i]].geometry.attributes.position.count / 3,
    fill(items: Placed[]) {
      if (items.length * 16 > matrices.length) {
        matrices = new Float32Array(items.length * 22);
        tints = new Float32Array(Math.ceil(items.length * 5.5));
      }
      items.forEach((item, i) => {
        names[i] = item.model;
        const [made, least] = [`${item.model}.far` as ModelName, `${item.model}.low` as ModelName];
        const far = whole ? idOf(item.model) : FAR_NAMES.has(made) ? idOf(made) : idOf(item.model, true);
        const low = !whole && LOW_NAMES.has(least) ? idOf(least) : far;
        versions[i] = { x: item.x, z: item.z, near: -1, mid: -1, far, low };
        now[i] = low;
        place(i, item);
        const t = item.tint;
        tints.set([t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1, item.faded ? 0 : 1], i * 4);
      });
      shown = items.length;
      mesh.visible = shown > 0;
      dirty = filled = true;
      this.sort(null);
    },
    /** Make every shape that a thing here can get. So nothing is built in the middle of a walk. */
    ready() {
      for (let i = 0; i < shown; i++) {
        const v = versions[i];
        if (v.near < 0) v.near = idOf(names[i]);
        if (v.mid < 0) { const name = `${names[i]}.mid` as ModelName; v.mid = MID_NAMES.has(name) ? idOf(name) : v.far; }
        for (const id of [v.near, v.mid, v.far, v.low]) if (!shapes[id].bucket) bucketOf(id, 8);
      }
    },
    /** Give the things near the camera all their detail. Call it when the camera has moved. Returns true when something changed. */
    detail(x: number, y: number, z: number, reach: number): boolean {
      if (whole) return false;
      let changed = high !== y > reach;
      if (changed) { high = !high; dirty = true; }
      for (let i = 0; i < shown; i++) {
        const t = versions[i];
        const away = Math.hypot(t.x - x, y, t.z - z);
        const is = now[i];
        // A thing keeps its version a little longer than it takes to get it, so nothing changes to and fro.
        const beyond = away > reach * (is === t.low ? DISTANT : DISTANT * 1.1);
        if (beyond && is === t.low) continue;
        if (t.mid < 0) { const name = `${names[i]}.mid` as ModelName; t.mid = MID_NAMES.has(name) ? idOf(name) : t.far; }
        const full = t.mid === t.far ? reach : reach * 0.5; // a tree with a middle version needs all its leaves only when you stand before it
        const close = away < (is === t.near ? full * 1.15 : full);
        const middle = !close && away < (is === t.far || is === t.low ? reach * MIDDLE : reach * MIDDLE * 1.1);
        if (close && t.near < 0) t.near = idOf(names[i]);
        const want = close ? t.near : middle ? t.mid : beyond ? t.low : t.far;
        if (want === is) continue;
        now[i] = want;
        changed = dirty = true;
      }
      return changed;
    },
    /** Move one model without a new list: for things that move on every frame. */
    move(i: number, p: Placed) {
      place(i, p);
      [versions[i].x, versions[i].z] = [p.x, p.z];
    },
    /**
     * Put the things that `camera` sees into the memory of the card. Call it before each picture. When the shadow map is drawn
     * too, it also takes what is behind you, down to the radius `least`: a shadow can fall in front of you. With no camera it
     * takes everything.
     */
    sort(camera: PerspectiveCamera | null, least = Infinity) {
      if (!mesh.visible || (all && !camera && !dirty)) return;
      if (dirty && !whole && casts) joinRare(); // what moves has no shadow on the map, and is not joined
      for (const s of shapes) if (s.bucket) s.bucket.next.length = 0;
      if (camera) frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const eye = camera?.position;
      const wide = camera ? Math.tan((camera.fov * Math.PI) / 360) : 0;
      for (let i = 0; i < shown; i++) {
        if (inJoined.has(i)) continue;
        const id = now[i];
        if (eye && !whole) {
          ball.copy(shapes[id].geometry.boundingSphere!).applyMatrix4(m.fromArray(matrices, i * 16));
          if (ball.radius < least && (ball.radius < TINY * wide * ball.center.distanceTo(eye) || !frustum.intersectsSphere(ball))) continue;
        }
        (shapes[id].bucket ?? bucketOf(id, 8)).next.push(i);
      }
      for (const [id, s] of shapes.entries()) {
        if (!s.bucket) continue;
        const { next } = s.bucket;
        const b = next.length > s.bucket.room ? bucketOf(id, next.length) : s.bucket;
        b.mesh.count = next.length;
        // three.js sends the points of a shape when its mesh shows for the first time, also when it draws none of it.
        b.mesh.visible = next.length > 0 || !b.sent;
        b.sent = true;
        if (!dirty && b.list.length === next.length && next.every((v, k) => v === b.list[k])) continue;
        const [to, colors] = [b.mesh.instanceMatrix.array, b.tint.array];
        next.forEach((i, k) => {
          for (let j = 0; j < 16; j++) to[k * 16 + j] = matrices[i * 16 + j];
          for (let j = 0; j < 4; j++) colors[k * 4 + j] = tints[i * 4 + j];
        });
        for (const a of [b.mesh.instanceMatrix, b.tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, next.length * a.itemSize); a.needsUpdate = true; }
        b.list = next.slice();
      }
      all = !camera;
      dirty = false;
    },
    dispose() {
      joined?.geometry.dispose();
      joined?.dispose();
      for (const { bucket } of shapes) { bucket?.mesh.geometry.dispose(); bucket?.mesh.dispose(); }
    }
  };
}
