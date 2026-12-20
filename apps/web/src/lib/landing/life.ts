/**
 * Life in the city: cars (sedans, SUVs, buses) that keep a gap and stop at red lights, people who walk the
 * sidewalks and the park paths, and dogs on leads. Every model is a few merged boxes and prisms with vertex
 * colours, so a whole city of them is a handful of draw calls.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Object3D,
  SphereGeometry,
  Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PITCH, ROAD, WATER_IN, WATER_OUT, isBridge, isLandAt, rgb, roadCentre, roadExists } from './common';
import { signal, type LightSpec } from './street';

type C = [number, number, number];
const WHITE: C = [1, 1, 1];

// ── Geometry helpers ────────────────────────────────────────────────────────────────────────────

const tint = (g: BufferGeometry, c: C) => {
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new BufferAttribute(a, 3));
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: C, rx = 0) => {
  const g = new BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  return tint(g.translate(x, y, z), c);
};
/** Wheels lie on their side: a tyre, and a lighter hub that shows on the outside. */
const wheel = (x: number, y: number, z: number, r: number, w: number) => [
  tint(new CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2).translate(x, y, z), [0.03, 0.03, 0.035]),
  tint(new CylinderGeometry(r * 0.55, r * 0.55, w * 1.08, 10).rotateZ(Math.PI / 2).translate(x, y, z), [0.55, 0.56, 0.58])
];
/** A box that narrows toward the top and can lean back: windscreens and bonnets. */
function prism(wb: number, db: number, wt: number, dt: number, h: number, x: number, y: number, z: number, zTop: number, c: C) {
  const b = [[-wb / 2, 0, -db / 2], [wb / 2, 0, -db / 2], [wb / 2, 0, db / 2], [-wb / 2, 0, db / 2]];
  const t = [[-wt / 2, h, zTop - dt / 2], [wt / 2, h, zTop - dt / 2], [wt / 2, h, zTop + dt / 2], [-wt / 2, h, zTop + dt / 2]];
  const quad = (a: number[], bb: number[], cc: number[], d: number[]) => [a, bb, cc, a, cc, d];
  const tris = [
    ...quad(b[3], b[2], t[2], t[3]), // front
    ...quad(b[1], b[0], t[0], t[1]), // back
    ...quad(b[0], b[3], t[3], t[0]), // left
    ...quad(b[2], b[1], t[1], t[2]), // right
    ...quad(t[3], t[2], t[1], t[0]) // top
  ];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(tris.flat()), 3));
  g.computeVertexNormals();
  g.translate(x, y, z);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}
const GLASS: C = [0.05, 0.07, 0.1];
const DARK: C = [0.06, 0.06, 0.07];
const LAMP: C = [1, 0.93, 0.78];
const TAIL: C = [0.85, 0.08, 0.06];
const merge = (parts: BufferGeometry[]) => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;

// ── Cars ─────────────────────────────────────────────────────────────────────────────────────────

function sedan() {
  return merge([
    box(0.78, 0.26, 1.92, 0, 0.3, 0, WHITE),
    box(0.76, 0.1, 0.55, 0, 0.45, 0.68, WHITE), // bonnet
    box(0.76, 0.12, 0.42, 0, 0.46, -0.72, WHITE), // boot
    prism(0.72, 1.0, 0.6, 0.62, 0.3, 0, 0.44, -0.08, -0.12, GLASS), // the glass of the cabin
    box(0.6, 0.04, 0.6, 0, 0.77, -0.2, WHITE), // roof
    box(0.82, 0.09, 0.06, 0, 0.22, 0.97, DARK),
    box(0.82, 0.09, 0.06, 0, 0.22, -0.97, DARK),
    box(0.16, 0.06, 0.04, 0.27, 0.38, 0.97, LAMP),
    box(0.16, 0.06, 0.04, -0.27, 0.38, 0.97, LAMP),
    box(0.16, 0.05, 0.04, 0.27, 0.4, -0.97, TAIL),
    box(0.16, 0.05, 0.04, -0.27, 0.4, -0.97, TAIL),
    ...[1, -1].flatMap((sx) => [0.6, -0.6].flatMap((z) => wheel(sx * 0.4, 0.17, z, 0.17, 0.12)))
  ]);
}
function suv() {
  return merge([
    box(0.86, 0.36, 2.06, 0, 0.38, 0, WHITE),
    box(0.84, 0.08, 0.5, 0, 0.6, 0.78, WHITE),
    prism(0.8, 1.5, 0.72, 1.28, 0.42, 0, 0.56, -0.25, -0.28, GLASS),
    box(0.74, 0.05, 1.26, 0, 0.99, -0.28, WHITE),
    box(0.9, 0.1, 0.06, 0, 0.26, 1.04, DARK),
    box(0.9, 0.1, 0.06, 0, 0.26, -1.04, DARK),
    box(0.18, 0.08, 0.04, 0.3, 0.46, 1.04, LAMP),
    box(0.18, 0.08, 0.04, -0.3, 0.46, 1.04, LAMP),
    box(0.16, 0.14, 0.04, 0.32, 0.56, -1.04, TAIL),
    box(0.16, 0.14, 0.04, -0.32, 0.56, -1.04, TAIL),
    ...[1, -1].flatMap((sx) => [0.68, -0.68].flatMap((z) => wheel(sx * 0.43, 0.2, z, 0.2, 0.14)))
  ]);
}
function bus() {
  return merge([
    box(1.04, 1.1, 5.1, 0, 0.82, 0, WHITE),
    box(1.06, 0.42, 4.6, 0, 1.08, -0.1, GLASS), // the window band
    box(0.98, 0.5, 0.05, 0, 1.0, 2.54, GLASS), // windscreen
    box(1.0, 0.08, 5.1, 0, 1.4, 0, [0.85, 0.85, 0.85]), // roof
    box(1.08, 0.12, 5.12, 0, 0.36, 0, DARK), // skirt
    box(0.22, 0.1, 0.04, 0.36, 0.45, 2.56, LAMP),
    box(0.22, 0.1, 0.04, -0.36, 0.45, 2.56, LAMP),
    box(0.2, 0.2, 0.04, 0.38, 0.8, -2.56, TAIL),
    box(0.2, 0.2, 0.04, -0.38, 0.8, -2.56, TAIL),
    ...[1, -1].flatMap((sx) => [1.6, -1.6, -2.0].flatMap((z) => wheel(sx * 0.5, 0.24, z, 0.24, 0.16)))
  ]);
}

const CAR_COLORS: C[] = [
  [0.78, 0.78, 0.8], [0.1, 0.1, 0.11], [0.6, 0.07, 0.07], [0.08, 0.16, 0.38], [0.88, 0.88, 0.86], [0.32, 0.34, 0.36], [0.76, 0.56, 0.1], [0.12, 0.3, 0.2], [0.95, 0.74, 0.08]
];
const BUS_COLORS: C[] = [[0.85, 0.86, 0.9], [0.12, 0.3, 0.6], [0.8, 0.45, 0.1]];
const PATTERN = [0, 0, 1, 0, 0, 1, 0, 2, 0, 1]; // sedan, suv, bus
const SPEC = [
  { len: 2.1, front: 0.97, side: 0.27, head: 0.38, tail: 0.4 },
  { len: 2.3, front: 1.04, side: 0.31, head: 0.5, tail: 0.6 },
  { len: 5.5, front: 2.57, side: 0.37, head: 0.46, tail: 0.82 }
];
const CAR_R = 200; // how far from the camera cars live
const CAR_ROADS = 3; // blocks either side of the camera that carry cars: traffic is thick where you look

type Car = { type: number; slot: number; along: boolean; road: number; dir: number; s: number; v: number; vmax: number; live: boolean };

export function makeTraffic(rand: () => number, max: number) {
  const mat = () => new MeshLambertMaterial({ vertexColors: true });
  const counts = [0, 0, 0];
  const cars: Car[] = Array.from({ length: max }, (_, k) => {
    const type = PATTERN[k % PATTERN.length];
    const c: Car = { type, slot: counts[type]++, along: rand() < 0.6, road: 0, dir: rand() < 0.5 ? 1 : -1, s: 0, v: 0, vmax: (type === 2 ? 4.2 : 5.5) + rand() * 4, live: false };
    return c;
  });
  const meshes = [sedan(), suv(), bus()].map((g, t) => new InstancedMesh(g, mat(), counts[t]));
  cars.forEach((c) => {
    const col = c.type === 2 ? BUS_COLORS[Math.floor(rand() * BUS_COLORS.length)] : CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)];
    meshes[c.type].setColorAt(c.slot, rgb(...col));
  });
  for (const m of meshes) {
    m.frustumCulled = false;
    m.count = 0;
  }

  const lights: LightSpec[] = [];
  for (let k = 0; k < max; k++) {
    for (let q = 0; q < 2; q++) lights.push({ x: 0, y: -999, z: 0, color: [1, 0.95, 0.82], size: 0.22, nightOnly: true });
    for (let q = 0; q < 2; q++) lights.push({ x: 0, y: -999, z: 0, color: [1, 0.12, 0.08], size: 0.16, nightOnly: false });
  }

  const laneX = (c: Car) => roadCentre(c.road) - c.dir * 1.6;
  const laneZ = (c: Car) => roadCentre(c.road) + c.dir * 1.6;
  const respawn = (c: Car, fx: number, fz: number, anywhere: boolean) => {
    for (let tries = 0; tries < 6; tries++) {
      c.along = rand() < 0.6;
      c.dir = rand() < 0.5 ? 1 : -1;
      const f = c.along ? fx : fz;
      const g = c.along ? fz : fx;
      c.road = Math.floor(f / PITCH - 0.5) + Math.floor(rand() * (2 * CAR_ROADS + 1)) - CAR_ROADS;
      if (c.along && !roadExists(c.road)) continue; // the avenues that would be in the rivers do not exist
      c.s = anywhere ? g + (rand() * 2 - 1) * CAR_R : g - c.dir * CAR_R + rand() * 40;
      keepOnLand(c);
      break;
    }
    c.v = c.vmax * 0.8;
  };
  /** A street car must not drive into a river: off a bridge street it turns round at the bank. */
  const keepOnLand = (c: Car) => {
    if (c.along || isBridge(c.road)) return;
    if (isLandAt(c.s, laneZ(c))) return;
    const inner = Math.abs(c.s) < (WATER_IN + WATER_OUT) / 2;
    const sign = Math.sign(c.s) || 1;
    c.s = sign * (inner ? WATER_IN - 6 : WATER_OUT + 6);
    c.dir = inner ? -sign : sign;
  };
  const o = new Object3D();
  const lanes = new Map<string, Car[]>();
  return {
    meshes,
    lights,
    /** Move the cars and their lights. `first` is the index of their first light in the light buffer. */
    update(dt: number, fx: number, fz: number, time: number, active: number, pos: BufferAttribute, first: number, started: boolean) {
      const want = [0, 0, 0];
      lanes.clear();
      for (let k = 0; k < active; k++) {
        const c = cars[k];
        want[c.type]++;
        const f = c.along ? fx : fz;
        const g = c.along ? fz : fx;
        const off = Math.abs(roadCentre(c.road) - f) > (CAR_ROADS + 2) * PITCH || Math.abs(c.s - g) > CAR_R + 20;
        if (!c.live || off) {
          respawn(c, fx, fz, !c.live);
          c.live = true;
        }
        const key = (c.along ? 'a' : 's') + c.road + (c.dir > 0 ? '+' : '-');
        let l = lanes.get(key);
        if (!l) lanes.set(key, (l = []));
        l.push(c);
      }
      meshes.forEach((m, t) => (m.count = want[t]));
      for (const l of lanes.values()) {
        const dir = l[0].dir;
        l.sort((a, b) => (a.s - b.s) * dir); // the last one leads
        for (let q = 0; q < l.length; q++) {
          const c = l[q];
          let gap = 99;
          if (q + 1 < l.length) gap = (l[q + 1].s - c.s) * dir - (SPEC[c.type].len + SPEC[l[q + 1].type].len) / 2 + 0.1;
          // The next crossing ahead, and whether its light is red for this lane.
          const n = dir > 0 ? Math.floor(c.s / PITCH - 0.5) + 1 : Math.ceil(c.s / PITCH - 0.5) - 1;
          const stop = Math.abs(roadCentre(n) - c.s) - ROAD - SPEC[c.type].len / 2 - 0.3;
          if (stop > -0.3 && stop < 18) {
            const sg = signal(c.along ? c.road : n, c.along ? n : c.road, time);
            const state = c.along ? sg.avenue : sg.street;
            if (state === 2 || (state === 1 && stop > 5)) gap = Math.min(gap, stop);
          }
          const vt = c.vmax * Math.min(1, Math.max(0, (gap - 1.2) / 9));
          c.v += Math.max(-9 * dt, Math.min(3 * dt, vt - c.v));
          if (started) {
            c.s += dir * c.v * dt;
            if (!c.along) keepOnLand(c);
          }
        }
      }
      for (let k = 0; k < max; k++) {
        const b = first + k * 4;
        if (k >= active) {
          for (let q = 0; q < 4; q++) pos.setXYZ(b + q, 0, -999, 0);
          continue;
        }
        const c = cars[k];
        const sp = SPEC[c.type];
        const x = c.along ? laneX(c) : c.s;
        const z = c.along ? c.s : laneZ(c);
        const yaw = c.along ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        o.position.set(x, 0, z);
        o.rotation.set(0, yaw, 0);
        o.updateMatrix();
        meshes[c.type].setMatrixAt(c.slot, o.matrix);
        const fx2 = Math.sin(yaw), fz2 = Math.cos(yaw);
        const rx = fz2, rz = -fx2;
        for (let q = 0; q < 2; q++) {
          const side = q ? sp.side : -sp.side;
          pos.setXYZ(b + q, x + fx2 * sp.front + rx * side, sp.head, z + fz2 * sp.front + rz * side);
          pos.setXYZ(b + 2 + q, x - fx2 * sp.front + rx * side, sp.tail, z - fz2 * sp.front + rz * side);
        }
      }
      for (const m of meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      pos.needsUpdate = true;
    }
  };
}

// ── People and dogs ──────────────────────────────────────────────────────────────────────────────

const SHIRTS: C[] = [
  [0.15, 0.18, 0.28], [0.5, 0.12, 0.12], [0.2, 0.2, 0.2], [0.7, 0.62, 0.48], [0.12, 0.3, 0.32], [0.55, 0.5, 0.45], [0.35, 0.22, 0.4], [0.82, 0.82, 0.8], [0.85, 0.55, 0.15], [0.2, 0.4, 0.7], [0.75, 0.2, 0.3]
];
const TROUSERS: C[] = [[0.12, 0.15, 0.25], [0.1, 0.1, 0.11], [0.3, 0.25, 0.2], [0.35, 0.36, 0.4], [0.2, 0.28, 0.45]];
const SKIN: C[] = [[0.93, 0.76, 0.62], [0.78, 0.57, 0.42], [0.55, 0.38, 0.26], [0.36, 0.25, 0.18], [0.86, 0.66, 0.52]];
const HAIR: C[] = [[0.06, 0.05, 0.05], [0.25, 0.15, 0.08], [0.5, 0.38, 0.2], [0.75, 0.62, 0.35], [0.35, 0.35, 0.37], [0.1, 0.07, 0.05]];
const FUR: C[] = [[0.72, 0.52, 0.3], [0.08, 0.08, 0.09], [0.9, 0.88, 0.82], [0.4, 0.26, 0.15], [0.55, 0.55, 0.58], [0.82, 0.68, 0.45]];
const PEOPLE_R = 150;
const BODY = new Vector3(1.25, 1.25, 1.25); // a person is 0.68 units tall in the world; a little more reads from far away
const PARK_WALKERS = 90;

type Walker = {
  mode: number; // 0 sidewalk, 1 park path
  along: boolean; road: number; side: number; s: number; dir: number; speed: number; phase: number; live: boolean;
  px: number; pz: number; size: number; dog: number;
};

export function makePeople(rand: () => number, max: number) {
  const mat = () => new MeshLambertMaterial({ vertexColors: true });
  const walkers: Walker[] = Array.from({ length: max }, (_, k) => ({
    mode: k < PARK_WALKERS ? 1 : 0, along: rand() < 0.6, road: 0, side: rand() < 0.5 ? -1 : 1, s: 0, dir: rand() < 0.5 ? 1 : -1,
    speed: 0.5 + rand() * 0.35, phase: rand() * 6.3, live: false, px: 0, pz: 0, size: 0.92 + rand() * 0.16, dog: k % 3 === 0 ? Math.floor(k / 3) : -1
  }));
  const dogs = Math.ceil(max / 3);

  const torso = new InstancedMesh(tint(new SphereGeometry(1, 10, 8).scale(0.115, 0.2, 0.075).translate(0, 0.44, 0), WHITE), mat(), max);
  const head = new InstancedMesh(tint(new SphereGeometry(0.072, 10, 8).translate(0, 0.68, 0), WHITE), mat(), max);
  const hair = new InstancedMesh(tint(new SphereGeometry(0.078, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58).translate(0, 0.69, -0.006), WHITE), mat(), max);
  const leg = new InstancedMesh(
    merge([box(0.07, 0.3, 0.08, 0, -0.15, 0, WHITE), box(0.075, 0.045, 0.13, 0, -0.3, 0.02, DARK)]),
    mat(), max * 2
  );
  const arm = new InstancedMesh(box(0.05, 0.22, 0.06, 0, -0.11, 0, WHITE), mat(), max * 2);
  const hand = new InstancedMesh(tint(new SphereGeometry(0.032, 6, 5).translate(0, -0.25, 0), WHITE), mat(), max * 2);
  for (let k = 0; k < max; k++) {
    const shirt = rgb(...SHIRTS[Math.floor(rand() * SHIRTS.length)]);
    const skin = rgb(...SKIN[Math.floor(rand() * SKIN.length)]);
    const trousers = rgb(...TROUSERS[Math.floor(rand() * TROUSERS.length)]);
    torso.setColorAt(k, shirt);
    head.setColorAt(k, skin);
    hair.setColorAt(k, rgb(...HAIR[Math.floor(rand() * HAIR.length)]));
    leg.setColorAt(k * 2, trousers);
    leg.setColorAt(k * 2 + 1, trousers);
    arm.setColorAt(k * 2, shirt);
    arm.setColorAt(k * 2 + 1, shirt);
    hand.setColorAt(k * 2, skin);
    hand.setColorAt(k * 2 + 1, skin);
  }

  const dogBody = new InstancedMesh(
    merge([
      box(0.1, 0.1, 0.26, 0, 0.19, 0, WHITE),
      box(0.095, 0.11, 0.1, 0, 0.2, 0.11, WHITE),
      box(0.05, 0.1, 0.06, 0, 0.25, 0.17, WHITE, -0.5), // neck
      box(0.08, 0.075, 0.09, 0, 0.29, 0.22, WHITE), // head
      box(0.045, 0.04, 0.06, 0, 0.275, 0.285, [0.14, 0.1, 0.09]), // snout
      box(0.025, 0.05, 0.03, 0.035, 0.34, 0.2, [0.5, 0.45, 0.4]),
      box(0.025, 0.05, 0.03, -0.035, 0.34, 0.2, [0.5, 0.45, 0.4]),
      box(0.025, 0.025, 0.1, 0, 0.25, -0.17, WHITE, 0.6) // tail
    ]),
    mat(), dogs
  );
  const dogLeg = new InstancedMesh(box(0.032, 0.14, 0.032, 0, -0.07, 0, WHITE), mat(), dogs * 4);
  const leash = new InstancedMesh(tint(new BoxGeometry(0.008, 0.008, 1).translate(0, 0, 0.5), [0.7, 0.1, 0.1]), mat(), dogs);
  for (let d = 0; d < dogs; d++) {
    const fur = rgb(...FUR[Math.floor(rand() * FUR.length)]);
    dogBody.setColorAt(d, fur);
    for (let q = 0; q < 4; q++) dogLeg.setColorAt(d * 4 + q, fur);
    leash.setColorAt(d, rgb(1, 1, 1));
  }
  const meshes = [torso, head, hair, leg, arm, hand, dogBody, dogLeg, leash];
  for (const m of meshes) {
    m.frustumCulled = false;
    m.count = 0;
  }

  let parks: { x: number; z: number }[] = [];
  const base = new Matrix4(), part = new Matrix4(), tmp = new Matrix4(), rot = new Matrix4(), dm = new Matrix4(), sc = new Vector3();
  const a = new Vector3(), b = new Vector3(), up = new Vector3(0, 1, 0);
  const half = PITCH - 2 * 4.6 - 1.2;

  return {
    meshes,
    /** The park blocks near the camera, so some people stroll along their paths. */
    setParks(list: { x: number; z: number }[]) {
      parks = list;
    },
    update(dt: number, fx: number, fz: number, time: number, active: number) {
      torso.count = head.count = hair.count = active;
      leg.count = arm.count = hand.count = active * 2;
      let nd = 0;
      for (let k = 0; k < active; k++) {
        const w = walkers[k];
        if (w.mode === 1) {
          // A park walker keeps to the path through a park near the camera.
          if (!w.live || Math.hypot(w.px - fx, w.pz - fz) > 180) {
            const near = parks.filter((p) => Math.hypot(p.x - fx, p.z - fz) < 150);
            const pick = near.length ? near[Math.floor(rand() * near.length)] : null;
            if (pick) {
              w.px = pick.x;
              w.pz = pick.z;
              w.along = rand() < 0.5;
              w.s = (rand() * 2 - 1) * (half / 2 - 1.5);
              w.side = rand() < 0.5 ? -0.7 : 0.7;
              w.live = true;
            } else w.live = false;
          }
          if (!w.live) continue;
          w.s += w.dir * w.speed * dt;
          if (Math.abs(w.s) > half / 2 - 1.5) {
            w.s = Math.sign(w.s) * (half / 2 - 1.5);
            w.dir = -w.dir;
          }
        } else {
          const f = w.along ? fx : fz;
          const g = w.along ? fz : fx;
          if (!w.live || Math.abs(roadCentre(w.road) - f) > 5 * PITCH || Math.abs(w.s - g) > PEOPLE_R + 15) {
            w.along = rand() < 0.6;
            w.dir = rand() < 0.5 ? 1 : -1;
            w.side = rand() < 0.5 ? -1 : 1;
            const ff = w.along ? fx : fz;
            const gg = w.along ? fz : fx;
            w.road = Math.floor(ff / PITCH - 0.5) + Math.floor(rand() * 9) - 4;
            w.s = w.live ? gg - w.dir * PEOPLE_R + rand() * 20 : gg + (rand() * 2 - 1) ** 3 * PEOPLE_R; // at first, most are near the camera
            // Nobody walks into a river, or along an avenue that is not there.
            if (w.along && !roadExists(w.road)) w.road = Math.floor(ff / PITCH - 0.5);
            if (w.along && !roadExists(w.road)) w.road = 0;
            if (!w.along && !isBridge(w.road) && Math.abs(w.s) > WATER_IN - 6) w.s = Math.sign(w.s) * (WATER_IN - 8) * rand();
            w.live = true;
          }
          w.s += w.dir * w.speed * dt;
          if (!w.along && !isBridge(w.road) && !isLandAt(w.s, roadCentre(w.road))) {
            w.dir = -w.dir;
            w.s += w.dir * w.speed * dt * 3;
          }
        }
        const step = time * w.speed * 7 + w.phase;
        const swing = Math.sin(step) * 0.7;
        const bob = Math.abs(Math.cos(step)) * 0.02;
        const off = w.mode === 1 ? w.side : w.side * (3.9 + ((w.phase * 7.3) % 1) * 0.4);
        const x = w.mode === 1 ? (w.along ? w.px + off : w.px + w.s) : w.along ? roadCentre(w.road) + off : w.s;
        const z = w.mode === 1 ? (w.along ? w.pz + w.s : w.pz + off) : w.along ? w.s : roadCentre(w.road) + off;
        const dirx = w.along ? 0 : w.dir, dirz = w.along ? w.dir : 0;
        const yaw = Math.atan2(dirx, dirz);
        base.makeRotationY(yaw).scale(sc.copy(BODY).multiplyScalar(w.size)).setPosition(x, bob, z);
        torso.setMatrixAt(k, base);
        head.setMatrixAt(k, base);
        hair.setMatrixAt(k, base);
        for (let q = 0; q < 2; q++) {
          const sgn = q ? 1 : -1;
          part.makeTranslation(sgn * 0.05, 0.3, 0).multiply(rot.makeRotationX(swing * sgn));
          leg.setMatrixAt(k * 2 + q, tmp.multiplyMatrices(base, part));
          part.makeTranslation(sgn * 0.13, 0.52, 0).multiply(rot.makeRotationX(-swing * sgn * 0.9));
          tmp.multiplyMatrices(base, part);
          arm.setMatrixAt(k * 2 + q, tmp);
          hand.setMatrixAt(k * 2 + q, tmp);
        }
        // The dog: beside its owner and a little ahead, with a lead to the owner's hand.
        if (w.dog >= 0 && nd < dogs) {
          const d = nd++;
          const side = (w.phase > 3 ? 1 : -1) * 0.55 * BODY.x * w.size;
          const px = x + dirz * side + dirx * 0.2, pz = z - dirx * side + dirz * 0.2;
          const gait = step * 1.7;
          dm.makeRotationY(yaw + Math.sin(step * 0.5) * 0.12).scale(sc.copy(BODY).multiplyScalar(w.size)).setPosition(px, Math.abs(Math.sin(gait)) * 0.015, pz);
          dogBody.setMatrixAt(d, dm);
          for (let q = 0; q < 4; q++) {
            const front = q < 2 ? 0.095 : -0.095, left = q % 2 ? 0.035 : -0.035;
            const swingD = Math.sin(gait + (q === 0 || q === 3 ? 0 : Math.PI)) * 0.8;
            part.makeTranslation(left, 0.15, front).multiply(rot.makeRotationX(swingD));
            dogLeg.setMatrixAt(d * 4 + q, tmp.multiplyMatrices(dm, part));
          }
          a.set(x + dirz * 0.13 * BODY.x * (side > 0 ? 1 : -1), 0.3 * BODY.x * w.size, z - dirx * 0.13 * BODY.x * (side > 0 ? 1 : -1));
          b.set(px + dirx * 0.2 * BODY.x * w.size, 0.3 * BODY.x * w.size, pz + dirz * 0.2 * BODY.x * w.size);
          const len = Math.max(0.01, a.distanceTo(b));
          dm.lookAt(a, b, up).setPosition(a);
          dm.scale(sc.set(1, 1, len));
          leash.setMatrixAt(d, dm);
        }
      }
      dogBody.count = leash.count = nd;
      dogLeg.count = nd * 4;
      for (const m of meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  };
}
