/** The Three.js objects of a city: the 3D library (lib/world) placed for one dataset. */
import { DirectionalLight, Group, HemisphereLight, InstancedMesh, Vector3, type Color, type Mesh, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { mulberry32 } from '@form-city/city';
import { makeBatch, type Placed } from '../world/batch';
import { makeFacades, type Body } from '../world/facade';
import { makeGround, makeLights } from '../world/ground';
import { makeWays, wayGeometry } from '../world/ways';
import { NET, planWilds, type Piece } from './wilds';
import { makeLake } from '../world/lake';
import { propMaterial } from '../world/material';
import { makeShade } from '../world/shade';
import { makePeople, POSE } from '../world/people';
import { makeSigns, type Label } from '../world/signs';
import { makeHills, makeMoon, makeSkyDome, makeSkyLight, makeStars } from '../world/sky';
import { along, makeFleet, stepTraffic, type Car, type Loop, type Player } from '../world/traffic';
import { PITCH, hexToRgb, makeUniforms } from '../world/units';
import type { Box } from './boxes';
import { placeOf, type Crowd } from './crowd';
import { BANK, BEND, BOATS, boatAt, riverAt, onTime, railPace, roadCar, roadCount, stepRoad, trainAt, tramAt } from './outskirts';
import type { Source } from '../sound/scape';
import type { LoopKind } from '../sound/synth';
import { makeWeather, type Weather } from '../world/weather';
import { OTHER_COLOR, type InfoOf } from './dress';
import { makeField, solidsOf } from './solids';
import type { Solid } from './camera/explore';
import { FACADE, isRound } from './styles';
import { worksAt } from './works';
import type { World } from './world';

const NIGHT_FOG = new Vector3(0.15, 0.2, 0.31);
const DAY_FOG = new Vector3(0.78, 0.85, 0.91);
const NIGHT_TOP = new Vector3(0.025, 0.04, 0.095);
const RAIN_FOG = new Vector3(0.6, 0.64, 0.69);
const DAY_TOP = new Vector3(0.2, 0.42, 0.74);
/** The land as a source of soft light, as in the dome of sky.ts. */
const NIGHT_LAND = new Vector3(0.1, 0.11, 0.13);
const DAY_LAND = new Vector3(0.42, 0.43, 0.38);
const above = new Vector3();
const PLAIN = 3; // the facade style with no windows: a site
const MOON_DIST = 800;

/** A steady number for the window pattern of one answer. All its segments share it. */
export const seedOf = (b: Pick<Box, 'questionId' | 'optionId'>) => {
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
    look: site ? 0 : (b.look ?? 0),
    lit: lit ?? 0, // unknown is dark, never a random look
    fade: b.faded ? 1 : 0
  };
}

function disposeAll(root: Object3D) {
  root.traverse((o) => {
    const { geometry, material } = o as Partial<Pick<Mesh, 'geometry' | 'material'>>; // a group has neither
    geometry?.dispose();
    for (const m of [material ?? []].flat()) m.dispose();
    if (o instanceof InstancedMesh) o.dispose();
  });
}

/** The sound of each kind of vehicle. */
const ENGINE: Partial<Record<Placed['model'], [LoopKind, number]>> = { 'car.sedan': ['car', 1], 'car.taxi': ['car', 1.04], 'car.suv': ['car', 0.92], 'car.van': ['car', 0.84], 'car.ambulance': ['car', 0.86], bus: ['truck', 0.9], truck: ['truck', 1] };
/** Width, length, and height of what drives, for its shadow. */
const SIZE: Partial<Record<Placed['model'], [number, number, number]>> = { 'car.sedan': [0.8, 1.9, 0.5], 'car.taxi': [0.8, 1.9, 0.55], 'car.suv': [0.85, 2, 0.65], 'car.van': [0.9, 2.3, 0.85], 'car.ambulance': [0.9, 2.4, 0.95], bus: [1.05, 4.8, 1.2], truck: [1, 3.4, 1.3], tram: [1.05, 6, 1.3], train: [1.2, 18, 1.5] };
const PLACES: Partial<Record<Placed['model'], LoopKind>> = { fountain: 'water', 'data.center': 'fans', factory: 'factory' };

export interface StageOptions {
  /** How far the overview camera stands. The haze starts behind the city. */
  reach: number;
  /** Size of the city in blocks. */
  size: { w: number; d: number };
  /** A phone: smaller shadow map, fewer people and cars, and simple models for far away. */
  small: boolean;
  /** No graphics card: the smallest shadow map. */
  weak: boolean;
  title: string;
  loops: Loop[];
  /** How many trees there are, from 0 to 1. */
  trees: number;
}

const NEAR_MAX = 60;
const MID_MAX = 160;
const GULLS = 9;
const SMALL = 0.013; // of the shadow map: a thing under this size throws a shadow of a point or two
const REACH = 430; // units round you that have land with things on it. The haze hides what comes and goes

export type Stage = ReturnType<typeof makeStage>;

export function makeStage(world: World, o: StageOptions, renderer: WebGLRenderer, scene: Scene) {
  const u = makeUniforms(0);
  u.uFogNear.value = Math.max(520, o.reach * 1.9);
  u.uFogFar.value = Math.max(1100, o.reach * 3.8);
  u.uLightDir.value.set(-0.62, 0.62, 0.46).normalize();
  u.uDpr.value = renderer.getPixelRatio();
  const root = new Group();
  const props = propMaterial(u);

  const { land } = world;
  // The land without an end: only the pieces near you exist (wilds.ts).
  let wilds = planWilds(land, o.size, o.trees);
  let pieces: Piece[] = [];
  let crossings: Placed[] = [];
  let countryField: ((x: number, z: number) => readonly Solid[]) | undefined;
  const roamed = new Vector3(1e9, 0, 0);
  const ground = makeGround(u, world.map.kinds, world.map.n, world.map.org, u.uFogFar.value * 1.5, { river: land.river, bend: BEND, roadZ: land.road.z, spurX: land.road.spur, tram: land.tram, last: [o.size.w - 1, o.size.d - 1], southZ: land.south.z, core: wilds.core, net: NET });
  const ways = makeWays(u, land.ways);
  const lanes = makeWays(u, []);
  const lake = makeLake(u, land.lake.x, land.lake.z, land.lake.r);
  const weather = makeWeather(u, o.small);
  // The light of the sky. To make it from the picture of the sky takes seconds with no graphics card: 256 samples for each
  // point. There, one colour from above and one from below must do. Only the reflections in glass and metal are lost.
  const skyLight = o.weak ? null : makeSkyLight(renderer, u);
  const softLight = o.weak ? new HemisphereLight() : null;
  let lit = -1; // the time of day that the sky light was made for

  // One sun, or one moon. Its shadow map covers the city and a strip of land around it.
  const sun = new DirectionalLight();
  const centre = new Vector3(((o.size.w - 1) / 2) * PITCH, 0, ((o.size.d - 1) / 2) * PITCH);
  const half = (Math.hypot(o.size.w, o.size.d) * PITCH) / 2 + 14;
  sun.position.copy(centre).addScaledVector(u.uLightDir.value, half + 80);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 2 + 160 });
  sun.shadow.mapSize.setScalar(o.weak ? 1024 : o.small ? 2048 : 4096);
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
  const hills = makeHills(u, u.uFogFar.value * 1.02);
  hills.position.set(centre.x, 0, centre.z);

  // Things that move: cars, a balloon, and a small plane that tows the title of the survey.
  const cars: Car[] = makeFleet(o.loops, o.small ? 24 : 90);
  const flight = { x: 0, z: 0, yaw: 0 };
  const moving = makeBatch(props, false, false); // their shadows come from shade.ts
  const shade = makeShade(u, 160);
  const own = makeShade(u, 4); // you, your car, or your bird
  const air: Placed[] = [
    { model: 'balloon', x: centre.x - half * 0.9, y: 46, z: centre.z - half * 0.8, s: 2.2, tint: [0.86, 0.42, 0.34] },
    { model: 'biplane', x: 0, y: 52, z: 0, s: 1.1, tint: [0.86, 0.62, 0.24] },
    ...Array.from({ length: GULLS }, (): Placed => ({ model: 'bird', x: 0, y: 20, z: 0, s: 1.6 }))
  ];
  const carAt = (c: Car): Placed => {
    const p = along(o.loops[c.loop], c.s, flight);
    return { model: c.model, x: p.x, z: p.z, ry: p.yaw, tint: c.tint };
  };
  // The land around: a train, a tram, boats, and the vehicles of the country road. They follow the clock.
  const eyeX = () => (roamed.x < 1e8 ? roamed.x : 0);
  const n = roadCount(o.small);
  const north = onTime(n);
  const south = onTime(n);
  // The train and the tram have clocks of their own: they stand still while you are in their way.
  const rails = { train: 0, tram: 0, trainPace: 1, tramPace: 1 };
  const away = (t: number): Placed[] => [
    { model: 'train', x: trainAt(land, rails.train), y: BANK, z: land.rail.z, ry: Math.PI / 2, tint: [0.16, 0.38, 0.55] },
    { model: 'tram', x: tramAt(land, rails.tram), y: 0.02, z: land.tram.z, ry: Math.PI / 2, tint: [0.78, 0.2, 0.16] },
    ...Array.from({ length: BOATS }, (_, i) => boatAt(land, i, t)),
    ...Array.from({ length: n }, (_, i) => roadCar(land, i, n, t, false, north[i].late, eyeX())),
    ...Array.from({ length: n }, (_, i) => roadCar(land, i, n, t, true, south[i].late, eyeX())),
    ...worksAt(land.works, t).placed,
    ...land.spinning.map((p, i) => ({ ...p, rz: t * (p.model === 'mill.sails' ? 0.5 : 0.8) + i }))
  ];
  const places = world.props.filter((p) => PLACES[p.model]);
  const still = [...air, ...cars.map(carAt)];
  let outside = away(0);
  moving.fill([...still, ...outside]);
  const drop = () => {
    shade.start();
    for (const p of [...cars.map(carAt), ...outside]) {
      const size = SIZE[p.model];
      if (size) shade.thing(p.x, p.y ?? 0, p.z, p.ry ?? 0, ...size);
    }
    shade.commit();
  };
  drop();
  let field: ((x: number, z: number) => readonly Solid[]) | undefined;
  let things = world.props;
  const banner = makeSigns([{ text: o.title, x: 0, y: 0, z: 0, width: 24, ink: '#7a2e1d', paper: '#fffaf0', weight: 750 }], u);
  const towed = new Group();
  towed.add(...banner.meshes);

  root.add(ground.mesh, ways, lanes, lake, sun, sun.target, scenery.mesh, lights.points, sky, hills, moving.mesh, shade.mesh, own.mesh, towed, weather.root);
  if (softLight) root.add(softLight);

  const nearest = o.weak ? 10 : o.small ? 26 : 40;
  let near = nearest;
  const eye = new Vector3(0, 1e6, 0);
  // The two directions of the shadow map: along the ground, and up the light.
  const right = new Vector3(0, 1, 0).cross(u.uLightDir.value).normalize();
  const rise = u.uLightDir.value.clone().cross(right);
  const aimed = { r: 0, a: 0, b: 0 };
  let clock = 0;
  let flies = true;
  const planeAt = (t: number) => {
    const a = t * 0.05 + 2.4;
    const r = half + 26;
    return { x: centre.x + Math.cos(a) * r, z: centre.z + Math.sin(a) * r, yaw: -a };
  };
  const fly = () => {
    const p = planeAt(clock);
    moving.move(1, { ...air[1], x: p.x, y: flies ? air[1].y : -200, z: p.z, ry: p.yaw });
    // The banner hangs behind, on the same circle. The sign shader places its own text, so the group only moves.
    const q = planeAt(clock - 16 / ((half + 26) * 0.05));
    for (const m of banner.meshes) {
      const c = m.geometry.attributes.centre;
      const s = m.geometry.attributes.stand;
      for (let i = 0; i < c.count; i++) {
        c.setXYZ(i, q.x, 52, q.z);
        s.setXYZ(i, 0, q.yaw + Math.PI / 2, 0);
      }
      c.needsUpdate = s.needsUpdate = true;
    }
    // Gulls glide in a loose circle over the lake side. Each keeps its own path, whatever the camera does.
    for (let i = 0; i < GULLS; i++) {
      const a = clock * 0.16 + i * 0.42;
      const r = 17 + (i % 3) * 3.5;
      moving.move(2 + i, { ...air[2 + i], x: centre.x + half * 0.75 + Math.cos(a) * r, y: 19 + (i % 4) * 1.7 + Math.sin(clock * 0.5 + i) * 0.8, z: centre.z + Math.sin(a) * r, ry: -a });
    }
    moving.move(0, { ...air[0], y: 46 + Math.sin(clock * 0.3) * 1.6 });
  };
  fly();

  let day = -1; // not known yet
  let printed = false;
  /** Everything that stands still: the city, and the land near you. A tree is one shape in both, so it is one drawing order. */
  const place = () => scenery.fill(printed ? things : [...things, ...pieces.flatMap((p) => p.props), ...crossings]);
  const setDay = (d: number) => {
    day = d;
    const grey = u.uCloud.value;
    u.uDay.value = d;
    u.uFogColor.value.copy(NIGHT_FOG).lerp(DAY_FOG, d).lerp(RAIN_FOG, 0.8 * grey * d);
    u.uSkyTop.value.copy(NIGHT_TOP).lerp(DAY_TOP, d).lerp(RAIN_FOG, 0.6 * grey * d);
    // Warm sun, cool moon. The shade gets its light from the sky. Clouds take the hard light away.
    sun.color.setRGB(0.55 + 0.45 * d, 0.68 + 0.24 * d, 1 - 0.2 * d);
    sun.intensity = (1.1 + 2.9 * d) * (1 - 0.72 * grey * (0.4 + 0.6 * d));
    scene.environmentIntensity = 5.5 - 4.2 * d + 0.35 * grey * d; // the night sky is dark, but people must still read the city
    renderer.toneMappingExposure = 1.12;
    // Making the sky light takes a few milliseconds: at dusk, do it in steps.
    if (softLight) {
      const linear = (c: Color, from: Vector3) => c.setRGB(from.x ** 2.2, from.y ** 2.2, from.z ** 2.2);
      linear(softLight.color, above.copy(u.uFogColor.value).lerp(u.uSkyTop.value, 0.4));
      linear(softLight.groundColor, above.copy(NIGHT_LAND).lerp(DAY_LAND, d));
      softLight.intensity = Math.PI * scene.environmentIntensity;
    } else if (skyLight && (lit < 0 || Math.abs(d - lit) > 0.12 || ((d === 0 || d === 1) && d !== lit))) {
      lit = d;
      scene.environment = skyLight.update();
    }
    moon.visible = d < 1 && grey < 0.5;
  };

  return {
    root,
    sky,
    sun,
    uniforms: u,
    material: props,
    own,
    small: o.small,
    get near() { return near; },
    cars,
    /** 0 night, 1 day, and dusk in between. */
    setDay,
    /** Rain, snow, or a clear sky. The user picks it. It never carries data. */
    setWeather(w: Weather) {
      weather.set(w);
      if (day < 0) return; // the first light comes with the first setDay
      lit = -1;
      setDay(day);
    },
    /** The look for paper. The numbers and the heights are the same. */
    setPrint(on: boolean) {
      u.uPrint.value = on ? 1 : 0;
      sun.castShadow = !on;
      sky.visible = hills.visible = lanes.visible = lights.points.visible = moving.mesh.visible = shade.mesh.visible = lake.visible = !on;
      if (printed !== on) {
        printed = on;
        place(); // paper shows only the city
      }
      towed.visible = !on && flies;
    },
    /** With reduced motion there is no plane: a plane that hangs in the air looks wrong. */
    setPlane(on: boolean) {
      flies = on;
      towed.visible = on && !printed;
      fly();
    },
    /** The choice "low": a smaller shadow map, and less detail near you. */
    setLow(on: boolean) {
      near = nearest * (on ? 0.5 : 1);
      const side = o.weak || on ? 1024 : o.small ? 2048 : 4096;
      if (sun.shadow.mapSize.x === side) return;
      sun.shadow.mapSize.setScalar(side);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.target.position.y = NaN; // the next `aim` places it again
    },
    /**
     * Put the shadow map round the place that you look at. `reach` is how far you need shadows. Returns true when the shadows
     * must be drawn again.
     */
    aim(x: number, z: number, reach: number): boolean {
      let r = half;
      while (r * 0.6 > Math.max(50, reach)) r *= 0.6;
      // The map moves by whole points of itself, and only now and then. So the edge of a shadow never jumps.
      const point = (2 * r) / sun.shadow.mapSize.x;
      const cell = Math.round(r / 4 / point) * point;
      const [a, b] = r === half ? [centre.dot(right), centre.dot(rise)] : [right.x * x + right.z * z, rise.x * x + rise.z * z].map((v) => Math.round(v / cell) * cell);
      if (r === aimed.r && a === aimed.a && b === aimed.b && sun.target.position.y === 0) return false;
      Object.assign(aimed, { r, a, b });
      sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(rise, b);
      sun.target.position.addScaledVector(u.uLightDir.value, -sun.target.position.y / u.uLightDir.value.y).setY(0); // back to the ground, along the light
      sun.position.copy(sun.target.position).addScaledVector(u.uLightDir.value, half + 80);
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = point * 1.1; // a wall that the sun just touches must not throw a shadow on itself
      return true;
    },
    setProps(items: Placed[], trees: number, autumn: boolean) {
      wilds = planWilds(land, o.size, trees, autumn);
      roamed.setX(1e9);
      pieces = [];
      crossings = [];
      things = items;
      field = undefined;
      place();
    },
    /**
     * The land follows you. Call it when the camera moved: `x` and `z` are the place that you look at. Returns true when
     * other pieces of land are there now.
     */
    roam(x: number, z: number): boolean {
      ground.mesh.position.set(x, 0, z);
      hills.position.set(x, 0, z);
      if (Math.hypot(roamed.x - x, roamed.z - z) < 48) return false;
      roamed.set(x, 0, z);
      const reach = o.weak ? 200 : o.small ? 300 : REACH;
      const next = wilds.near(x, z, reach);
      if (next.length === pieces.length && next.every((p, i) => p === pieces[i])) return false;
      pieces = next;
      crossings = wilds.crossings(x, z, reach);
      place();
      lanes.geometry.dispose();
      lanes.geometry = wayGeometry(pieces.flatMap((p) => p.ways));
      countryField = undefined;
      const pools = pieces.flatMap((p) => p.lake ?? []).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      ground.lakes.forEach((v, i) => { const l = pools[i]; v.set(l?.x ?? 0, l?.z ?? 0, l?.r ?? 0); });
      return true;
    },
    get core() { return wilds.core; },
    lakes: () => pieces.flatMap((p) => p.lake ?? []),
    ready() { for (const b of [scenery, moving]) b.ready(); },
    /** Before each picture: see `sort` in batch.ts. */
    sort(camera: PerspectiveCamera, shadows: boolean) {
      scenery.sort(camera, shadows ? sun.shadow.camera.right * SMALL : undefined);
      moving.sort(camera);
    },
    /** Things near the camera get all their detail. */
    detail(p: Vector3) {
      eye.copy(p);
      const a = scenery.detail(p.x, p.y, p.z, near);
      return moving.detail(p.x, p.y, p.z, near * 0.6) || a;
    },
    /** What stands or drives near a place, for a body that must not go through it. */
    solidsNear(x: number, z: number): Solid[] {
      field ??= makeField(things.flatMap(solidsOf));
      const drives = [...cars.map(carAt), ...outside].filter((p) => Math.hypot(p.x - x, p.z - z) < 14 && (p.y ?? 0) > -5);
      countryField ??= makeField(pieces.flatMap((p) => p.props).flatMap(solidsOf));
      return [...field(x, z), ...countryField(x, z), ...drives.flatMap(solidsOf)];
    },
    /** Move the traffic and the air by `dt` seconds. Everything with wheels keeps away from `you`. */
    live(dt: number, you: Player | null = null) {
      clock += dt;
      u.uTime.value = clock;
      stepTraffic(cars, o.loops, clock, dt, you);
      stepRoad(north, land, clock, dt, false, you, eyeX());
      stepRoad(south, land, clock, dt, true, you, eyeX());
      for (const [kind, at, half, z] of [['train', trainAt, 9, land.rail.z], ['tram', tramAt, 3, land.tram.z]] as const) {
        const x = at(land, rails[kind]);
        const pace = (rails[`${kind}Pace`] = railPace(rails[`${kind}Pace`], dt, x, Math.sign(at(land, rails[kind] + 0.1) - x) || 1, half, z, you));
        rails[kind] += dt * pace;
      }
      outside = away(clock);
      cars.forEach((c, i) => moving.move(i + air.length, carAt(c)));
      outside.forEach((p, i) => moving.move(i + still.length, p));
      moving.detail(eye.x, eye.y, eye.z, near * 0.6); // cars drive up to you, too
      drop();
      fly();
    },
    /** Where birds sing and dogs bark. */
    birds: world.props.filter((p) => p.model.startsWith('tree.')),
    dogs: world.props.filter((p) => p.model === 'dog'),
    /** Everything out here that makes noise now. `alive` is false in a still city: then only water, wind, and fans go on. */
    sources(ear: { x: number; z: number }, alive: boolean): Source[] {
      const out: Source[] = places.map((p, i) => ({ id: `place${i}`, kind: PLACES[p.model]!, x: p.x, y: 1, z: p.z, level: 1 }));
      out.push({ id: 'river', kind: 'water', x: riverAt(land.river, ear.z), y: 0, z: ear.z, level: 0.9, rate: 0.8 });
      if (!alive) return out;
      cars.forEach((c, i) => {
        const e = ENGINE[c.model];
        if (!e) return;
        const p = along(o.loops[c.loop], c.s, flight);
        out.push({ id: `car${i}`, kind: e[0], x: p.x, y: 0.3, z: p.z, level: 0.35 + Math.min(0.65, c.v / 8), rate: e[1] * (0.75 + c.v * 0.06) });
      });
      for (const [name, list] of [['n', north], ['s', south]] as const) for (let i = 0; i < n; i++) {
        const p = roadCar(land, i, n, clock, name === 's', list[i].late, eyeX());
        const e = ENGINE[p.model];
        if (e) out.push({ id: `road${name}${i}`, kind: e[0], x: p.x, y: 0.3, z: p.z, level: 1, rate: e[1] * 1.25 });
      }
      const runs = (at: (o: typeof land, t: number) => number, t: number, pace: number) => Math.min(1, Math.abs(at(land, t) - at(land, t - 0.2)) * 1.4) * pace;
      out.push({ id: 'train', kind: 'train', x: trainAt(land, rails.train), y: BANK, z: land.rail.z, level: runs(trainAt, rails.train, rails.trainPace) }, { id: 'tram', kind: 'tram', x: tramAt(land, rails.tram), y: 0.5, z: land.tram.z, level: runs(tramAt, rails.tram, rails.tramPace) });
      if (flies) { const p = planeAt(clock); out.push({ id: 'plane', kind: 'plane', x: p.x, y: 52, z: p.z, level: 1 }); }
      land.spinning.forEach((p, i) => out.push({ id: `wind${i}`, kind: 'turbine', x: p.x, y: p.y ?? 0, z: p.z, level: p.model === 'mill.sails' ? 0.4 : 1, rate: p.model === 'mill.sails' ? 0.7 : 1 }));
      worksAt(land.works, clock).noises.forEach((w, i) => out.push({ id: `work${w.kind}${i}`, ...w }));
      return out;
    },
    dispose() {
      ground.tex.dispose();
      for (const b of [scenery, moving]) b.dispose();
      skyLight?.dispose();
      banner.dispose();
      shade.dispose();
      own.dispose();
      disposeAll(root);
    }
  };
}

/** The answers and everything that belongs to them: bodies, dressing, signs, and people. */
export function makeAnswers(stage: Pick<Stage, 'uniforms' | 'material' | 'small' | 'near'>, capacity: number, maxPeople: number) {
  const u = stage.uniforms;
  const square = makeFacades(u, capacity);
  const round = makeFacades(u, capacity, true);
  const dressing = makeBatch(stage.material);
  // People near the camera have faces and fingers. The next have fewer sides. From above the city they are a few pixels tall.
  const near = makePeople(u, Math.min(NEAR_MAX, maxPeople));
  const mid = makePeople(u, Math.min(MID_MAX, maxPeople), stage.small ? 'plain' : 'far');
  const far = makePeople(u, maxPeople, 'speck');
  for (const m of [near, mid, far]) m.mesh.castShadow = false;
  const shade = makeShade(u, maxPeople);
  const eye = new Vector3(0, 1e6, 0);
  const who: Record<'near' | 'mid' | 'far', number[]> = { near: [], mid: [], far: [] };
  let clock = 0;
  /** Cranes and scaffold of the opening. */
  const machines = makeBatch(stage.material);
  const root = new Group();
  root.add(dressing.mesh, shade.mesh);
  let signs: ReturnType<typeof makeSigns> | undefined;
  let shown: { square: Box[]; round: Box[] } = { square: [], round: [] };
  let crowd: Crowd = { k: 1, people: [] };
  let things: Placed[] = [];
  let field: ((x: number, z: number) => readonly Solid[]) | undefined;
  let fadedOf: (questionId: string) => boolean = () => false;
  const at = { x: 0, z: 0, yaw: 0, y: 0, walked: 0, inside: false };

  const walk = (t: number) => {
    clock = t;
    who.near.length = who.mid.length = who.far.length = 0;
    shade.start();
    crowd.people.slice(0, maxPeople).forEach((w, i) => {
      placeOf(w, t, at);
      const phase = w.pose === POSE.walk ? w.phase + at.walked * 9 : w.phase + t * 2;
      const away = Math.hypot(at.x - eye.x, eye.y, at.z - eye.z);
      const [mesh, list] = away < 9 && who.near.length < NEAR_MAX ? [near, who.near] : away < 24 && who.mid.length < MID_MAX ? [mid, who.mid] : [far, who.far];
      mesh.dress(list.length, w.look);
      mesh.pose(list.length, at.x, at.y, at.z, at.yaw, at.inside ? 0 : w.look.size * 1.12, w.pose, phase, fadedOf(w.questionId) ? 1 : 0);
      list.push(i);
      if (!at.inside && away < 170) shade.person(at.x, at.y, at.z, 0.72 * w.look.size);
    });
    shade.commit();
    near.commit(who.near.length);
    mid.commit(who.mid.length);
    far.commit(who.far.length);
  };

  return {
    root,
    square: square.mesh,
    round: round.mesh,
    near: near.mesh,
    mid: mid.mesh,
    far: far.mesh,
    /** `rise` runs from 0 to 1 while the city builds itself. The district order gives the delay. */
    fill(boxes: Box[], infoOf: InfoOf, rise: (districtId: string) => number = () => 1) {
      const drum = (b: Box) => b.part === 'body' && isRound(b.facade);
      const solid = boxes.filter((b) => b.part !== 'roof');
      shown = { square: solid.filter((b) => !drum(b)), round: solid.filter(drum) };
      const body = (b: Box) => {
        const info = b.optionId ? infoOf(b.questionId, b.optionId) : undefined;
        return bodyOf(b, info?.share, info?.isOther, rise(b.districtId));
      };
      square.fill(shown.square.map(body));
      round.fill(shown.round.map(body));
    },
    machines: machines.mesh,
    /** Show the machines that build the city now. An empty list takes them away. */
    raise: (items: Placed[]) => machines.fill(items),
    detail(p: Vector3) {
      eye.copy(p);
      walk(clock);
      return dressing.detail(p.x, p.y, p.z, stage.near);
    },
    dress(props: Placed[], labels: Label[]) {
      things = props;
      field = undefined;
      dressing.fill(props);
      signs?.meshes.forEach((m) => root.remove(m));
      signs?.dispose();
      signs = makeSigns(labels, u);
      if (signs.meshes.length) root.add(...signs.meshes);
    },
    setCrowd(c: Crowd, faded: (questionId: string) => boolean, t: number) {
      crowd = c;
      fadedOf = faded;
      walk(t);
    },
    walk,
    /** One murmur for all the people near a place. */
    talkAt(x: number, z: number, reach: number) {
      let [n, sx, sz] = [0, 0, 0];
      crowd.people.slice(0, maxPeople).forEach((w) => {
        placeOf(w, clock, at);
        if (at.inside || Math.hypot(at.x - x, at.z - z) > reach) return;
        n++; sx += at.x; sz += at.z;
      });
      return n > 1 ? { x: sx / n, z: sz / n, level: Math.min(1, n / 14) } : null;
    },
    /** The benches, fences, and tables of the squares, and the people who stand or walk beside you. */
    solidsNear(x: number, z: number): Solid[] {
      field ??= makeField(things.flatMap(solidsOf));
      const out = [...field(x, z)];
      crowd.people.slice(0, maxPeople).forEach((w) => {
        placeOf(w, clock, at);
        if (!at.inside && Math.abs(at.x - x) < 1.5 && Math.abs(at.z - z) < 1.5) out.push({ x0: at.x - 0.1, x1: at.x + 0.1, z0: at.z - 0.1, z1: at.z + 0.1, h: 0.8 });
      });
      return out;
    },
    ready: () => dressing.ready(),
    /** Before each picture: see `sort` in batch.ts. */
    sort(camera: PerspectiveCamera, wide?: number) {
      dressing.sort(camera, wide && wide * SMALL);
      machines.sort(camera, wide && 0);
    },
    boxAt: (layer: 'square' | 'round', id: number | undefined) => (id === undefined ? undefined : shown[layer][id]),
    personAt: (layer: 'near' | 'mid' | 'far', id: number | undefined) => (id === undefined ? undefined : crowd.people[who[layer][id] ?? -1]),
    dispose() {
      signs?.dispose();
      dressing.dispose();
      shade.dispose();
      machines.dispose();
      for (const m of [square.mesh, round.mesh, near.mesh, mid.mesh, far.mesh]) disposeAll(m);
    }
  };
}
