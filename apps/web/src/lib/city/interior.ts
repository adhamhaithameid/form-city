import { t, tn } from '../i18n/i18n.svelte';
/**
 * The inside of a building. The lobby has the question and all its answers. Over it, each answer has a floor of its own, and
 * the lift goes to any of them. Every number on a wall comes from the same place as the detail sheet, and every bar has one
 * scale: the whole track is 100%. Pure plan first, then the meshes.
 */
import { Color, DirectionalLight, Group, HemisphereLight } from 'three';
import { mulberry32 } from '@form-city/city';
import { makeBatch, type Placed } from '../world/batch';
import { propMaterial } from '../world/material';
import { makePeople, POSE, randomLook } from '../world/people';
import { makeSigns, type Label } from '../world/signs';
import { makeHills, makeSkyDome } from '../world/sky';
import { hexToRgb, makeUniforms, type RGB } from '../world/units';
import type { Solid } from './camera/explore';
import { solidsOf } from './solids';

export interface Answer {
  optionId: string;
  label: string;
  count: number;
  share: number;
  color: string;
}
interface Wall { x: number; y: number; z: number; w: number; h: number; d: number; c: RGB; of?: 'plaster' | 'wood' | 'smooth' | 'light' }

// A person is 0.75 units tall. The rooms have the size of real ones: a ceiling at 5 m, and 28 by 20 m of floor.
const WIDE = 11;
const DEEP = 8;
const H = 2.05;
const T = 0.16;
const SILL = 0.34;
const LIST = 6; // answers on the wall of the lobby

export interface Inside {
  walls: Wall[];
  solids: Solid[];
  labels: Label[];
  props: Placed[];
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Where you stand when the lift opens. */
  start: { x: number; z: number; yaw: number };
  /** The share of the answers here, for the people in the room: 1 in the lobby. */
  share: number;
  color: RGB;
}

const INK = '#1c1917';
const SOFT = '#4b4641';
const PALE: RGB = [0.9, 0.88, 0.83];
const DARK: RGB = [0.16, 0.17, 0.19];
const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;
const lighter = (c: RGB, k: number) => c.map((v) => v * (1 - k) + k) as RGB;

/** `level` 0 is the lobby. Level 1 is the first answer, as in the sheet. */
export function planInside(q: { title: string; answered: number; responses: number }, answers: Answer[], level: number): Inside {
  const walls: Wall[] = [];
  const props: Placed[] = [];
  const labels: Label[] = [];
  const answer = answers[level - 1];
  const color = answer ? hexToRgb(answer.color) : ([0.3, 0.42, 0.5] as RGB);
  const add = (x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, of?: Wall['of']) => walls.push({ x, y, z, w, h, d, c, of });
  const [half, back] = [WIDE / 2, -DEEP];

  add(0, H / 2, 0, WIDE, H, T, PALE);
  add(0, H / 2, back, WIDE, H, T, answer ? lighter(color, 0.62) : PALE);
  for (const y of [0.06, H - 0.03]) for (const z of [-T / 2 - 0.02, back + T / 2 + 0.02]) add(0, y, z, WIDE - 0.3, y < 1 ? 0.12 : 0.06, 0.04, DARK, 'smooth');
  // Two long sides of glass: a low wall, a beam over it, and thin steel between the panes.
  for (const s of [-1, 1]) {
    add(s * half, SILL / 2, back / 2, T, SILL, DEEP, PALE);
    add(s * half, SILL + 0.02, back / 2, T + 0.12, 0.04, DEEP - T, [0.42, 0.3, 0.2], 'wood');
    add(s * half, H - 0.1, back / 2, T, 0.2, DEEP, PALE);
    for (let i = 0; i <= 5; i++) add(s * half, H / 2, (i / 5) * (back + T) - T / 2, i % 5 ? 0.05 : T, H, i % 5 ? 0.05 : T, i % 5 ? DARK : PALE, i % 5 ? 'smooth' : 'plaster');
  }
  // Lamps in the ceiling, in rows from the lift to the wall.
  for (const x of [-3.3, 0, 3.3]) for (const z of [-2, -4.1, -6.2]) add(x, H - 0.015, z, 1.7, 0.03, 0.14, [1, 0.97, 0.9], 'light');

  props.push({ model: 'lift', x: 0, z: -T / 2 - 0.03, ry: Math.PI, s: 1.15 }, ...[-1, 1].map((s): Placed => ({ model: 'plant.pot', x: s * 1.45, z: -0.55, s: 1.05 })));
  const wall = back + T / 2 + 0.03;
  /** A bar for a share of all: the whole track is 100%. */
  const bar = (x0: number, x1: number, y: number, h: number, share: number, c: RGB) => {
    add((x0 + x1) / 2, y, wall, x1 - x0, h, 0.03, [0.8, 0.78, 0.74], 'smooth');
    const w = Math.max(0.02, (x1 - x0) * Math.min(1, share));
    add(x0 + w / 2, y, wall + 0.02, w, h, 0.05, c, 'smooth');
  };
  const say = (text: string, x: number, y: number, width: number, more: Partial<Label> = {}) => labels.push({ text, x, y, z: wall + 0.03, width, ink: INK, ...more });

  if (answer) {
    say(answer.label, 0, 1.66, 6.4, { lines: 2, size: 0.62 });
    say(percent(answer.share), 0, 1.08, 9.4, { weight: 800, size: 1.05 });
    bar(-3.4, 3.4, 0.62, 0.15, answer.share, color);
    say(tn('{n} answer', '{n} answers', answer.count), 0, 0.36, 5, { ink: SOFT, size: 0.62 });
    const cloth = lighter(color, 0.12);
    props.push(
      { model: 'rug', x: 0, z: -4.2, s: [5.6, 1, 3.6], tint: lighter(color, 0.3) },
      { model: 'sofa', x: -4.5, z: -2.6, ry: Math.PI / 2, tint: cloth }, { model: 'sofa', x: 4.5, z: -2.6, ry: -Math.PI / 2, tint: cloth },
      { model: 'desk', x: -4.75, z: -5.2, ry: Math.PI / 2 }, { model: 'desk', x: 4.75, z: -5.2, ry: -Math.PI / 2 },
      ...[-1, 1].map((s): Placed => ({ model: 'plant.pot', x: s * 4.9, z: back + 0.6, s: 1.2 }))
    );
  } else {
    say(q.title, 0, 1.62, 8.4, { lines: 2, size: 0.62 });
    const list = answers.slice(0, LIST);
    const step = 0.185;
    list.forEach((a, i) => {
      const y = 1.17 - i * step;
      say(a.label, -2.62, y, 4.6, { side: 'right', size: 0.42 });
      bar(-0.2, 3.3, y, 0.1, a.share, hexToRgb(a.color));
      say(percent(a.share), 5.7, y, 4.6, { side: 'left', size: 0.42 });
    });
    say(t('{n} of {all} answered.', { n: q.answered, all: q.responses }), 0, 1.17 - list.length * step - 0.03, 5, { ink: SOFT, size: 0.4 });
    props.push(
      { model: 'door', x: 3.4, z: -T / 2 - 0.02, ry: Math.PI },
      { model: 'rug', x: 0, z: -3.6, s: [2.6, 1, 4], tint: [0.45, 0.55, 0.6] },
      { model: 'counter', x: -4.1, z: -3.6, ry: Math.PI / 2, tint: color },
      { model: 'sofa', x: 4.4, z: -3, ry: -Math.PI / 2, tint: [0.72, 0.42, 0.32] }, { model: 'sofa', x: 4.4, z: -5, ry: -Math.PI / 2, tint: [0.72, 0.42, 0.32] },
      { model: 'rope', x: -1.6, z: -6.6 }, { model: 'rope', x: 1.6, z: -6.6 },
      ...[-1, 1].map((s): Placed => ({ model: 'plant.pot', x: s * 4.9, z: back + 0.6, s: 1.3 }))
    );
  }
  const solids: Solid[] = [
    ...[-1, 1].map((s) => ({ x0: s * half - 0.2, x1: s * half + 0.2, z0: back, z1: 0, h: 10 })),
    { x0: -half, x1: half, z0: -0.2, z1: 0.2, h: 10 }, { x0: -half, x1: half, z0: back - 0.2, z1: back + 0.2, h: 10 },
    ...props.flatMap(solidsOf)
  ];
  return { walls, solids, labels, props, bounds: { x0: -half, x1: half, z0: back, z1: 0 }, start: { x: 0, z: -1.15, yaw: 0 }, share: answer ? answer.share : 0.6, color };
}

const CROWD = 22;
const STOREY = 2.4; // how much higher you look out on each floor

/**
 * The meshes of a plan. The people in a room stand for its share. Outside the windows there are trees and houses and never
 * towers: a tower would look like an answer.
 */
export function buildInside(plan: Inside, seed: number, level: number, night: boolean) {
  const root = new Group();
  const u = makeUniforms(0);
  u.uDay.value = night ? 0.16 : 0.9;
  if (night) { u.uFogColor.value.set(0.15, 0.2, 0.31); u.uSkyTop.value.set(0.025, 0.04, 0.095); }
  else { u.uFogColor.value.set(0.78, 0.85, 0.91); u.uSkyTop.value.set(0.2, 0.42, 0.74); }
  u.uLightDir.value.set(0.7, 0.55, 0.35).normalize();
  u.uFogNear.value = 60;
  u.uFogFar.value = 260;
  const { x0, x1, z0, z1 } = plan.bounds;
  const material = propMaterial(u);
  const [cz, wide, long] = [(z0 + z1) / 2, x1 - x0, z1 - z0];
  const solid = (w: Wall): Placed => ({ model: `cube.${w.of ?? 'plaster'}`, x: w.x, y: w.y, z: w.z, s: [w.w, w.h, w.d], tint: w.c });
  const shell = makeBatch(material, true, false); // the light comes from above, through the ceiling
  shell.fill([...plan.walls, { x: 0, y: -0.1, z: cz, w: wide, h: 0.2, d: long, c: [0.62, 0.47, 0.33], of: 'wood' }, { x: 0, y: H + 0.05, z: cz, w: wide, h: 0.1, d: long, c: [0.95, 0.94, 0.92], of: 'smooth' }].map((w) => solid(w as Wall)));
  const props = makeBatch(material, true);
  props.fill(plan.props);
  const signs = makeSigns(plan.labels, u);

  // The view: a lawn, a street, houses, and trees.
  const rand = mulberry32(seed);
  const ground = -0.35 - level * STOREY;
  const far = (from: number, to: number) => { const a = rand() * Math.PI * 2; const r = from + rand() * (to - from); return { x: Math.cos(a) * r, z: cz + Math.sin(a) * r, y: ground, ry: rand() * 6.3 }; };
  const view = makeBatch(material, true, false);
  const LEAF: RGB = night ? [0.1, 0.14, 0.09] : [0.31, 0.43, 0.15];
  view.fill([
    { model: 'cube.plaster', x: 0, y: ground - 0.05, z: cz, s: [520, 0.1, 520], tint: night ? [0.06, 0.08, 0.07] : [0.36, 0.45, 0.22] },
    ...[-1, 1].map((s): Placed => ({ model: 'cube.plaster', x: s * 17, y: ground + 0.02, z: cz, s: [6.4, 0.05, 520], tint: night ? [0.07, 0.075, 0.09] : [0.36, 0.36, 0.37] })),
    ...Array.from({ length: 70 }, (): Placed => ({ model: rand() < 0.5 ? 'tree.oak.far' : 'tree.round.far', ...far(24, 110), s: 1.2 + rand() * 0.8, tint: LEAF })),
    ...Array.from({ length: 12 }, (_, i): Placed => ({ model: i % 3 ? 'house.family' : 'house.cottage', x: (i % 2 ? 1 : -1) * 25, z: cz + (i - 6) * 9, y: ground, ry: i % 2 ? -Math.PI / 2 : Math.PI / 2, tint: [0.8, 0.72, 0.62] }))
  ]);
  const hills = makeHills(u, 240);
  hills.position.set(0, ground, cz);

  const n = Math.max(1, Math.round(plan.share * CROWD));
  const crowd = Array.from({ length: n }, (_, i) => {
    // Small groups that look at each other, on both sides of the way to the wall.
    const g = Math.floor(i / 3);
    const side = g % 2 ? 1 : -1;
    const [x, z] = [side * (2.1 + ((g * 0.83) % 1) * 1.3), -2.2 - ((g * 1.31) % 1) * 2.6];
    const a = (i % 3) * 2.1 + g;
    return { x: x + Math.sin(a) * 0.34, z: z + Math.cos(a) * 0.34, yaw: a + Math.PI, look: randomLook(rand), pose: rand() < 0.55 ? POSE.talk : POSE.stand, phase: rand() * 6 };
  });
  const people = makePeople(u, n);
  crowd.forEach((p, i) => people.dress(i, p.look));
  const live = (time: number) => {
    crowd.forEach((p, i) => people.pose(i, p.x, 0, p.z, p.yaw + Math.sin(time * 0.3 + p.phase) * 0.25, p.look.size * 1.12, p.pose, p.phase + time * 2.2));
    people.commit(crowd.length);
  };
  live(0);
  const hemi = new HemisphereLight(night ? new Color(1, 0.86, 0.68) : new Color(1, 0.98, 0.95), new Color(0.8, 0.7, 0.6), night ? 1.7 : 2.1);
  const key = new DirectionalLight(night ? new Color(1, 0.84, 0.62) : new Color(1, 0.95, 0.86), night ? 1.1 : 2.3);
  key.position.set(night ? 0 : 7, 9, cz + 3.5);
  key.target.position.set(0, 0, cz);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  key.shadow.mapSize.setScalar(2048);
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  root.add(makeSkyDome(u), hills, view.mesh, shell.mesh, props.mesh, people.mesh, hemi, key, key.target, ...signs.meshes);
  return {
    root,
    uniforms: u,
    live,
    dispose() {
      signs.dispose();
      for (const b of [props, shell, view]) b.dispose();
      material.dispose();
      hills.geometry.dispose();
      people.mesh.geometry.dispose();
      (people.mesh.material).dispose();
      people.mesh.dispose();
    }
  };
}
