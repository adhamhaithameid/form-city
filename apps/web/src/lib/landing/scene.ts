/**
 * The home page scene: a living city that never ends, drawn with Three.js and no framework.
 * It is decoration. It reads no user data and makes no network request.
 *
 * - The map follows Manhattan: an island between two rivers with bridges, Midtown's towers and landmarks,
 *   Central Park and its reservoir, and lower boroughs across the water. It runs on forever north and south.
 *   Blocks are made around the camera from their coordinates, so there is no edge.
 * - The camera flies in while the towers rise. Then the visitor can travel: drag to turn, scroll to zoom
 *   toward the pointer, double-click to fly to a place, W A S D to move (Shift to go faster, Space and C for
 *   up and down, Q and E to turn), or "Move around" to walk the streets at eye height.
 * - The window under the pointer lights up. Other windows open and close on their own.
 * - Click the moon (or press M): the moon fades, the sun is a soft glare, and the city turns to day, with birds and heavy traffic.
 *
 * Colours are display colours: the renderer outputs them unchanged, so the art direction is what shows.
 */
import {
  DirectionalLight,
  Fog,
  HemisphereLight,
  LinearSRGBColorSpace,
  PerspectiveCamera,
  Points,
  Raycaster,
  Scene,
  ShaderChunk,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Mesh
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mulberry32 } from '@form-city/city';
import { PITCH, makeUniforms, rgb, roadCentre, roadExists } from './common';
import { MAX_PARTS, makeBuildings, makeDecor, planWindow, sitePart, windowCell } from './city';
import { makeBanks, makeBridges, makeGround, makeLamps, makeLights, makeParkMap, makeSignals, makeWater, type LightSpec } from './street';
import { makePeople, makeTraffic } from './life';
import { makeCrane } from './crane';
import { makeBirds } from './birds';
import { makeMachines } from './machines';
import { makeMoon, makeSkyDome, makeStars } from './sky';
import { makeResolution, stepResolution, isSoftwareRenderer } from './resolution';
import { makePlane } from './plane';

export type SceneOptions = {
  /** No fly-in, no traffic, no twinkle: one still frame, redrawn only on input. */
  reducedMotion: boolean;
  /** The moon (or sun) on screen, in CSS pixels. `shown` is false when it is behind the camera. `visible` runs from 0 (a tower covers it) to 1 (clear sky). */
  onMoon?: (x: number, y: number, r: number, shown: boolean, visible: number) => void;
  /** Night or day changed. */
  onMode?: (day: boolean) => void;
  /** The visitor moved the camera for the first time. */
  onTravel?: () => void;
  /** The visitor started or stopped walking the streets. */
  onWalk?: (walking: boolean) => void;
  /** The visitor clicked the plane, its ropes, or its banner. */
  onPlane?: () => void;
  /** Called once, after the first frame is on screen. */
  onReady?: () => void;
};

export type SceneHandle = { dispose: () => void; toggleDay: () => void; toggleWalk: () => void };

const NIGHT_FOG = new Vector3(0.1, 0.17, 0.31); // the sky at the horizon: the sky dome and the haze share it
const DAY_FOG = new Vector3(0.74, 0.82, 0.9);
const NIGHT_TOP = new Vector3(0.012, 0.025, 0.06);
const DAY_TOP = new Vector3(0.2, 0.42, 0.78);
const INTRO = 6.5;
const MOON_DIST = 800;
const MOON_R = MOON_DIST * Math.tan((2.8 * Math.PI) / 180);
const LAMP_R = 7; // blocks
const BRIDGE_R = 20;
const MAX_CARS = 800;
const MAX_PEOPLE = 560;
const EYE = 1.65; // eye height, in scene units
// The built-in fog chunk, kept before any scene patches it, so a second scene (hot reload) never takes the patched one as the original.
const ORIGINAL_FOG_VERTEX = ShaderChunk.fog_vertex;
const SPOTS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]; // where the rays look at the sun or moon: the middle and four sides
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Tween = { t: number; dur: number; fp: Vector3; ft: Vector3; tp: Vector3; tt: Vector3; arc: number; then?: () => void };

export function startScene(canvas: HTMLCanvasElement, opts: SceneOptions): SceneHandle {
  // The built-in fog measures depth along the view axis, our haze measures distance from the camera.
  // Use distance for both, so a rooftop plant fades at the same place as the tower under it. The page gives this back on dispose.
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length( mvPosition.xyz );\n#endif';
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // colours below are display colours
  renderer.setClearColor(0x000000, 0);

  // With no graphics card, a moving city would run at about one frame a second. Show the still picture of reduced motion instead.
  const gl = renderer.getContext();
  const gpu = gl.getExtension('WEBGL_debug_renderer_info');
  const software = isSoftwareRenderer(gpu ? String(gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL)) : '');
  if (software) canvas.dataset.still = 'software';
  const motion = opts.reducedMotion || software ? 0 : 1;
  const u = { ...makeUniforms(motion), uStars: { value: motion ? 0 : 1 } };
  const scene = new Scene();
  const fog = new Fog(rgb(NIGHT_FOG.x, NIGHT_FOG.y, NIGHT_FOG.z), 90, 330);
  scene.fog = fog;
  const camera = new PerspectiveCamera(40, 1, 0.2, 3000);

  // Light for the plain materials: the crane, cars, people, trees, lamps and roof plant.
  const hemi = new HemisphereLight(rgb(0.3, 0.38, 0.6), rgb(0.06, 0.05, 0.04), 1.6);
  const sun = new DirectionalLight(rgb(0.55, 0.66, 0.92), 1.1);
  scene.add(hemi, sun, sun.target);

  // ── The world: everything that is rebuilt around the camera ──
  const hero = { pos: new Vector3(-6, 42, 132), target: new Vector3(20, 22, -70) };
  const intro = { pos: new Vector3(-70, 210, 190), target: new Vector3(30, 0, -110) };
  const dome = makeSkyDome(u);
  const buildings = makeBuildings(u, MAX_PARTS);
  const decor = makeDecor();
  decor.meshes.forEach((m) => (m.visible = !motion));
  const lamps = makeLamps();
  const machines = makeMachines();
  const bridges = makeBridges();
  const parkMap = makeParkMap();
  const ground = makeGround(u, parkMap);
  const water = makeWater(u);
  water.position.y = -1.1;
  const banks = makeBanks();
  scene.add(dome, water, buildings.mesh, ...decor.meshes, ...machines.meshes, ...lamps.meshes, ...bridges.meshes, ...banks.meshes, ground);

  const siteBuild = sitePart();
  const siteMesh = makeBuildings(u, 1);
  siteMesh.fill([siteBuild.part]);
  scene.add(siteMesh.mesh);
  const crane = makeCrane(siteBuild.site, siteMesh.mesh);
  scene.add(crane.group);

  const rand = mulberry32(0x5eed);
  const traffic = makeTraffic(rand, MAX_CARS);
  const people = makePeople(rand, MAX_PEOPLE);
  const signals = makeSignals(u);
  const birds = makeBirds(mulberry32(0xb12d5), u);
  const plane = makePlane();
  scene.add(...traffic.meshes, ...people.meshes, signals.points, birds.mesh, plane.group);
  let planeArmed = false;

  // Moving lights: the crane's four, then four per car. They are made once.
  const red: [number, number, number] = [1, 0.22, 0.16];
  const dynamic: LightSpec[] = [
    { x: 0, y: 0, z: 0, color: red, size: 0.9, blink: true, phase: 0.4, nightOnly: false },
    { x: 0, y: 0, z: 0, color: red, size: 0.8, blink: true, phase: 2.1, nightOnly: false },
    { x: 0, y: 0, z: 0, color: [1, 0.86, 0.6], size: 1.3 },
    { x: 0, y: 0, z: 0, color: [1, 0.86, 0.6], size: 1.3 },
    ...traffic.lights
  ];
  const carFirst = 4;
  const movingLights = makeLights(u, dynamic);
  scene.add(movingLights.points);

  // Fixed lights (lamps, tower beacons) belong to the window and are made again when it moves.
  let fixedLights: Points | null = null;

  const stars = makeStars(mulberry32(0x57a25), Math.min(5200, Math.round((innerWidth * innerHeight) / 300) + 2200), u);
  const { moon, sunDir } = makeMoon(MOON_R, u);
  scene.add(stars, moon);

  let sim = 0; // seconds of simulated time: signals, walkers and machines

  // ── Streaming: the window of blocks follows the camera ──
  let cell = { ci: 99999, cj: 99999 };
  let rising = !!motion;
  let introDone = !motion;
  canvas.dataset.intro = motion ? 'playing' : 'done';
  const focus = new Vector3();
  const heroFocus = hero.pos.clone().lerp(hero.target, 0.45); // where `focus` stands when the fly-in ends
  const updateFocus = (t = 0.45) => {
    // Where the visitor is looking, not only where the camera stands.
    focus.copy(camera.position).lerp(controls.target, t);
  };
  const rebuild = (ci: number, cj: number) => {
    cell = { ci, cj };
    const w = planWindow(ci, cj, rising, { x: 10, z: -60 }, { x: hero.pos.x, z: hero.pos.z });
    buildings.fill(w.parts);
    decor.fill(w);
    parkMap.fill(ci, cj);
    machines.fill(w.sites);
    machines.update(sim);
    bridges.fill(cj, BRIDGE_R);
    people.setParks(w.parks);
    const specs: LightSpec[] = [
      ...lamps.fill(ci, cj, LAMP_R),
      ...machines.craneTops().map((b, i) => ({ ...b, color: red, size: 0.9, blink: true, phase: i * 2.3, nightOnly: false })),
      ...w.beacons.map((b, i) => ({ ...b, color: red, size: 0.9, blink: true, phase: i * 1.7, nightOnly: false }))
    ];
    if (fixedLights) {
      scene.remove(fixedLights);
      fixedLights.geometry.dispose();
      (fixedLights.material as { dispose(): void }).dispose();
    }
    fixedLights = makeLights(u, specs).points;
    scene.add(fixedLights);
    canvas.dataset.cell = `${ci},${cj}`;
    canvas.dataset.parts = String(buildings.mesh.count);
    canvas.dataset.sites = String(w.sites.length);
    canvas.dataset.trees = String(w.trees.length);
  };

  // ── Camera: hero view, fly-in, orbit, fly-to, and walking ──
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !!motion;
  controls.dampingFactor = 0.075;
  controls.minDistance = 4;
  controls.maxDistance = 640; // high enough to see the city from above, out to the horizon
  controls.maxPolarAngle = 1.5;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.9;
  controls.zoomToCursor = true; // scrolling goes toward what the pointer is on
  controls.screenSpacePanning = false;
  controls.keyPanSpeed = 20;
  controls.listenToKeyEvents(window);
  controls.enabled = !motion;
  camera.position.copy(motion ? intro.pos : hero.pos);
  controls.target.copy(motion ? intro.target : hero.target);
  camera.lookAt(controls.target);

  const moonDir = new Vector3();
  const lightDir = u.uLightDir.value;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let portrait = 0;
  let baseFov = 40;

  // The moon keeps one direction in the world: upper right of the hero view.
  const placeMoon = () => {
    const f = hero.target.clone().sub(hero.pos).normalize();
    const right = f.clone().cross(new Vector3(0, 1, 0)).normalize();
    const up = right.clone().cross(f).normalize();
    moonDir.copy(f).addScaledVector(right, portrait ? 0.12 : 0.36).addScaledVector(up, portrait ? 0.26 : 0.2).normalize();
    lightDir.copy(moonDir);
    sunDir.set(0.62, 0.22, 0.75);
  };

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width));
    height = Math.max(1, Math.round(r.height));
    dpr = software ? 0.6 : Math.max(1, Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (width * height))));
    Object.assign(res, makeResolution(dpr));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    portrait = Math.max(0, 1.2 - aspect);
    baseFov = 40 + 22 * Math.min(portrait, 0.9);
    camera.fov = baseFov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    u.uDpr.value = dpr;
    hero.pos.set(-6 + portrait * 14, 42 + portrait * 10, 132 + portrait * 40);
    placeMoon();
    wake();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  // ── Input ──
  const ray = new Raycaster();
  const ndc = new Vector2();
  let pointerSeen = false;
  let pointerDirty = false;
  let overMoon = false;
  let overPlane = false;
  let dragging = false;
  let down = { x: 0, y: 0, t: 0 };
  let travelled = false;
  const keys = new Set<string>();
  const hits = u.uHits.value;
  const hitTarget = [0, 0, 0];
  let tween: Tween | null = null;
  // Walking: yaw and pitch of the head, and the speed carried between frames.
  let walking = false;
  let yaw = 0;
  let pitch = 0;
  const vel = new Vector3();
  let bob = 0;
  let fovKick = 0;

  const showDecor = () => decor.meshes.forEach((m) => (m.visible = true));
  const skipIntro = () => {
    if (introDone) return;
    introDone = true;
    canvas.dataset.intro = 'done';
    rising = false;
    controls.enabled = true;
    u.uTime.value = Math.max(u.uTime.value, 60); // the city stands at once
    u.uStars.value = 1;
    showDecor();
  };
  const travel = () => {
    if (!travelled) {
      travelled = true;
      opts.onTravel?.();
    }
  };
  const setNdc = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const lookFrom = (dir: Vector3) => {
    yaw = Math.atan2(-dir.x, -dir.z);
    pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
  };
  const onMove = (e: PointerEvent) => {
    setNdc(e);
    pointerSeen = true;
    pointerDirty = true;
    if (dragging) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 6) {
        skipIntro(); // a drag takes the camera; a plain click lets the fly-in finish
        tween = null;
        if (!walking) travel();
      }
      if (walking && !tween) {
        // Looking round with the mouse: drag to turn the head.
        yaw -= e.movementX * 0.0035;
        pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.0035));
      }
    }
    wake();
  };
  const onDown = (e: PointerEvent) => {
    dragging = true;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    canvas.style.cursor = 'grabbing';
  };
  const onCancel = () => {
    dragging = false;
    canvas.style.cursor = '';
  };
  const onUp = (e: PointerEvent) => {
    dragging = false;
    canvas.style.cursor = '';
    const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 500;
    if (!click) return;
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    // The plane, its ropes and its banner open the demo, unless a tower is in front of them.
    const planeAt = plane.pick(ray);
    if (planeAt !== null) {
      const wall = ray.intersectObjects(pickables, false)[0];
      if (!wall || wall.distance > planeAt) {
        opts.onPlane?.();
        return;
      }
    }
    if (ray.intersectObject(moon, false).length) toggleDay();
  };
  /** Double-click: fly to the place under the pointer. */
  const onDouble = (e: MouseEvent) => {
    if (!introDone || walking) return;
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    let point: Vector3 | null = hit ? hit.point.clone() : null;
    if (!point && ray.ray.direction.y < -0.01) point = ray.ray.origin.clone().addScaledVector(ray.ray.direction, -ray.ray.origin.y / ray.ray.direction.y);
    if (!point) return;
    skipIntro();
    travel();
    const toCam = camera.position.clone().sub(controls.target);
    const dist = Math.max(20, Math.min(toCam.length() * 0.55, 70));
    const tp = point.clone().add(toCam.normalize().multiplyScalar(dist));
    tp.y = Math.max(tp.y, point.y + dist * 0.35, 6);
    flyTo(tp, point, motion ? 1.7 : 0.01, 6);
  };
  const onLeave = () => {
    pointerSeen = false;
    hitTarget.fill(0);
    wake();
  };
  const onWheel = () => {
    skipIntro();
    tween = null;
    if (!walking) travel();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    // Space presses a focused button or link. Leave it to the page.
    if (k === ' ' && (e.target as HTMLElement | null)?.closest?.('button, a, input, textarea, select')) return;
    if (e.type === 'keyup') {
      keys.delete(k);
      if (k === 'shift') keys.delete('shift');
      return;
    }
    if (k === 'm') {
      toggleDay();
      return;
    }
    if (k === 'escape' && walking) {
      toggleWalk();
      return;
    }
    if (['w', 'a', 's', 'd', 'q', 'e', ' ', 'c', 'shift', '+', '=', '-', '_', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      if (k === ' ') e.preventDefault();
      skipIntro();
      tween = null;
      if (!walking) travel();
      keys.add(k);
      wake();
    }
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onCancel);
  canvas.addEventListener('webglcontextrestored', wake); // three.js rebuilds its state; the loop only has to start again
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('dblclick', onDouble);
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  controls.addEventListener('change', wake);

  function flyTo(tp: Vector3, tt: Vector3, dur: number, arc = 10, then?: () => void) {
    tween = { t: 0, dur, fp: camera.position.clone(), ft: controls.target.clone(), tp, tt, arc, then };
    controls.enabled = false;
    wake();
  }

  /** Walk the streets at eye height, or fly back up. The camera flies there and back; nobody is teleported. */
  function toggleWalk() {
    skipIntro();
    if (walking) {
      // Up and out: a high view over the same place.
      const dir = new Vector3(Math.sin(yaw) * -1, 0, -Math.cos(yaw)).normalize();
      const back = camera.position.clone().addScaledVector(dir, -46);
      back.y = 64;
      const tt = camera.position.clone().addScaledVector(dir, 40);
      tt.y = 8;
      walking = false;
      opts.onWalk?.(false);
      flyTo(back, tt, motion ? 2.6 : 0.01, 12, () => {
        controls.enabled = true;
      });
      return;
    }
    const a = Math.round(controls.target.x / PITCH - 0.5);
    const road = roadExists(a) ? a : 0;
    const x = roadCentre(road) + 4.2;
    const z = controls.target.z + 38;
    const tp = new Vector3(x, EYE, z);
    const tt = new Vector3(x - 0.4, 2.4, z - 70);
    walking = true;
    opts.onWalk?.(true);
    lookFrom(tt.clone().sub(tp).normalize());
    flyTo(tp, tt, motion ? 3.8 : 0.01, 14, () => {
      controls.enabled = false;
    });
  }

  // ── Day and night ──
  let dayTarget = 0;
  function toggleDay() {
    dayTarget = dayTarget ? 0 : 1;
    canvas.dataset.mode = dayTarget ? 'day' : 'night';
    opts.onMode?.(!!dayTarget);
    wake();
  }
  canvas.dataset.mode = 'night';

  const applyDay = (d: number) => {
    u.uDay.value = d;
    const f = u.uFogColor.value.copy(NIGHT_FOG).lerp(DAY_FOG, d);
    fog.color.setRGB(f.x, f.y, f.z, LinearSRGBColorSpace);
    u.uSkyTop.value.copy(NIGHT_TOP).lerp(DAY_TOP, d);
    hemi.color.setRGB(0.3 + 0.5 * d, 0.38 + 0.5 * d, 0.6 + 0.4 * d, LinearSRGBColorSpace);
    hemi.groundColor.setRGB(0.06 + 0.3 * d, 0.05 + 0.26 * d, 0.04 + 0.2 * d, LinearSRGBColorSpace);
    hemi.intensity = 1.6 + 0.8 * d;
    sun.color.setRGB(0.55 + 0.45 * d, 0.66 + 0.29 * d, 0.92 - 0.07 * d, LinearSRGBColorSpace);
    sun.intensity = 1.1 + 2.2 * d;
    lamps.headMaterial.emissiveIntensity = 0.9 * (1 - d);
  };
  applyDay(0);

  // The air is clear, so the city reads from above and the horizon is a line. Only the last blocks that exist fade into the sky,
  // which keeps the edge of the built city out of sight. The haze is measured from the camera, so it moves back when the camera does.
  const look = new Vector3();
  const setFog = () => {
    const d = u.uDay.value;
    // The built-in fog is one flat colour. Make it the colour of the sky at the horizon where the camera looks, glow included,
    // so far plants and trees fade into the same sky as the towers (see `skyColor` in common.ts).
    camera.getWorldDirection(look);
    look.y = 0;
    if (look.lengthSq() > 1e-6) look.normalize();
    const t = Math.max(look.dot(lightDir), 0);
    const sunGlow = 0.5 * Math.pow(t, 6);
    const sunCore = 0.25 * Math.pow(t, 40);
    const base = u.uFogColor.value;
    fog.color.setRGB(
      base.x + mix(0.05, sunGlow + sunCore, d),
      base.y + mix(0.032, sunGlow * 0.85 + sunCore * 0.9, d),
      base.z + mix(0.016, sunGlow * 0.6 + sunCore * 0.7, d),
      LinearSRGBColorSpace
    );
    const back = camera.position.distanceTo(controls.target);
    u.uFogNear.value = fog.near = 620 + back * 0.6;
    u.uFogFar.value = fog.far = 960 + back * 0.8;
  };

  // ── The loop ──
  let raf = 0;
  let last = 0;
  let t0 = -1;
  let frames = 0;
  let breathK = 0; // 0..1: how much of the slow camera breath is on
  const res = makeResolution(1); // resolution follows the machine (see resolution.ts)
  let moonVis = -1; // share of the sun or moon that is in clear sky; -1 means not measured yet
  let moonClear = 1;
  let ready = false;
  let alive = true;
  const tmp = new Vector3();
  const fwd = new Vector3();
  const want = new Vector3(); // scratch vectors: the frame loop makes no vectors
  const off = new Vector3();
  const UP = new Vector3(0, 1, 0);
  const ndcMoon = new Vector2();
  const pickables = [buildings.mesh, siteMesh.mesh];

  if (!motion) {
    u.uTime.value = 99;
    crane.update(31); // mid-lift: a panel in the air
  }

  const frame = (now: number) => {
    raf = 0;
    if (!alive) return;
    const sec = now / 1000;
    // At most about 120 frames a second. A headless or unthrottled browser would otherwise spin.
    if (last && sec - last < 1 / 125) {
      raf = requestAnimationFrame(frame);
      return;
    }
    if (t0 < 0) t0 = sec;
    const dt = Math.min(0.1, last ? sec - last : 0.016);
    last = sec;
    const run = sec - t0;
    let busy = false;

    if (motion) {
      if (!introDone) {
        u.uTime.value = run;
        const k = easeInOut(Math.min(1, run / INTRO));
        camera.position.lerpVectors(intro.pos, hero.pos, k);
        controls.target.lerpVectors(intro.target, hero.target, k);
        camera.position.y += Math.sin(k * Math.PI) * 18; // a gentle arc, not a straight line
        u.uStars.value = Math.min(1, run / 3);
        if (run > 3.2) showDecor();
        if (run >= INTRO) {
          introDone = true;
          canvas.dataset.intro = 'done';
          rising = false;
          controls.enabled = true;
        }
      } else u.uTime.value += dt;
      sim += dt;
      machines.update(sim);
      busy = true;
    }

    // A flight: eased, with an arc, so the camera swoops and does not slide.
    if (tween) {
      tween.t += dt;
      const k = easeInOut(Math.min(1, tween.t / tween.dur));
      camera.position.lerpVectors(tween.fp, tween.tp, k);
      controls.target.lerpVectors(tween.ft, tween.tt, k);
      camera.position.y += Math.sin(k * Math.PI) * tween.arc;
      if (tween.t >= tween.dur) {
        const done = tween.then;
        tween = null;
        done?.();
        if (walking) {
          tmp.copy(controls.target).sub(camera.position).normalize();
          lookFrom(tmp);
        }
      }
      busy = true;
    }

    // Keys. Orbit view: fly the camera and its target together, with speed that builds and fades.
    // Walking: move along the ground in the direction of the head, with a step.
    const shift = keys.has('shift');
    if (!tween) {
      if (walking) {
        fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        const side = tmp.set(-fwd.z, 0, fwd.x);
        want.set(0, 0, 0);
        if (keys.has('w') || keys.has('arrowup')) want.add(fwd);
        if (keys.has('s') || keys.has('arrowdown')) want.sub(fwd);
        if (keys.has('d') || keys.has('arrowright')) want.add(side);
        if (keys.has('a') || keys.has('arrowleft')) want.sub(side);
        if (want.lengthSq()) want.normalize().multiplyScalar(shift ? 13 : 5.2);
        vel.lerp(want, 1 - Math.exp(-dt * 7));
        camera.position.addScaledVector(vel, dt);
        const turn = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0);
        yaw -= turn * 1.6 * dt;
        bob += vel.length() * dt * 1.9;
        const sway = Math.min(1, vel.length() / 5);
        camera.position.y = EYE + Math.abs(Math.sin(bob)) * 0.06 * sway;
        const cp = Math.cos(pitch);
        controls.target.set(camera.position.x - Math.sin(yaw) * cp * 12, camera.position.y + Math.sin(pitch) * 12, camera.position.z - Math.cos(yaw) * cp * 12);
        if (vel.lengthSq() > 0.01 || keys.size) busy = true;
      } else if (introDone) {
        const dist = camera.position.distanceTo(controls.target);
        const top = Math.max(12, dist * 0.8) * (shift ? 2.6 : 1);
        fwd.copy(controls.target).sub(camera.position).setY(0);
        if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
        fwd.normalize();
        const side = tmp.set(-fwd.z, 0, fwd.x);
        want.set(0, 0, 0);
        if (keys.has('w')) want.add(fwd); // the arrow keys pan the orbit controls themselves
        if (keys.has('s')) want.sub(fwd);
        if (keys.has('d')) want.add(side);
        if (keys.has('a')) want.sub(side);
        if (keys.has(' ')) want.y += 0.8;
        if (keys.has('c')) want.y -= 0.8;
        if (want.lengthSq()) want.normalize().multiplyScalar(top);
        vel.lerp(want, 1 - Math.exp(-dt * (want.lengthSq() ? 3.2 : 4.5))); // builds up, and glides to a stop
        if (vel.lengthSq() > 0.0004) {
          camera.position.addScaledVector(vel, dt);
          controls.target.addScaledVector(vel, dt);
          busy = true;
        }
        const turn = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0);
        if (turn) {
          off.copy(camera.position).sub(controls.target);
          off.applyAxisAngle(UP, -turn * 1.1 * dt);
          camera.position.copy(controls.target).add(off);
          busy = true;
        }
        if (keys.has('+') || keys.has('=')) controls.dollyIn(1 + dt * 1.5);
        if (keys.has('-') || keys.has('_')) controls.dollyOut(1 + dt * 1.5);
        if (keys.has('+') || keys.has('=') || keys.has('-') || keys.has('_')) busy = true;
      }
    }
    // Going fast widens the lens a little: speed that can be felt.
    const speedFov = Math.min(1, vel.length() / 40) * 7 * (walking ? 0.4 : 1);
    fovKick += (speedFov - fovKick) * (1 - Math.exp(-dt * 6));
    if (Math.abs(camera.fov - (baseFov + fovKick)) > 0.02) {
      camera.fov = baseFov + fovKick;
      camera.updateProjectionMatrix();
    }

    if (controls.enabled) controls.update(dt);
    // The city has no edge. Keep the camera above the ground, and the target on it.
    controls.target.y = Math.max(0, Math.min(90, controls.target.y));
    if (camera.position.y < 1.2) camera.position.y = 1.2;
    // A very slow breath in the overview, so the picture is never quite dead.
    // It eases in and out, so it never starts with a jump (at the end of the fly-in, or when a key is released).
    const breathOn = motion && introDone && !walking && !tween && !keys.size;
    breathK += ((breathOn ? 1 : 0) - breathK) * (1 - Math.exp(-dt * 1.2));
    const breath = Math.sin(u.uTime.value * 0.35) * 0.18 * breathK;
    camera.position.y += breath;
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    camera.position.y -= breath;

    // Stream: when the visitor has travelled far enough, make the blocks around the new place.
    updateFocus(walking ? 0.2 : 0.45);
    // The intro builds the same window the visitor keeps, so nothing is rebuilt when the fly-in ends.
    const wc = introDone || !motion ? windowCell(focus.x, focus.z) : windowCell(heroFocus.x, heroFocus.z);
    if (wc.ci !== cell.ci || wc.cj !== cell.cj) rebuild(wc.ci, wc.cj);
    ground.position.set(camera.position.x, 0, camera.position.z);
    water.position.set(camera.position.x, -1.1, camera.position.z);
    banks.follow(camera.position.z);
    dome.position.copy(camera.position);

    // Day and night ease into each other.
    const d = u.uDay.value;
    if (Math.abs(dayTarget - d) > 0.001) {
      applyDay(motion ? d + (dayTarget - d) * Math.min(1, dt * 2.6) : dayTarget);
      busy = true;
    }
    const day = u.uDay.value;
    setFog();

    // Life: cars, people, signals, birds. More traffic by day.
    if (motion) {
      traffic.update(dt, focus.x, focus.z, sim, Math.round(mix(110, MAX_CARS, day)), movingLights.position, carFirst, introDone);
      people.update(dt, focus.x, focus.z, sim, Math.round(mix(300, MAX_PEOPLE, day)));
      signals.update(focus.x, focus.z, sim);
      birds.update(dt, u.uTime.value, controls.target.x, controls.target.z, day, camera);
    } else if (frames === 0) {
      traffic.update(0, focus.x, focus.z, sim, 110, movingLights.position, carFirst, false);
      people.update(0, focus.x, focus.z, 0, 300);
      signals.update(focus.x, focus.z, 0);
    }

    // The window under the pointer.
    if (pointerDirty && pointerSeen && !dragging && introDone && !walking) {
      pointerDirty = false;
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickables, false)[0];
      overMoon = ray.intersectObject(moon, false).length > 0;
      canvas.style.cursor = overMoon || overPlane ? 'pointer' : '';
      if (hit && hit.face && Math.abs(hit.face.normal.y) < 0.5) {
        const p = hit.point;
        if (Math.hypot(hits[0].x - p.x, hits[0].y - p.y, hits[0].z - p.z) > 0.5 || hitTarget[0] === 0) {
          for (let k = 2; k > 0; k--) {
            hits[k].copy(hits[k - 1]);
            hitTarget[k] = 0;
          }
          hits[0].set(p.x, p.y, p.z, motion ? 0 : 1);
          hitTarget[0] = 1;
        }
        canvas.dataset.hover = 'true';
      } else {
        hitTarget.fill(0);
        canvas.dataset.hover = 'false';
      }
    }
    for (let k = 0; k < 3; k++) {
      const h = hits[k];
      const next = motion ? h.w + (hitTarget[k] - h.w) * Math.min(1, dt * (hitTarget[k] ? 10 : 3)) : hitTarget[k];
      if (Math.abs(next - h.w) > 0.002) busy = true;
      h.w = next;
    }

    // Sky: stars and moon keep their direction; the light comes from the moon.
    stars.position.copy(camera.position);
    moon.position.copy(camera.position).addScaledVector(moonDir, MOON_DIST);
    moon.lookAt(camera.position);
    sun.position.copy(controls.target).addScaledVector(moonDir, 200);
    sun.target.position.copy(controls.target);
    tmp.copy(moon.position).project(camera);
    const shown = tmp.z < 1 && Math.abs(tmp.x) < 1.4 && Math.abs(tmp.y) < 1.4;
    const mx = (tmp.x * 0.5 + 0.5) * width;
    const my = (1 - (tmp.y * 0.5 + 0.5)) * height;
    const rpx = ((MOON_R / (MOON_DIST * Math.tan((camera.fov * Math.PI) / 360))) * height) / 2;
    // Is a tower in front of it? A few rays across the disc, now and then. The glow fades with the share that is clear.
    if (shown && (frames % 6 === 0 || moonVis < 0)) {
      const ox = (rpx * 0.9) / (width / 2);
      const oy = (rpx * 0.9) / (height / 2);
      let clear = 0;
      ray.far = MOON_DIST;
      for (let k = 0; k < 5; k++) {
        ndcMoon.set(tmp.x + SPOTS[k][0] * ox, tmp.y + SPOTS[k][1] * oy);
        ray.setFromCamera(ndcMoon, camera);
        if (!ray.intersectObjects(pickables, false).length) clear++;
      }
      ray.far = Infinity;
      moonClear = clear / 5;
      if (moonVis < 0) moonVis = moonClear;
    }
    moonVis += (moonClear - moonVis) * (motion ? Math.min(1, dt * 8) : 1);
    opts.onMoon?.(mx, my, rpx, shown, shown ? moonVis : 1);
    canvas.dataset.moon = shown ? `${Math.round(mx)},${Math.round(my)}` : '';

    // The plane: it starts a moment after the fly-in, flies across the clear sky, and waits before it comes again.
    if (introDone && !planeArmed) {
      planeArmed = true;
      plane.arm(motion ? 1.5 : 0, camera, !motion);
    }
    if (motion) plane.update(dt, camera, day);
    else plane.update(0, camera, day);
    const planeAtPx = plane.screen(camera, width, height);
    canvas.dataset.plane = planeAtPx ? `${Math.round(planeAtPx[0])},${Math.round(planeAtPx[1])}` : '';
    if (pointerSeen && !dragging && !walking && (!motion || frames % 3 === 0) && plane.flying) {
      ray.setFromCamera(ndc, camera);
      const over = plane.pick(ray) !== null;
      if (over !== overPlane) {
        overPlane = over;
        canvas.style.cursor = overMoon || overPlane ? 'pointer' : '';
      }
    } else if (overPlane && !plane.flying) {
      overPlane = false;
      canvas.style.cursor = overMoon ? 'pointer' : '';
    }

    // Crane lights follow the jib; the work lights follow the open floor.
    if (motion || frames === 0) {
      crane.update(motion ? dt : 0);
      const p = movingLights.position;
      p.setXYZ(0, crane.beacons[0].x, crane.beacons[0].y, crane.beacons[0].z);
      p.setXYZ(1, crane.beacons[1].x, crane.beacons[1].y, crane.beacons[1].z);
      const w = crane.workLights();
      p.setXYZ(2, w[0].x, w[0].y, w[0].z);
      p.setXYZ(3, w[1].x, w[1].y, w[1].z);
      p.needsUpdate = true;
    }

    renderer.render(scene, camera);
    frames++;
    canvas.dataset.frames = String(frames);
    canvas.dataset.walk = walking ? 'true' : 'false';
    if (!ready) {
      ready = true;
      canvas.dataset.ready = 'true';
      opts.onReady?.();
    }

    // Resolution follows the machine: fewer pixels when frames are slow, more again when there is room.
    if (motion && introDone && stepResolution(res, dt)) {
      dpr = res.dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      u.uDpr.value = dpr;
    }

    if (busy || pointerDirty) raf = requestAnimationFrame(frame);
    else last = 0; // the loop sleeps; the first frame after a sleep must not look like one long slow frame
  };

  const onVisible = () => {
    last = 0;
    res.slow = 0;
    res.fast = 0;
  };
  document.addEventListener('visibilitychange', onVisible);

  function wake() {
    if (!raf && alive) raf = requestAnimationFrame(frame);
  }
  wake();

  return {
    toggleDay,
    toggleWalk,
    dispose() {
      alive = false;
      ShaderChunk.fog_vertex = ORIGINAL_FOG_VERTEX;
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('webglcontextrestored', wake);
      document.removeEventListener('visibilitychange', onVisible);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDouble);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      const seen = new Set<unknown>();
      scene.traverse((o) => {
        const m = o as Mesh;
        for (const x of [m.geometry, ...(Array.isArray(m.material) ? m.material : [m.material])]) {
          if (x && !seen.has(x)) {
            seen.add(x);
            (x as { dispose?: () => void }).dispose?.();
          }
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
