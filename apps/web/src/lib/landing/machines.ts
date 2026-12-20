/**
 * Building sites along the whole city. Each site has a tower crane that turns and swings a load, an
 * excavator that digs, a dump truck that tips its bed, a pile of soil and traffic cones.
 * Every machine type is one instanced mesh, so a hundred sites cost a handful of draw calls.
 */
import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  Euler,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rgb } from './common';
import type { SiteSpot } from './city';

export const MAX_SITES = 240;

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const g = new BoxGeometry(w, h, d);
  g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)));
  return g;
};
const merge = (parts: BufferGeometry[]) => mergeGeometries(parts)!;

const MAST_H = 26;
const JIB = 17;
const BACK = 6;

/** A lattice mast: four chords, a rung on every level, and a diagonal on every face. */
function craneMast() {
  const s = 0.55;
  const parts: BufferGeometry[] = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(box(0.16, MAST_H, 0.16, sx * s, MAST_H / 2, sz * s));
  const step = 1.3;
  for (let y = 0, k = 0; y < MAST_H - step; y += step, k++) {
    parts.push(box(2 * s, 0.07, 0.07, 0, y, s), box(2 * s, 0.07, 0.07, 0, y, -s), box(0.07, 0.07, 2 * s, s, y, 0), box(0.07, 0.07, 2 * s, -s, y, 0));
    const a = Math.atan2(step, 2 * s);
    const len = Math.hypot(step, 2 * s);
    const sg = k % 2 ? 1 : -1;
    parts.push(box(len, 0.06, 0.06, 0, y + step / 2, s, 0, 0, sg * a), box(len, 0.06, 0.06, 0, y + step / 2, -s, 0, 0, -sg * a));
    parts.push(box(0.06, 0.06, len, s, y + step / 2, 0, sg * a, 0, 0), box(0.06, 0.06, len, -s, y + step / 2, 0, -sg * a, 0, 0));
  }
  parts.push(box(2.6, 0.4, 2.6, 0, 0.2, 0)); // the foot
  return merge(parts);
}

/** The part that turns: turntable, cab, jib and counter-jib with ties, and the counterweights. */
function craneHead() {
  const parts: BufferGeometry[] = [];
  parts.push(box(1.5, 0.7, 1.5, 0, 0.35, 0), box(1.0, 0.9, 1.0, 0.7, 0.25, 1.1));
  for (const z of [-0.5, 0.5]) parts.push(box(JIB, 0.1, 0.1, JIB / 2, 0.9, z), box(BACK, 0.1, 0.1, -BACK / 2, 0.9, z));
  parts.push(box(JIB, 0.1, 0.1, JIB / 2, 1.9, 0), box(BACK, 0.1, 0.1, -BACK / 2, 1.5, 0));
  const step = 1.2;
  for (let x = 0.8, k = 0; x < JIB - step; x += step, k++) {
    const a = Math.atan2(1.0, step / 2);
    const len = Math.hypot(1.0, step / 2);
    for (const z of [-0.5, 0.5]) {
      parts.push(box(len, 0.06, 0.06, x + step / 4, 1.4, z * 0.5, 0, 0, a), box(len, 0.06, 0.06, x + (3 * step) / 4, 1.4, z * 0.5, 0, 0, -a));
    }
    parts.push(box(0.06, 0.06, 1.0, x, 0.9, 0));
  }
  // The apex and the ties from it to the ends of the jibs.
  for (const [x, z] of [[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [-0.5, -0.5]]) parts.push(box(0.1, 6, 0.1, x * 0.5, 3.6, z * 0.5, 0.05 * x, 0, 0));
  const tie = (x1: number, y1: number, x0: number, y0: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    return box(len, 0.05, 0.05, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, Math.atan2(y1 - y0, x1 - x0));
  };
  parts.push(tie(JIB - 0.3, 1.9, 0, 6.6), tie(-BACK + 0.2, 1.5, 0, 6.6));
  for (let k = 0; k < 4; k++) parts.push(box(0.7, 1.4, 1.2, -BACK + 0.5 + k * 0.75, 0.3, 0));
  return merge(parts);
}

/** An excavator, in the parts that move: tracks and chassis, the turret and cab, boom, stick and bucket. */
const excavator = () => ({
  base: merge([box(0.35, 0.34, 2.2, -0.62, 0.17, 0), box(0.35, 0.34, 2.2, 0.62, 0.17, 0), box(1.3, 0.3, 1.5, 0, 0.42, 0)]),
  turret: merge([box(1.5, 0.6, 1.7, 0, 0.9, 0), box(0.8, 0.8, 0.8, 0.35, 1.5, 0.35), box(1.4, 0.55, 0.5, 0, 1.0, -0.95)]),
  boom: box(0.22, 0.28, 2.6, 0, 0, 1.3),
  stick: box(0.18, 0.22, 1.9, 0, 0, 0.95),
  bucket: merge([box(0.7, 0.5, 0.5, 0, -0.15, 0.1), box(0.7, 0.08, 0.35, 0, -0.42, 0.35)])
});

/** A dump truck: chassis and wheels, the cab, and the tipping bed. */
const truck = () => ({
  base: merge([box(1.2, 0.35, 3.4, 0, 0.55, 0), ...[-1.2, 1.0].flatMap((z) => [-0.62, 0.62].map((x) => box(0.28, 0.7, 0.7, x, 0.35, z)))]),
  cab: merge([box(1.15, 1.0, 0.9, 0, 1.2, 1.35), box(1.0, 0.45, 0.05, 0, 1.5, 1.82)]),
  bed: box(1.35, 0.8, 2.4, 0, 1.2, -1.2)
});

export function makeMachines() {
  const yellow = new MeshLambertMaterial({ color: rgb(0.9, 0.66, 0.1) });
  const orange = new MeshLambertMaterial({ color: rgb(0.88, 0.4, 0.08) });
  const dark = new MeshLambertMaterial({ color: rgb(0.1, 0.1, 0.11) });
  const grey = new MeshLambertMaterial({ color: rgb(0.45, 0.46, 0.48) });
  const soil = new MeshLambertMaterial({ color: rgb(0.36, 0.26, 0.17) });
  const cone = new MeshLambertMaterial({ color: rgb(1, 0.4, 0.05) });

  const ex = excavator();
  const tk = truck();
  const mk = (g: BufferGeometry, mat: MeshLambertMaterial, n = MAX_SITES) => {
    const m = new InstancedMesh(g, mat, n);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  };
  const mast = mk(craneMast(), yellow);
  const head = mk(craneHead(), yellow);
  const load = mk(box(1.6, 0.7, 0.7), grey);
  const cable = mk(box(0.03, 1, 0.03).translate(0, -0.5, 0), dark);
  const exBase = mk(ex.base, dark);
  const exTurret = mk(ex.turret, yellow);
  const exBoom = mk(ex.boom, yellow);
  const exStick = mk(ex.stick, yellow);
  const exBucket = mk(ex.bucket, dark);
  const tkBase = mk(tk.base, dark);
  const tkCab = mk(tk.cab, orange);
  const tkBed = mk(tk.bed, yellow);
  const pile = mk(new IcosahedronGeometry(1, 1).scale(1, 0.45, 1), soil);
  const cones = mk(new ConeGeometry(0.16, 0.5, 8).translate(0, 0.25, 0), cone, MAX_SITES * 8);
  const meshes = [mast, head, load, cable, exBase, exTurret, exBoom, exStick, exBucket, tkBase, tkCab, tkBed, pile, cones];

  type Placed = { x: number; z: number; rot: number; seed: number; cx: number; cz: number; ex: number; ez: number; tx: number; tz: number; hasEx: boolean; hasTk: boolean };
  let placed: Placed[] = [];
  const rotate = (rot: number, dx: number, dz: number): [number, number] => {
    // A quarter turn about the block centre, rot times.
    let x = dx, z = dz;
    for (let k = 0; k < rot; k++) [x, z] = [-z, x];
    return [x, z];
  };

  const m = new Matrix4(), base = new Matrix4(), t = new Matrix4(), r = new Matrix4(), q = new Matrix4();
  const bp = new Matrix4(), sp = new Matrix4(), bk = new Matrix4();
  const place = (mesh: InstancedMesh, i: number, mat: Matrix4) => mesh.setMatrixAt(i, mat);

  return {
    meshes,
    /** Red lights for the crane tops. */
    craneTops: () => placed.map((p) => ({ x: p.cx, y: MAST_H + 7, z: p.cz })),
    /** Lay out the sites of a window. The machines stand in the half of the block that has no building. */
    fill(sites: SiteSpot[]) {
      placed = sites.slice(0, MAX_SITES).map((s) => {
        // In the unrotated layout the building is on the -x side, so the machines are on the +x side.
        const put = (dx: number, dz: number) => {
          const [rx, rz] = rotate(s.rot, dx, dz);
          return [s.x + rx, s.z + rz] as const;
        };
        const [cx, cz] = put(9.5, -9);
        const [ex, ez] = put(7, 7);
        const [tx, tz] = put(10.5, 0);
        // Every site has a crane. Most have a digger or a truck, and only a few have both.
        return { ...s, cx, cz, ex, ez, tx, tz, hasEx: s.seed < 0.62, hasTk: s.seed > 0.4 };
      });
      const n = placed.length;
      for (const k of [mast, head, load, cable, pile]) k.count = n;
      const nEx = placed.filter((p) => p.hasEx).length, nTk = placed.filter((p) => p.hasTk).length;
      for (const k of [exBase, exTurret, exBoom, exStick, exBucket]) k.count = nEx;
      for (const k of [tkBase, tkCab, tkBed]) k.count = nTk;
      cones.count = Math.min(n * 8, MAX_SITES * 8);
      let c = 0;
      placed.forEach((p, i) => {
        base.makeRotationY(0).setPosition(p.cx, 0, p.cz);
        place(mast, i, base);
        const [px, pz] = [p.x, p.z];
        // The soil pile and the cones.
        const [sx, sz] = rotate(p.rot, 3.5, 9.5);
        place(pile, i, m.makeScale(2.6 + p.seed, 1.4, 2.2).setPosition(px + sx, 0.1, pz + sz));
        const spots: [number, number][] = [[1.5, -13], [1.5, 13], [13, -13], [13, 13], [1.5, -5], [1.5, 5], [13, -5], [13, 5]];
        spots.forEach(([dx, dz]) => {
          const [rx, rz] = rotate(p.rot, dx, dz);
          place(cones, c++, m.makeTranslation(px + rx, 0.04, pz + rz));
        });
      });
      for (const k of meshes) {
        k.instanceMatrix.needsUpdate = true;
      }
    },
    /** Move the machines. `time` is in seconds. */
    update(time: number) {
      let ie = 0, it = 0;
      placed.forEach((p, i) => {
        const ph = p.seed * 40;
        const yaw = p.seed * 6.283;
        // Crane: the jib turns slowly; the load rides out and in on the trolley and bobs on its cable.
        const turn = yaw + Math.sin(time * 0.11 + ph) * 1.6;
        t.makeTranslation(p.cx, MAST_H, p.cz);
        r.makeRotationY(turn);
        base.multiplyMatrices(t, r);
        place(head, i, base);
        const reach = 8 + 5 * Math.sin(time * 0.17 + ph);
        const drop = 5 + 3 * Math.sin(time * 0.21 + ph * 2);
        const lx = p.cx + Math.cos(turn) * reach, lz = p.cz - Math.sin(turn) * reach;
        place(cable, i, m.makeScale(1, drop, 1).setPosition(lx, MAST_H + 0.9, lz));
        place(load, i, r.makeRotationY(turn + Math.sin(time * 0.6 + ph) * 0.1).setPosition(lx, MAST_H + 0.9 - drop - 0.35, lz));

        if (p.hasEx) {
          // Excavator: swing, then dig and lift.
          const swing = p.seed * 6.283 * 0.5 + Math.sin(time * 0.45 + ph) * 0.9;
          const ey = -(p.rot * Math.PI) / 2 + 0.4;
          base.makeRotationY(ey).setPosition(p.ex, 0, p.ez);
          place(exBase, ie, base);
          t.multiplyMatrices(base, r.makeRotationY(swing));
          place(exTurret, ie, t);
          const dig = Math.sin(time * 0.9 + ph);
          // Boom pivots at the front of the turret; stick at the end of the boom; bucket at the end of the stick.
          const boomPitch = -0.55 - 0.25 * dig;
          const stickPitch = 0.9 + 0.5 * Math.sin(time * 0.9 + ph + 1.2);
          const bucketPitch = 0.6 * Math.sin(time * 0.9 + ph + 2.4);
          bp.multiplyMatrices(t, q.makeTranslation(0, 1.0, 0.9).multiply(r.makeRotationX(boomPitch)));
          place(exBoom, ie, bp);
          sp.multiplyMatrices(bp, q.makeTranslation(0, 0, 2.6).multiply(r.makeRotationX(stickPitch)));
          place(exStick, ie, sp);
          bk.multiplyMatrices(sp, q.makeTranslation(0, 0, 1.9).multiply(r.makeRotationX(bucketPitch)));
          place(exBucket, ie, bk);
          ie++;
        }

        if (p.hasTk) {
          // Truck: parked, with the bed tipping now and then.
          const ty = -(p.rot * Math.PI) / 2 + Math.PI / 2;
          base.makeRotationY(ty).setPosition(p.tx, 0, p.tz);
          place(tkBase, it, base);
          place(tkCab, it, base);
          const tip = Math.max(0, Math.sin(time * 0.18 + ph)) ** 2 * 0.75;
          // The bed turns about its rear edge, so the front rises.
          t.multiplyMatrices(base, q.makeTranslation(0, 0.85, -2.4).multiply(r.makeRotationX(-tip)).multiply(m.makeTranslation(0, -0.85, 2.4)));
          place(tkBed, it, t);
          it++;
        }
      });
      for (const k of [head, load, cable, exBase, exTurret, exBoom, exStick, exBucket, tkBase, tkCab, tkBed]) k.instanceMatrix.needsUpdate = true;
    }
  };
}
