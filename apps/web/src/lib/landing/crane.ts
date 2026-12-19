/**
 * The construction site: a tower crane that lifts glass panels from a stack and sets them on the
 * tower beside it, four panels to a floor. When a floor is closed, the tower grows by one floor and
 * the open frame moves up. After eight floors the site starts again.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3
} from 'three';
import { FLOOR, rgb } from './common';
import type { Site } from './city';

const lines = (segs: number[][]) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(segs.flat()), 3));
  return g;
};

const MAX_FLOORS = 8;
// Phase lengths in seconds: slew to the stack, lower, hook on, lift, slew to the tower, lower, let go, lift.
const PHASES = [3.4, 2.4, 0.9, 2.4, 4.6, 2.8, 1.0, 2.0];
const CYCLE = PHASES.reduce((a, b) => a + b, 0);
const ease = (t: number) => t * t * (3 - 2 * t);

export function makeCrane(site: Site, buildings: InstancedMesh) {
  const group = new Group();
  const paint = new MeshLambertMaterial({ color: rgb(0.86, 0.62, 0.12) });
  const concrete = new MeshLambertMaterial({ color: rgb(0.48, 0.48, 0.46) });
  const steel = new LineBasicMaterial({ color: rgb(0.8, 0.6, 0.18) });
  const cable = new LineBasicMaterial({ color: rgb(0.2, 0.2, 0.22) });
  const glass = new MeshLambertMaterial({ color: rgb(0.32, 0.42, 0.52), emissive: rgb(0.05, 0.08, 0.12) });

  const half = site.w / 2;
  const mast = new Vector3(site.block.x + 7.5, 0, site.block.z - 8);
  const stack = new Vector3(site.block.x + 8.5, 0, site.z + 0.5);
  const H = 33;
  const JIB = 22;
  const start = site.h;

  // Mast: concrete pad, four chords, lattice on every face.
  const pad = new Mesh(new BoxGeometry(4.5, 0.5, 4.5).translate(0, 0.25, 0), concrete);
  pad.position.copy(mast);
  group.add(pad);
  const s = 0.7;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const chord = new Mesh(new BoxGeometry(0.16, H, 0.16).translate(0, H / 2, 0), paint);
    chord.position.set(mast.x + sx * s, 0, mast.z + sz * s);
    group.add(chord);
  }
  const lat: number[][] = [];
  for (let y = 0.5, k = 0; y < H - 1.4; y += 1.4, k++) {
    const a = k % 2 ? 1 : -1;
    lat.push([-s, y, s, s, y, s], [s, y, s, s, y, -s], [s, y, -s, -s, y, -s], [-s, y, -s, -s, y, s]);
    lat.push([-s * a, y, s, s * a, y + 1.4, s], [s, y, s * a, s, y + 1.4, -s * a], [s * a, y, -s, -s * a, y + 1.4, -s], [-s, y, -s * a, -s, y + 1.4, s * a]);
  }
  const mastLat = new LineSegments(lines(lat), steel);
  mastLat.position.copy(mast);
  group.add(mastLat);

  // The slewing part: turntable, cab, apex, jib, counter-jib with weights, trolley.
  const head = new Group();
  head.position.set(mast.x, H, mast.z);
  group.add(head);
  head.add(new Mesh(new BoxGeometry(1.8, 0.8, 1.8).translate(0, 0.4, 0), paint));
  const cab = new Mesh(new BoxGeometry(1.2, 1.1, 1.2), new MeshLambertMaterial({ color: rgb(0.8, 0.8, 0.78), emissive: rgb(0.35, 0.28, 0.16) }));
  cab.position.set(0.9, 0.2, 1.25);
  head.add(cab);
  const jibBottom = new BoxGeometry(JIB, 0.12, 0.12).translate(JIB / 2 + 0.9, 0, 0);
  for (const z of [-0.55, 0.55]) {
    const c = new Mesh(jibBottom, paint);
    c.position.set(0, 0.9, z);
    head.add(c);
  }
  const top = new Mesh(new BoxGeometry(JIB, 0.12, 0.12).translate(JIB / 2 + 0.9, 0, 0), paint);
  top.position.set(0, 2.0, 0);
  head.add(top);
  const truss: number[][] = [];
  for (let x = 0.9; x < JIB; x += 1.2) for (const z of [-0.55, 0.55]) truss.push([x, 0.9, z, x + 0.6, 2.0, 0], [x + 0.6, 2.0, 0, x + 1.2, 0.9, z]);
  for (let x = 0.9; x < JIB; x += 1.2) truss.push([x, 0.9, -0.55, x, 0.9, 0.55]);
  // Apex and pendant ties.
  truss.push([0.7, 0.8, 0.7, 0, 6.5, 0], [-0.7, 0.8, 0.7, 0, 6.5, 0], [0.7, 0.8, -0.7, 0, 6.5, 0], [-0.7, 0.8, -0.7, 0, 6.5, 0]);
  truss.push([0, 6.5, 0, 15, 2.0, 0], [0, 6.5, 0, -7.6, 1.0, 0]);
  head.add(new LineSegments(lines(truss), steel));
  for (const z of [-0.55, 0.55]) {
    const c = new Mesh(new BoxGeometry(8, 0.12, 0.12).translate(-4.4, 0, 0), paint);
    c.position.set(0, 0.9, z);
    head.add(c);
  }
  const deck = new Mesh(new BoxGeometry(7.2, 0.1, 1.2).translate(-4.6, 0.85, 0), paint);
  head.add(deck);
  for (let k = 0; k < 3; k++) {
    const w = new Mesh(new BoxGeometry(0.7, 1.7, 1.4), concrete);
    w.position.set(-7.6 + k * 0.75, 0.05, 0);
    head.add(w);
  }
  const trolley = new Mesh(new BoxGeometry(0.9, 0.3, 1.2), paint);
  trolley.position.set(10, 0.72, 0);
  head.add(trolley);

  // Hook block, cables, slings, and the panel on the hook. These hang in the world, not on the jib.
  const hook = new Mesh(new BoxGeometry(0.45, 0.55, 0.34), paint);
  group.add(hook);
  const cablePos = new BufferAttribute(new Float32Array(4 * 3 * 2), 3);
  const cableGeo = new BufferGeometry();
  cableGeo.setAttribute('position', cablePos);
  const cables = new LineSegments(cableGeo, cable);
  cables.frustumCulled = false;
  group.add(cables);
  const panelGeo = new BoxGeometry(site.w, FLOOR, 0.18);
  const load = new Mesh(panelGeo, glass);
  group.add(load);

  // The stack of panels waiting on the ground.
  const flat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));
  for (let k = 0; k < 4; k++) {
    const p = new Mesh(panelGeo, glass);
    p.quaternion.copy(flat);
    p.position.set(stack.x, 0.35 + k * 0.2, stack.z);
    group.add(p);
  }
  const timber = new Mesh(new BoxGeometry(1.4, 0.25, site.w + 0.6).translate(0, 0.125, 0), concrete);
  timber.position.set(stack.x, 0, stack.z);
  group.add(timber);

  // The four sides of the open floor, in the order the crane closes them.
  const up = new Vector3(0, 1, 0);
  const slots = [
    { x: site.x + half + 0.1, z: site.z, q: new Quaternion().setFromAxisAngle(up, Math.PI / 2) },
    { x: site.x, z: site.z - half - 0.1, q: new Quaternion() },
    { x: site.x - half - 0.1, z: site.z, q: new Quaternion().setFromAxisAngle(up, Math.PI / 2) },
    { x: site.x, z: site.z + half + 0.1, q: new Quaternion() }
  ];
  const placed = slots.map((sl) => {
    const m = new Mesh(panelGeo, glass);
    m.quaternion.copy(sl.q);
    m.visible = false;
    group.add(m);
    return m;
  });

  // The open frame above the finished floors: columns and two slabs.
  const frame = new Group();
  group.add(frame);
  for (const fx of [-1, 0, 1]) for (const fz of [-1, 0, 1]) {
    if (!fx && !fz) continue;
    const c = new Mesh(new BoxGeometry(0.32, FLOOR * 2, 0.32).translate(0, FLOOR, 0), concrete);
    c.position.set(site.x + fx * (half - 0.16), 0, site.z + fz * (half - 0.16));
    frame.add(c);
  }
  for (const k of [1, 2]) {
    const slab = new Mesh(new BoxGeometry(site.w + 0.3, 0.22, site.d + 0.3), concrete);
    slab.position.set(site.x, FLOOR * k, site.z);
    frame.add(slab);
  }

  let floors = 0;
  let height = start;
  let clock = 0;
  let cycle = -1;
  const m = new Matrix4();
  const pos = new Vector3();
  const q = new Quaternion();
  const polar = (x: number, z: number) => ({ a: Math.atan2(-(z - mast.z), x - mast.x), r: Math.max(4, Math.hypot(x - mast.x, z - mast.z)) });
  const pick = polar(stack.x, stack.z);
  const clearY = H - 3;

  const setHeight = (h: number) => {
    height = h;
    buildings.setMatrixAt(site.index, m.makeScale(site.w, h, site.d).setPosition(site.x, 0, site.z));
    buildings.instanceMatrix.needsUpdate = true;
    frame.position.y = h;
  };
  setHeight(start);

  const lerpAngle = (a: number, b: number, t: number) => {
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return a + d * t;
  };

  return {
    group,
    /** Beacon positions: the apex and the jib tip. */
    beacons: [new Vector3(), new Vector3()],
    /** Work lights on the open frame. */
    workLights: () => [
      new Vector3(site.x - half + 0.4, height + FLOOR * 2 + 0.4, site.z - half + 0.4),
      new Vector3(site.x + half - 0.4, height + FLOOR * 2 + 0.4, site.z + half - 0.4)
    ],
    update(dt: number) {
      clock += dt;
      const n = Math.floor(clock / CYCLE);
      if (n !== cycle) {
        // A new lift starts. If the last one closed the fourth side, the floor is done.
        if (cycle >= 0 && cycle % 4 === 3) {
          placed.forEach((p) => (p.visible = false));
          floors++;
          if (floors >= MAX_FLOORS) floors = 0;
          setHeight(start + floors * FLOOR);
        }
        cycle = n;
      }
      const k = cycle % 4;
      const slot = slots[k];
      const prev = slots[(k + 3) % 4];
      const drop = polar(slot.x, slot.z);
      const from = polar(prev.x, prev.z);
      const panelY = height + FLOOR / 2;
      const dropHook = panelY + FLOOR / 2 + 1.0;
      const pickHook = 0.35 + 4 * 0.2 + 1.0;

      let t = clock - cycle * CYCLE;
      let phase = 0;
      while (phase < PHASES.length - 1 && t > PHASES[phase]) t -= PHASES[phase++];
      const e = ease(Math.min(1, t / PHASES[phase]));
      let a = pick.a, r = pick.r, y = clearY, carry = false, tilt = 0, sway = 0;
      switch (phase) {
        case 0: a = lerpAngle(from.a, pick.a, e); r = from.r + (pick.r - from.r) * e; sway = Math.sin(e * Math.PI); break;
        case 1: y = clearY + (pickHook - clearY) * e; break;
        case 2: y = pickHook; break;
        case 3: y = pickHook + (clearY - pickHook) * e; carry = true; break;
        case 4: a = lerpAngle(pick.a, drop.a, e); r = pick.r + (drop.r - pick.r) * e; carry = true; tilt = e; sway = -Math.sin(e * Math.PI); break;
        case 5: a = drop.a; r = drop.r; y = clearY + (dropHook - clearY) * e; carry = true; tilt = 1; break;
        case 6: a = drop.a; r = drop.r; y = dropHook; carry = e < 0.5; tilt = 1; if (e >= 0.5) placed[k].visible = true; break;
        case 7: a = drop.a; r = drop.r; y = dropHook + (clearY - dropHook) * e; break;
      }
      head.rotation.y = a;
      trolley.position.x = r;
      const dir = new Vector3(Math.cos(a), 0, -Math.sin(a));
      const side = new Vector3(Math.sin(a), 0, Math.cos(a));
      const tx = mast.x + dir.x * r;
      const tz = mast.z + dir.z * r;
      // The load lags behind a turn a little, like a pendulum.
      const hx = tx + side.x * sway * 0.35;
      const hz = tz + side.z * sway * 0.35;
      hook.position.set(hx, y, hz);
      const trolleyY = H + 0.6;
      const c = cablePos.array as Float32Array;
      c.set([tx - 0.15, trolleyY, tz, hx - 0.1, y + 0.27, hz, tx + 0.15, trolleyY, tz, hx + 0.1, y + 0.27, hz]);
      load.visible = carry;
      if (carry) {
        q.copy(flat).slerp(slot.q, tilt);
        load.quaternion.copy(q);
        const ly = y - 1.0 - (tilt > 0.5 ? FLOOR / 2 : 0.1);
        load.position.set(hx, ly, hz);
        c.set([hx, y - 0.27, hz, hx - 0.4, ly + 0.2, hz, hx, y - 0.27, hz, hx + 0.4, ly + 0.2, hz], 12);
      } else c.fill(0, 12);
      cablePos.needsUpdate = true;
      for (let p = 0; p < 4; p++) placed[p].position.set(slots[p].x, panelY, slots[p].z);
      pos.set(mast.x, H + 6.7, mast.z);
      this.beacons[0].copy(pos);
      this.beacons[1].set(mast.x + dir.x * (JIB + 0.9), H + 2.2, mast.z + dir.z * (JIB + 0.9));
    }
  };
}
