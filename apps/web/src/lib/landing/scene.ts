/**
 * The home page scene: a living city that never ends, drawn with Three.js and no framework.
 * It is decoration. It reads no user data and makes no network request.
 *
 * - The city is made around the camera, block by block, from block coordinates. It has no edge: travel
 *   in any direction and new streets, buildings, parks, cars and people appear ahead.
 * - The camera flies in while the towers rise. Then the visitor can travel: drag to turn, scroll to zoom,
 *   W A S D to walk, Q and E to turn, or fly down to street level.
 * - The window under the pointer lights up. Other windows open and close on their own.
 * - Click the moon (or press M) and it becomes the sun: the city turns to day, with birds and heavy traffic.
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
  Vector2,
  Vector3,
  WebGLRenderer,
  type Mesh
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mulberry32 } from '@form-city/city';
import { PITCH, makeUniforms, rgb, roadCentre } from './common';
import { MAX_PARTS, makeBuildings, makeDecor, planWindow, sitePart, windowCell } from './city';
import { makeGround, makeLamps, makeLights, makePeople, makeSignals, makeTraffic, type LightSpec } from './street';
import { makeCrane } from './crane';
import { makeBirds } from './birds';
import { makeMachines } from './machines';
import { makeMoon, makeStars } from './sky';

export type SceneOptions = {
  /** No fly-in, no traffic, no twinkle: one still frame, redrawn only on input. */
  reducedMotion: boolean;
  /** The moon (or sun) on screen, in CSS pixels. `shown` is false when it is behind the camera. */
  onMoon?: (x: number, y: number, r: number, shown: boolean) => void;
  /** Night or day changed. */
  onMode?: (day: boolean) => void;
  /** The visitor moved the camera for the first time. */
  onTravel?: () => void;
  /** Called once, after the first frame is on screen. */
  onReady?: () => void;
};

export type SceneHandle = { dispose: () => void; toggleDay: () => void; goStreet: () => void };

const NIGHT_FOG = new Vector3(0.1, 0.17, 0.31); // matches the sky at the horizon, so the far edge disappears
const DAY_FOG = new Vector3(0.74, 0.82, 0.9);
const INTRO = 6.5;
const MOON_DIST = 800;
const MOON_R = MOON_DIST * Math.tan((2.8 * Math.PI) / 180);
const LAMP_R = 7; // blocks
const MAX_CARS = 800;
const MAX_PEOPLE = 560;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function startScene(canvas: HTMLCanvasElement, opts: SceneOptions): SceneHandle {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // colours below are display colours
  renderer.setClearColor(0x000000, 0);

  const motion = opts.reducedMotion ? 0 : 1;
  const u = { ...makeUniforms(motion), uStars: { value: motion ? 0 : 1 } };
  const scene = new Scene();
  const fog = new Fog(rgb(NIGHT_FOG.x, NIGHT_FOG.y, NIGHT_FOG.z), 90, 330);
  scene.fog = fog;
  const camera = new PerspectiveCamera(40, 1, 0.3, 2800);

  // Light for the plain materials: the crane, cars, people, trees, lamps and roof plant.
  const hemi = new HemisphereLight(rgb(0.3, 0.38, 0.6), rgb(0.06, 0.05, 0.04), 1.6);
  const sun = new DirectionalLight(rgb(0.55, 0.66, 0.92), 1.1);
  scene.add(hemi, sun, sun.target);

  // ── The world: everything that is rebuilt around the camera ──
  const hero = { pos: new Vector3(-6, 42, 132), target: new Vector3(20, 22, -70) };
  const intro = { pos: new Vector3(-70, 210, 190), target: new Vector3(30, 0, -110) };
  const buildings = makeBuildings(u, MAX_PARTS);
  const decor = makeDecor();
  decor.meshes.forEach((m) => (m.visible = !motion));
  const lamps = makeLamps();
  const machines = makeMachines();
  const ground = makeGround(u);
  scene.add(buildings.mesh, ...decor.meshes, ...machines.meshes, ...lamps.meshes, ground);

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
  scene.add(...traffic.meshes, ...people.meshes, signals.points, birds.mesh);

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
  const focus = new Vector3();
  const updateFocus = (t = 0.45) => {
    // Where the visitor is looking, not only where the camera stands.
    focus.copy(camera.position).lerp(controls.target, t);
  };
  const rebuild = (ci: number, cj: number) => {
    cell = { ci, cj };
    const w = planWindow(ci, cj, rising, { x: 10, z: -60 }, { x: hero.pos.x, z: hero.pos.z });
    buildings.fill(w.parts);
    decor.fill(w);
    machines.fill(w.sites);
    machines.update(sim);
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

  // ── Camera: hero view, fly-in, travel ──
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !!motion;
  controls.dampingFactor = 0.07;
  controls.minDistance = 4;
  controls.maxDistance = 340;
  controls.maxPolarAngle = 1.5;
  controls.rotateSpeed = 0.5;
  controls.zoomSpeed = 0.8;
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
    dpr = Math.max(1, Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (width * height))));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    portrait = Math.max(0, 1.2 - aspect);
    camera.fov = 40 + 22 * Math.min(portrait, 0.9);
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
  let dragging = false;
  let down = { x: 0, y: 0, t: 0 };
  let travelled = false;
  const keys = new Set<string>();
  const hits = u.uHits.value;
  const hitTarget = [0, 0, 0];
  let tween: { t: number; dur: number; fp: Vector3; ft: Vector3; tp: Vector3; tt: Vector3 } | null = null;

  const showDecor = () => decor.meshes.forEach((m) => (m.visible = true));
  const skipIntro = () => {
    if (introDone) return;
    introDone = true;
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
  const setNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const onMove = (e: PointerEvent) => {
    setNdc(e);
    pointerSeen = true;
    pointerDirty = true;
    if (dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
      skipIntro(); // a drag takes the camera; a plain click lets the fly-in finish
      tween = null;
      travel();
    }
    wake();
  };
  const onDown = (e: PointerEvent) => {
    dragging = true;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    canvas.style.cursor = 'grabbing';
  };
  const onUp = (e: PointerEvent) => {
    dragging = false;
    canvas.style.cursor = '';
    const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 500;
    if (!click) return;
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(moon, false).length) toggleDay();
  };
  const onLeave = () => {
    pointerSeen = false;
    hitTarget.fill(0);
    wake();
  };
  const onWheel = () => {
    skipIntro();
    tween = null;
    travel();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.type === 'keyup') {
      keys.delete(k);
      return;
    }
    if (k === 'm') {
      toggleDay();
      return;
    }
    if (['w', 'a', 's', 'd', 'q', 'e', '+', '=', '-', '_', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      skipIntro();
      tween = null;
      travel();
      keys.add(k);
      wake();
    }
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  controls.addEventListener('change', wake);

  /** Fly down to a sidewalk and look along the avenue: people, cars and shop fronts at eye height. */
  function goStreet() {
    skipIntro();
    travel();
    const a = Math.round(controls.target.x / PITCH - 0.5);
    const x = roadCentre(a) + 4.2;
    const z = controls.target.z + 38;
    tween = {
      t: 0,
      dur: motion ? 3.8 : 0.01,
      fp: camera.position.clone(),
      ft: controls.target.clone(),
      tp: new Vector3(x, 1.7, z),
      tt: new Vector3(x - 0.5, 2.6, z - 70)
    };
    controls.enabled = false;
    wake();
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
    hemi.color.setRGB(0.3 + 0.5 * d, 0.38 + 0.5 * d, 0.6 + 0.4 * d, LinearSRGBColorSpace);
    hemi.groundColor.setRGB(0.06 + 0.3 * d, 0.05 + 0.26 * d, 0.04 + 0.2 * d, LinearSRGBColorSpace);
    hemi.intensity = 1.6 + 0.8 * d;
    sun.color.setRGB(0.55 + 0.45 * d, 0.66 + 0.29 * d, 0.92 - 0.07 * d, LinearSRGBColorSpace);
    sun.intensity = 1.1 + 2.2 * d;
    lamps.headMaterial.emissiveIntensity = 0.9 * (1 - d);
  };
  applyDay(0);

  // Haze is measured from the camera, so it must grow when the camera backs away. Zoomed out, the city stays clear.
  // It is capped so the haze always ends inside the blocks that exist.
  const setFog = () => {
    const d = u.uDay.value;
    const back = camera.position.distanceTo(controls.target);
    u.uFogNear.value = fog.near = 90 + 120 * d + back * 1.1;
    u.uFogFar.value = fog.far = Math.min(330 + 330 * d + back * 1.3, 640 + 60 * d);
  };

  // ── The loop ──
  let raf = 0;
  let last = 0;
  let t0 = -1;
  let frames = 0;
  let slow = 0;
  let ready = false;
  let alive = true;
  const tmp = new Vector3();
  const fwd = new Vector3();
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
          rising = false;
          controls.enabled = true;
        }
      } else u.uTime.value += dt;
      sim += dt;
      machines.update(sim);
      busy = true;
    }

    // Guided flight to street level.
    if (tween) {
      tween.t += dt;
      const k = easeInOut(Math.min(1, tween.t / tween.dur));
      camera.position.lerpVectors(tween.fp, tween.tp, k);
      controls.target.lerpVectors(tween.ft, tween.tt, k);
      camera.position.y += Math.sin(k * Math.PI) * 14;
      if (tween.t >= tween.dur) {
        tween = null;
        controls.enabled = true;
      }
      busy = true;
    }

    // Keys: walk and turn. Speed grows with the distance to the target, so far views move faster.
    if (keys.size) {
      const dist = camera.position.distanceTo(controls.target);
      const v = Math.max(10, dist * 0.7) * dt;
      fwd.copy(controls.target).sub(camera.position).setY(0).normalize();
      const side = tmp.set(-fwd.z, 0, fwd.x);
      const move = new Vector3();
      if (keys.has('w')) move.add(fwd);
      if (keys.has('s')) move.sub(fwd);
      if (keys.has('d')) move.add(side);
      if (keys.has('a')) move.sub(side);
      if (move.lengthSq()) {
        move.normalize().multiplyScalar(v);
        camera.position.add(move);
        controls.target.add(move);
      }
      const turn = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0);
      if (turn) {
        const off = camera.position.clone().sub(controls.target);
        off.applyAxisAngle(new Vector3(0, 1, 0), -turn * 1.1 * dt);
        camera.position.copy(controls.target).add(off);
      }
      if (keys.has('+') || keys.has('=')) controls.dollyIn(1 + dt * 1.5);
      if (keys.has('-') || keys.has('_')) controls.dollyOut(1 + dt * 1.5);
      busy = true;
    }
    controls.update(dt);
    // The city has no edge. Only keep the camera above the ground.
    controls.target.y = Math.max(0, Math.min(80, controls.target.y));
    if (camera.position.y < 1.2) camera.position.y = 1.2;
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();

    // Stream: when the visitor has travelled far enough, make the blocks around the new place.
    updateFocus();
    const want = introDone || !motion ? windowCell(focus.x, focus.z) : windowCell(hero.pos.x, hero.pos.z);
    if (want.ci !== cell.ci || want.cj !== cell.cj) rebuild(want.ci, want.cj);
    ground.position.set(camera.position.x, 0, camera.position.z);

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
      birds.update(dt, u.uTime.value, controls.target.x, controls.target.z, day);
    } else if (frames === 0) {
      traffic.update(0, focus.x, focus.z, sim, 110, movingLights.position, carFirst, false);
      people.update(0, focus.x, focus.z, 0, 300);
      signals.update(focus.x, focus.z, 0);
    }

    // The window under the pointer.
    if (pointerDirty && pointerSeen && !dragging && introDone) {
      pointerDirty = false;
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickables, false)[0];
      const overMoon = ray.intersectObject(moon, false).length > 0;
      canvas.style.cursor = overMoon ? 'pointer' : '';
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
    opts.onMoon?.(mx, my, rpx, shown);
    canvas.dataset.moon = shown ? `${Math.round(mx)},${Math.round(my)}` : '';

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
    if (!ready) {
      ready = true;
      canvas.dataset.ready = 'true';
      opts.onReady?.();
    }

    // A slow machine draws fewer pixels.
    if (motion && dt > 0.034) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 50 && dpr > 1) {
      slow = 0;
      dpr = Math.max(1, dpr * 0.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      u.uDpr.value = dpr;
    }

    if (busy || pointerDirty) raf = requestAnimationFrame(frame);
  };

  function wake() {
    if (!raf && alive) raf = requestAnimationFrame(frame);
  }
  wake();

  return {
    toggleDay,
    goStreet,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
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
