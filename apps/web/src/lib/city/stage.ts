/** The Three.js objects of a city: the 3D library (lib/world) placed for one dataset. */
import { DirectionalLight, Group, HemisphereLight, InstancedMesh, LinearSRGBColorSpace, Vector3, type Material, type Mesh, type Object3D } from 'three';
import { mulberry32 } from '@form-city/city';
import { makeBatch, type Placed } from '../world/batch';
import { makeFacades, type Body } from '../world/facade';
import { makeGround, makeLights } from '../world/ground';
import { makeLake } from '../world/lake';
import { propMaterial } from '../world/material';
import { makePeople, POSE } from '../world/people';
import { makeSigns, type Label } from '../world/signs';
import { makeMoon, makeSkyDome, makeStars } from '../world/sky';
import { along, makeFleet, stepTraffic, type Car, type Loop } from '../world/traffic';
import { PITCH, hexToRgb, makeUniforms } from '../world/units';
import type { Box } from './boxes';
import { placeOf, type Crowd } from './crowd';
import { OTHER_COLOR, type InfoOf } from './dress';
import { FACADE } from './styles';
import type { World } from './world';

const NIGHT_FOG = new Vector3(0.14, 0.2, 0.32);
const DAY_FOG = new Vector3(0.8, 0.86, 0.9);
const NIGHT_TOP = new Vector3(0.02, 0.035, 0.08);
const DAY_TOP = new Vector3(0.32, 0.55, 0.82);
const PLAIN = 3; // the facade style with no windows: a site
const MOON_DIST = 800;

/** A steady number for the window pattern of one answer. All its segments share it. */
const seedOf = (b: Box) => {
  let h = 7;
  for (const ch of b.questionId + b.optionId) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return ((h >>> 0) % 9973) / 100;
};

/** One answer body or site for the facade shader. `lit` is the share of windows lit at night. `rise` below 1 is the opening. */
export function bodyOf(b: Box, lit: number | undefined, other = false, rise = 1): Body {
  const site = b.part !== 'body';
  const y = b.position[1] - b.scale[1] / 2;
  return {
    x: b.position[0],
    y: y * rise,
    z: b.position[2],
    w: b.scale[0],
    h: b.scale[1] * (site ? 1 : rise),
    d: b.scale[2],
    style: site ? PLAIN : FACADE[b.facade],
    base: !site && y < 0.01,
    seed: site ? 0 : seedOf(b),
    tint: hexToRgb(other ? OTHER_COLOR : b.color),
    lit: lit ?? 0, // unknown is dark, never a random look
    fade: b.faded ? 1 : 0
  };
}

function disposeAll(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh;
    mesh.geometry?.dispose();
    if (mesh.material) for (const m of [mesh.material].flat() as Material[]) m.dispose();
    if (o instanceof InstancedMesh) o.dispose();
  });
}

export interface StageOptions {
  /** How far the overview camera stands. The haze starts behind the city. */
  reach: number;
  /** Size of the city in blocks. */
  size: { w: number; d: number };
  /** A phone: smaller shadow map, fewer people and cars. */
  small: boolean;
  title: string;
  loops: Loop[];
}

export type Stage = ReturnType<typeof makeStage>;

export function makeStage(world: World, o: StageOptions) {
  const u = makeUniforms(0);
  u.uFogNear.value = Math.max(520, o.reach * 1.9);
  u.uFogFar.value = Math.max(1100, o.reach * 3.8);
  u.uLightDir.value.set(-0.5, 0.74, 0.5).normalize();
  const root = new Group();
  const props = propMaterial(u);

  const ground = makeGround(u, world.map.kinds, world.map.n, world.map.org, u.uFogFar.value * 1.5);
  const lake = makeLake(u, world.lake.x, world.lake.z, world.lake.r);
  const hemi = new HemisphereLight();

  // One sun, or one moon. Its shadow map covers the city and a strip of land around it.
  const sun = new DirectionalLight();
  const centre = new Vector3(((o.size.w - 1) / 2) * PITCH, 0, ((o.size.d - 1) / 2) * PITCH);
  const half = (Math.hypot(o.size.w, o.size.d) * PITCH) / 2 + 14;
  sun.position.copy(centre).addScaledVector(u.uLightDir.value, half + 80);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 2 + 160 });
  sun.shadow.mapSize.setScalar(o.small ? 2048 : 4096);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 2.5;

  const scenery = makeBatch(props);
  scenery.fill(world.props);
  const lights = makeLights(u, world.lights.map((l) => ({ ...l, color: [1, 0.84, 0.58], size: 0.5 })));

  // The sky follows the camera.
  const sky = new Group();
  const { moon, sunDir } = makeMoon(MOON_DIST * Math.tan((2.8 * Math.PI) / 180), u);
  moon.position.set(-0.62, 0.2, -0.76).normalize().multiplyScalar(MOON_DIST);
  moon.lookAt(0, 0, 0);
  sunDir.set(0.62, 0.22, 0.75);
  sky.add(makeSkyDome(u), makeStars(mulberry32(0x57a25), 2600, u), moon);

  // Clouds stand far behind the city, so they never come between the camera and a building.
  const rand = mulberry32(0xc10d);
  const clouds = makeBatch(props);
  const ringR = Math.max(420, half + 300);
  clouds.fill(Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.3;
    return { model: 'cloud' as const, x: centre.x + Math.cos(a) * ringR, y: 105 + rand() * 75, z: centre.z + Math.sin(a) * ringR, ry: rand() * 3, s: 1.3 + rand() * 1.5 };
  }));
  clouds.mesh.castShadow = clouds.mesh.receiveShadow = false;

  // Things that move: cars, a balloon, and a small plane that tows the title of the survey.
  const cars: Car[] = makeFleet(o.loops, o.small ? 24 : 90);
  const flight = { x: 0, z: 0, yaw: 0 };
  const moving = makeBatch(props);
  const air: Placed[] = [
    { model: 'balloon', x: centre.x - half * 0.9, y: 46, z: centre.z - half * 0.8, s: 2.2, tint: [0.86, 0.42, 0.34] },
    { model: 'biplane', x: 0, y: 52, z: 0, s: 1.1, tint: [0.86, 0.62, 0.24] }
  ];
  const carAt = (c: Car): Placed => {
    const p = along(o.loops[c.loop]!, c.s, flight);
    return { model: c.model, x: p.x, z: p.z, ry: p.yaw, tint: c.tint };
  };
  moving.fill([...air, ...cars.map(carAt)]);
  const banner = makeSigns([{ text: o.title, x: 0, y: 0, z: 0, width: 24, ink: '#7a2e1d', paper: '#fffaf0', weight: 750 }], u);
  const towed = new Group();
  towed.add(...banner.meshes);

  root.add(ground.mesh, lake, hemi, sun, sun.target, scenery.mesh, lights.points, sky, clouds.mesh, moving.mesh, towed);

  let clock = 0;
  const planeAt = (t: number) => {
    const a = t * 0.05 + 2.4;
    const r = half + 26;
    return { x: centre.x + Math.cos(a) * r, z: centre.z + Math.sin(a) * r, yaw: -a };
  };
  const fly = () => {
    const p = planeAt(clock);
    moving.move(1, { ...air[1]!, x: p.x, z: p.z, ry: p.yaw });
    // The banner hangs behind, on the same circle. The sign shader places its own text, so the group only moves.
    const q = planeAt(clock - 16 / ((half + 26) * 0.05));
    for (const m of banner.meshes) {
      const c = m.geometry.attributes.centre!;
      const s = m.geometry.attributes.stand!;
      for (let i = 0; i < c.count; i++) {
        c.setXYZ(i, q.x, 52, q.z);
        s.setXYZ(i, 0, q.yaw + Math.PI / 2, 0);
      }
      c.needsUpdate = s.needsUpdate = true;
    }
    moving.move(0, { ...air[0]!, y: 46 + Math.sin(clock * 0.3) * 1.6 });
  };
  fly();

  return {
    root,
    sky,
    sun,
    uniforms: u,
    material: props,
    cars,
    /** 0 night, 1 day, and dusk in between. */
    setDay(d: number) {
      u.uDay.value = d;
      u.uFogColor.value.copy(NIGHT_FOG).lerp(DAY_FOG, d);
      u.uSkyTop.value.copy(NIGHT_TOP).lerp(DAY_TOP, d);
      hemi.color.setRGB(0.34 + 0.52 * d, 0.42 + 0.5 * d, 0.66 + 0.34 * d, LinearSRGBColorSpace);
      hemi.groundColor.setRGB(0.08 + 0.42 * d, 0.07 + 0.38 * d, 0.07 + 0.3 * d, LinearSRGBColorSpace);
      hemi.intensity = 2 + 0.05 * d;
      sun.color.setRGB(0.5 + 0.5 * d, 0.62 + 0.32 * d, 0.95 - 0.17 * d, LinearSRGBColorSpace);
      sun.intensity = 1.2 + 1.2 * d;
      moon.visible = d < 1;
    },
    setProps(items: Placed[]) {
      scenery.fill(items);
    },
    /** Move the traffic and the air by `dt` seconds. */
    live(dt: number) {
      clock += dt;
      u.uTime.value = clock;
      stepTraffic(cars, o.loops, clock, dt);
      cars.forEach((c, i) => moving.move(i + air.length, carAt(c)));
      fly();
    },
    dispose() {
      ground.tex.dispose();
      for (const b of [scenery, clouds, moving]) b.dispose();
      banner.dispose();
      disposeAll(root);
    }
  };
}

/** The answers and everything that belongs to them: bodies, dressing, signs, and people. */
export function makeAnswers(stage: Stage, capacity: number, maxPeople: number) {
  const u = stage.uniforms;
  const square = makeFacades(u, capacity);
  const round = makeFacades(u, capacity, true);
  const dressing = makeBatch(stage.material);
  const people = makePeople(u, maxPeople);
  const root = new Group();
  root.add(dressing.mesh);
  let signs: ReturnType<typeof makeSigns> | undefined;
  let shown: { square: Box[]; round: Box[] } = { square: [], round: [] };
  let crowd: Crowd = { k: 1, people: [] };
  let fadedOf: (questionId: string) => boolean = () => false;
  const at = { x: 0, z: 0, yaw: 0, y: 0, walked: 0, inside: false };

  const walk = (t: number) => {
    crowd.people.forEach((w, i) => {
      placeOf(w, t, at);
      const phase = w.pose === POSE.walk ? w.phase + at.walked * 9 : w.phase + t * 2;
      people.pose(i, at.x, at.y, at.z, at.yaw, at.inside ? 0 : w.look.size * 1.12, w.pose, phase, fadedOf(w.questionId) ? 1 : 0);
    });
    people.commit(crowd.people.length);
  };

  return {
    root,
    square: square.mesh,
    round: round.mesh,
    people: people.mesh,
    /** `rise` runs from 0 to 1 while the city builds itself. The district order gives the delay. */
    fill(boxes: Box[], infoOf: InfoOf, rise: (districtId: string) => number = () => 1) {
      const isRound = (b: Box) => b.part === 'body' && b.facade === 'round';
      const solid = boxes.filter((b) => b.part !== 'roof');
      shown = { square: solid.filter((b) => !isRound(b)), round: solid.filter(isRound) };
      const body = (b: Box) => {
        const info = b.optionId ? infoOf(b.questionId, b.optionId) : undefined;
        return bodyOf(b, info?.share, info?.isOther, rise(b.districtId));
      };
      square.fill(shown.square.map(body));
      round.fill(shown.round.map(body));
    },
    dress(props: Placed[], labels: Label[]) {
      dressing.fill(props);
      signs?.meshes.forEach((m) => root.remove(m));
      signs?.dispose();
      signs = makeSigns(labels, u);
      if (signs.meshes.length) root.add(...signs.meshes);
    },
    setCrowd(c: Crowd, faded: (questionId: string) => boolean, t: number) {
      crowd = c;
      fadedOf = faded;
      c.people.slice(0, maxPeople).forEach((w, i) => people.dress(i, w.look));
      walk(t);
    },
    walk,
    boxAt: (layer: 'square' | 'round', id: number | undefined) => (id === undefined ? undefined : shown[layer][id]),
    personAt: (id: number | undefined) => (id === undefined ? undefined : crowd.people[id]),
    dispose() {
      signs?.dispose();
      dressing.dispose();
      for (const m of [square.mesh, round.mesh, people.mesh]) disposeAll(m);
    }
  };
}
