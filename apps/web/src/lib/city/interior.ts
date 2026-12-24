import { t, tn } from '../i18n/i18n.svelte';
/**
 * The inside of a building: a lobby with the question, then one room for each answer along a hall.
 * Every number on a wall comes from the same place as the detail sheet. Pure plan first, then the meshes.
 */
import { Color, DirectionalLight, Group, HemisphereLight } from 'three';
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
interface Wall { x: number; y: number; z: number; w: number; h: number; d: number; c: RGB; of?: 'plaster' | 'wood' | 'smooth' | 'light' }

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
  const pale: RGB = [0.86, 0.83, 0.77];
  const trim: RGB = [0.42, 0.3, 0.2];
  const lintel = 0.78;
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
  walls.push({ x: 0, y: 1.8, z: end + 0.1, w: HALL * 0.7, h: 1.7, d: 0.04, c: [0.8, 0.9, 1], of: 'light' });
  for (const s of [-1, 1]) walls.push({ x: s * HALL * 0.36, y: 1.8, z: end + 0.13, w: 0.07, h: 1.86, d: 0.08, c: trim, of: 'wood' });
  walls.push({ x: 0, y: 1.8, z: end + 0.13, w: 0.04, h: 1.7, d: 0.06, c: trim, of: 'wood' });
  // Over the way into the hall: a panel with the question.
  walls.push({ x: 0, y: H - 0.72, z: -LOBBY, w: HALL, h: 1.44, d: T, c: pale });
  walls.push({ x: 0, y: 2.68, z: -LOBBY + 0.13, w: 8.3, h: 1.42, d: 0.06, c: trim, of: 'wood' });

  labels.push({ text: q.title, x: 0, y: 2.68, z: -LOBBY + 0.18, width: 7.8, lines: 2, ink: '#fffaf0' });
  props.push(
    { model: 'counter', x: -3.6, z: -3.2, ry: Math.PI / 2, tint: [0.3, 0.42, 0.5] },
    { model: 'sofa', x: 4.2, z: -2.4, ry: -Math.PI / 2, s: 1.2, tint: [0.72, 0.42, 0.32] },
    { model: 'sofa', x: 6.4, z: -5, ry: Math.PI, s: 1.2, tint: [0.72, 0.42, 0.32] },
    { model: 'rug', x: 0, z: -3.6, s: [3.4, 1, 4.6], tint: [0.45, 0.55, 0.6] },
    ...[[-7.4, -0.8], [7.4, -0.8], [-7.4, -8.2], [7.4, -8.2]].map(([x, z]): Placed => ({ model: 'plant.pot', x: x, z: z, s: 1.4 })),
    { model: 'rope', x: -1.9, z: -7.4, ry: 0.2 }, { model: 'rope', x: 1.9, z: -7.4, ry: -0.2 },
    { model: 'lamp.ceiling', x: -3.4, y: H - 0.4, z: -4, s: 1.6, tint: [0.3, 0.42, 0.5] }, { model: 'lamp.ceiling', x: 3.4, y: H - 0.4, z: -4, s: 1.6, tint: [0.3, 0.42, 0.5] },
    { model: 'door', x: 0, z: -T / 2 - 0.02, ry: Math.PI, s: 1.3 },
    { model: 'lift', x: 6, z: -LOBBY + 0.2, s: 1.7 }
  );
  // The directory, on the left wall of the lobby: the first answers in order.
  labels.push({ text: t('{n} of {all} answered.', { n: q.answered, all: q.responses }), x: -wide + 0.12, y: 2.66, z: -6, yaw: Math.PI / 2, width: 4.4, ink: '#57534d' });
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
    for (const s of [-1, 1]) wall(r.side * (HALL / 2), r.z + s * (LONG / 2 - 0.7), T, 1.4, pale, (H - lintel) / 2, H - lintel);
    walls.push({ x: r.side * (HALL / 2), y: H - lintel / 2, z: r.z, w: T + 0.04, h: lintel, d: LONG, c: tint });
    // A frame round the opening, and a skirting board on the back wall.
    for (const s of [-1, 1]) walls.push({ x: r.side * (HALL / 2), y: (H - lintel) / 2, z: r.z + s * (LONG / 2 - 1.43), w: T + 0.1, h: H - lintel, d: 0.07, c: trim, of: 'smooth' });
    walls.push({ x: back - r.side * 0.11, y: 0.09, z: r.z, w: 0.05, h: 0.18, d: LONG - T, c: trim, of: 'wood' });
    labels.push({ text: r.label, x: r.side * (HALL / 2 - 0.13), y: H - 0.35, z: r.z, yaw: face, width: 4.2, lines: 2, ink: '#1c1917' });
    // The big number, the answer, and the exact count.
    labels.push({ text: `${Math.round(r.share * 1000) / 10}%`, x: back - r.side * 0.12, y: 2.25, z: r.z, yaw: face, width: 3.9, ink: '#1c1917', weight: 800 });
    labels.push({ text: tn('{n} answer', '{n} answers', r.count), x: back - r.side * 0.12, y: 1.42, z: r.z, yaw: face, width: 2.9, ink: '#3f3a36' });
    // A small chart: this answer beside all the others, each on its own pedestal, on one scale.
    rooms.slice(0, 9).forEach((o, k) => {
      const z = r.z + (k - (Math.min(9, rooms.length) - 1) / 2) * 0.46;
      const h = Math.max(0.03, (o.share / most) * 0.95);
      walls.push({ x: back - r.side * 0.55, y: 0.22 + h / 2, z, w: 0.3, h, d: 0.3, c: o === r ? c : [0.7, 0.68, 0.64], of: 'smooth' });
    });
    walls.push({ x: back - r.side * 0.55, y: 0.11, z: r.z, w: 0.5, h: 0.22, d: Math.min(9, rooms.length) * 0.46 + 0.2, c: trim, of: 'wood' });
    props.push({ model: 'rug', x: r.x, z: r.z, s: [3.6, 1, 3.4], tint: c }, { model: 'lamp.ceiling', x: r.x, y: H - 0.4, z: r.z, s: 1.4, tint: c }, { model: 'plant.pot', x: r.x - r.side * 2.2, z: r.z - 2.4 }, { model: 'desk', x: r.x - r.side * 0.4, z: r.z + 2.35, ry: Math.PI, s: 1.15 });
  }
  if (rooms.length % 2) wall(HALL / 2, end + LONG / 2, T, LONG); // no room on the right in the last row

  const solids: Solid[] = walls.filter((w) => w.y - w.h / 2 < 0.8 && w.h > 0.2 && w.d + w.w > 0.4).map((w) => ({ x0: w.x - w.w / 2, x1: w.x + w.w / 2, z0: w.z - w.d / 2, z1: w.z + w.d / 2, h: 10 }));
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
  const material = propMaterial(u);
  const [cx, cz, wide, long] = [0, (z0 + z1) / 2, x1 - x0 + 1, z1 - z0 + 1];
  const shell = makeBatch(material, true);
  const solid = (w: Wall): Placed => ({ model: `cube.${w.of ?? 'plaster'}`, x: w.x, y: w.y, z: w.z, s: [w.w, w.h, w.d], tint: w.c });
  shell.fill([...plan.walls.map(solid), solid({ x: cx, y: -0.1, z: cz, w: wide, h: 0.2, d: long, c: [0.55, 0.38, 0.24], of: 'wood' }), solid({ x: cx, y: H + 0.05, z: cz, w: wide, h: 0.1, d: long, c: [0.93, 0.92, 0.9], of: 'smooth' })]);
  shell.mesh.castShadow = false; // the light comes from above, through the ceiling
  const props = makeBatch(material, true);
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
  const hemi = new HemisphereLight(new Color(1, 0.95, 0.87), new Color(0.86, 0.78, 0.68), 1.15);
  const key = new DirectionalLight(new Color(1, 0.93, 0.8), 1.9);
  key.position.set(cx + 3, 14, cz + 5);
  key.target.position.set(cx, 0, cz);
  key.castShadow = true;
  const half = Math.max(wide, long) / 2 + 2;
  Object.assign(key.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 40 + half });
  key.shadow.mapSize.setScalar(2048);
  key.shadow.normalBias = 0.03;
  root.add(shell.mesh, props.mesh, people.mesh, hemi, key, key.target, ...signs.meshes);
  return {
    root,
    uniforms: u,
    live,
    dispose() {
      signs.dispose();
      props.dispose();
      material.dispose();
      shell.dispose();
      people.mesh.geometry.dispose();
      (people.mesh.material).dispose();
      people.mesh.dispose();
    }
  };
}
