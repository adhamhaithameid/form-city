/**
 * The inside of a building: a lobby with the question, then one room for each answer along a hall.
 * Every number on a wall comes from the same place as the detail sheet. Pure plan first, then the meshes.
 */
import { BoxGeometry, Color, Group, HemisphereLight, DirectionalLight, InstancedMesh, Matrix4, MeshLambertMaterial, LinearSRGBColorSpace } from 'three';
import { mulberry32 } from '@form-city/city';
import { makeBatch, type Placed } from '../world/batch';
import { propMaterial } from '../world/material';
import { makePeople, POSE, randomLook } from '../world/people';
import { makeSigns, type Label } from '../world/signs';
import { hexToRgb, makeUniforms, type RGB } from '../world/units';
import type { Solid } from './camera/explore';

export interface Room {
  optionId: string;
  label: string;
  count: number;
  share: number;
  color: string;
  /** Centre of the room, and the side of the hall: -1 left, 1 right. */
  x: number;
  z: number;
  side: -1 | 1;
}
interface Wall { x: number; y: number; z: number; w: number; h: number; d: number; c: RGB }

const HALL = 4.4; // width of the hall
const DEEP = 6; // from the hall to the back wall of a room
const LONG = 6; // along the hall
const H = 3.4;
const T = 0.16;
const LOBBY = 9;

export interface Inside {
  rooms: Room[];
  walls: Wall[];
  solids: Solid[];
  labels: Label[];
  props: Placed[];
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Where you stand when you come in. */
  start: { x: number; z: number; yaw: number };
}

export function planInside(q: { title: string; answered: number; responses: number }, answers: Omit<Room, 'x' | 'z' | 'side'>[]): Inside {
  const walls: Wall[] = [];
  const props: Placed[] = [];
  const labels: Label[] = [];
  const pale: RGB = [0.93, 0.9, 0.85];
  const wall = (x: number, z: number, w: number, d: number, c = pale, y = H / 2, h = H) => walls.push({ x, y, z, w, h, d, c });
  // The lobby is at z from 0 to -LOBBY. The hall runs on along -z, with a room on the left, then one on the right.
  const rows = Math.ceil(answers.length / 2);
  const end = -LOBBY - rows * LONG;
  const wide = HALL / 2 + DEEP;
  const rooms = answers.map((a, i): Room => ({ ...a, side: i % 2 ? 1 : -1, x: (i % 2 ? 1 : -1) * (HALL / 2 + DEEP / 2), z: -LOBBY - (Math.floor(i / 2) + 0.5) * LONG }));

  wall(0, 0, wide * 2, T); // the front, with the door in it
  wall(-wide, -LOBBY / 2, T, LOBBY);
  wall(wide, -LOBBY / 2, T, LOBBY);
  for (const s of [-1, 1]) wall(s * (HALL / 2 + DEEP / 2), -LOBBY, DEEP, T);
  wall(0, end, HALL, T);
  // A window at the end of the hall: a lit panel.
  walls.push({ x: 0, y: 1.8, z: end + 0.1, w: HALL * 0.7, h: 1.7, d: 0.04, c: [0.75, 0.88, 0.95] });

  labels.push({ text: q.title, x: 0, y: 2.72, z: -LOBBY + 0.3, width: 8, lines: 2, ink: '#1c1917', paper: '#fffdf8' });
  labels.push({ text: `${q.answered} of ${q.responses} answered`, x: 0, y: 1.86, z: -LOBBY + 0.3, width: 4.2, ink: '#57534d' });
  props.push(
    { model: 'counter', x: -3.6, z: -3.2, ry: Math.PI / 2, tint: [0.3, 0.42, 0.5] },
    { model: 'sofa', x: 4.2, z: -2.4, ry: -Math.PI / 2, s: 1.2, tint: [0.72, 0.42, 0.32] },
    { model: 'sofa', x: 6.4, z: -5, ry: Math.PI, s: 1.2, tint: [0.72, 0.42, 0.32] },
    { model: 'rug', x: 0, z: -3.6, s: [3.4, 1, 4.6], tint: [0.45, 0.55, 0.6] },
    ...[[-7.4, -0.8], [7.4, -0.8], [-7.4, -8.2], [7.4, -8.2]].map(([x, z]): Placed => ({ model: 'plant.pot', x: x!, z: z!, s: 1.4 })),
    { model: 'rope', x: -1.9, z: -7.4, ry: 0.2 }, { model: 'rope', x: 1.9, z: -7.4, ry: -0.2 },
    { model: 'lamp.ceiling', x: -3.4, y: H - 0.4, z: -4, s: 1.6, tint: [0.3, 0.42, 0.5] }, { model: 'lamp.ceiling', x: 3.4, y: H - 0.4, z: -4, s: 1.6, tint: [0.3, 0.42, 0.5] },
    { model: 'lift', x: 6, z: -LOBBY + 0.2, s: 1.7 }
  );
  // The directory, on the left wall of the lobby: the first answers in order.
  labels.push({ text: 'Answers', x: -wide + 0.12, y: 2.62, z: -6, yaw: Math.PI / 2, width: 4.4, ink: '#57534d' });
  rooms.slice(0, 6).forEach((r, i) => labels.push({ text: `${Math.round(r.share * 100)}%  ${r.label}`, x: -wide + 0.12, y: 2.16 - i * 0.34, z: -6, yaw: Math.PI / 2, width: 4.4, ink: '#1c1917' }));

  const most = Math.max(...rooms.map((r) => r.share), 0.0001);
  for (const r of rooms) {
    const c = hexToRgb(r.color);
    const tint = c.map((v) => 0.55 * v + 0.45) as RGB;
    const back = r.side * (HALL / 2 + DEEP);
    const face = -r.side * (Math.PI / 2); // from the back wall to the hall
    wall(back, r.z, T, LONG, tint);
    wall(r.x, r.z - LONG / 2, DEEP, T);
    // The hall side has a wide opening between two short walls.
    for (const s of [-1, 1]) wall(r.side * (HALL / 2), r.z + s * (LONG / 2 - 0.7), T, 1.4);
    walls.push({ x: r.side * (HALL / 2), y: H - 0.35, z: r.z, w: T, h: 0.7, d: LONG, c: tint });
    labels.push({ text: r.label, x: r.side * (HALL / 2 - 0.1), y: H - 0.35, z: r.z, yaw: face, width: 4.2, lines: 2, ink: '#1c1917' });
    // The big number, the answer, and the exact count.
    labels.push({ text: `${Math.round(r.share * 1000) / 10}%`, x: back - r.side * 0.12, y: 2.25, z: r.z, yaw: face, width: 3.9, ink: '#1c1917', weight: 800 });
    labels.push({ text: `${r.count} ${r.count === 1 ? 'answer' : 'answers'}`, x: back - r.side * 0.12, y: 1.42, z: r.z, yaw: face, width: 2.9, ink: '#3f3a36' });
    // A small chart: this answer beside all the others, each on its own pedestal, on one scale.
    rooms.slice(0, 9).forEach((o, k) => {
      const z = r.z + (k - (Math.min(9, rooms.length) - 1) / 2) * 0.46;
      const h = Math.max(0.03, (o.share / most) * 0.95);
      walls.push({ x: back - r.side * 0.55, y: 0.22 + h / 2, z, w: 0.3, h, d: 0.3, c: o === r ? c : [0.78, 0.76, 0.72] });
    });
    walls.push({ x: back - r.side * 0.55, y: 0.11, z: r.z, w: 0.5, h: 0.22, d: Math.min(9, rooms.length) * 0.46 + 0.2, c: [0.98, 0.97, 0.94] });
    props.push({ model: 'rug', x: r.x, z: r.z, s: [3.6, 1, 3.4], tint: c }, { model: 'lamp.ceiling', x: r.x, y: H - 0.4, z: r.z, s: 1.4, tint: c }, { model: 'plant.pot', x: r.x - r.side * 2.2, z: r.z - 2.4 });
  }
  if (rooms.length % 2) wall(HALL / 2, end + LONG / 2, T, LONG); // no room on the right in the last row

  const solids: Solid[] = walls.filter((w) => w.y - w.h / 2 < 0.8 && w.h > 0.2).map((w) => ({ x0: w.x - w.w / 2, x1: w.x + w.w / 2, z0: w.z - w.d / 2, z1: w.z + w.d / 2, h: 10 }));
  solids.push({ x0: -4, x1: -3.2, z0: -4.4, z1: -2, h: 1 });
  return { rooms, walls, solids, labels, props, bounds: { x0: -wide, x1: wide, z0: end, z1: 0 }, start: { x: 0, z: -1, yaw: 0 } };
}

const CROWD = 14;

/** The meshes of a plan. People inside a room stand for its share: up to 14 for the top answer. */
export function buildInside(plan: Inside, seed: number) {
  const root = new Group();
  const u = makeUniforms(0);
  u.uDay.value = 0.72; // lamps glow a little, and the walls are bright
  u.uFogNear.value = 400;
  u.uFogFar.value = 900;
  const { x0, x1, z0, z1 } = plan.bounds;
  const walls = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), plan.walls.length + 2);
  const m = new Matrix4();
  const c = new Color();
  const put = (i: number, w: Wall) => {
    walls.setMatrixAt(i, m.makeScale(w.w, w.h, w.d).setPosition(w.x, w.y, w.z));
    walls.setColorAt(i, c.setRGB(...w.c, LinearSRGBColorSpace));
  };
  plan.walls.forEach((w, i) => put(i, w));
  put(plan.walls.length, { x: 0, y: -0.1, z: (z0 + z1) / 2, w: x1 - x0 + 1, h: 0.2, d: z1 - z0 + 1, c: [0.74, 0.62, 0.48] });
  put(plan.walls.length + 1, { x: 0, y: H + 0.05, z: (z0 + z1) / 2, w: x1 - x0 + 1, h: 0.1, d: z1 - z0 + 1, c: [0.97, 0.96, 0.93] });
  walls.receiveShadow = true;
  walls.frustumCulled = false;
  const material = propMaterial(u);
  const props = makeBatch(material);
  props.fill(plan.props);
  const signs = makeSigns(plan.labels, u);

  const rand = mulberry32(seed);
  const most = Math.max(...plan.rooms.map((r) => r.share), 0.0001);
  const crowd = plan.rooms.flatMap((r) =>
    Array.from({ length: Math.round((r.share / most) * CROWD) }, () => ({ x: r.x + (rand() - 0.62 * 0.5) * -r.side * 3.4, z: r.z + (rand() - 0.5) * 4, yaw: rand() * 6.3, look: randomLook(rand), pose: rand() < 0.5 ? POSE.talk : POSE.stand, phase: rand() * 6 }))
  );
  const people = makePeople(u, Math.max(1, crowd.length));
  crowd.forEach((p, i) => people.dress(i, p.look));
  const live = (t: number) => {
    crowd.forEach((p, i) => people.pose(i, p.x, 0, p.z, p.yaw + Math.sin(t * 0.3 + p.phase) * 0.25, p.look.size * 1.12, p.pose, p.phase + t * 2.2));
    people.commit(crowd.length);
  };
  live(0);
  const hemi = new HemisphereLight(new Color(1, 0.98, 0.94), new Color(0.78, 0.7, 0.62), 2.1);
  const key = new DirectionalLight(new Color(1, 0.96, 0.88), 0.9);
  key.position.set(2, 6, 3);
  root.add(walls, props.mesh, people.mesh, hemi, key, ...signs.meshes);
  return {
    root,
    live,
    dispose() {
      signs.dispose();
      props.dispose();
      material.dispose();
      for (const x of [walls, people.mesh]) {
        x.geometry.dispose();
        (x.material as MeshLambertMaterial).dispose();
        x.dispose();
      }
    }
  };
}
