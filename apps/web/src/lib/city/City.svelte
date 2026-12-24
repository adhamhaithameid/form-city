<script lang="ts" module>
  export interface Hover {
    questionId: string;
    optionId: string;
    /** Set for a person: how many responses the figure stands for. */
    person?: number;
    x: number;
    y: number;
  }
</script>

<script lang="ts">
  import { direction } from '../i18n/i18n.svelte';
  import { T, useTask, useThrelte } from '@threlte/core';
  import { onMount, untrack } from 'svelte';
  import { OrbitControls, interactivity } from '@threlte/extras';
  import { BackSide, BoxGeometry, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, Vector2, Vector3, type PerspectiveCamera } from 'three';
  import type { CitySpec } from '@form-city/city';
  import type { OrbitControls as Controls } from 'three/addons/controls/OrbitControls.js';
  import { selectBuilding, type Selection } from '../explorer/explorer';
  import { makeBatch } from '../world/batch';
  import type { ModelName } from '../world/catalog';
  import { makePeople, POSE, randomLook } from '../world/people';
  import { INNER, LOT, PODIUM_H, boxesOf } from './boxes';
  import { createOrbit } from './camera/orbit';
  import { FOV, contentBox, eyeOf, fitFrame, flyover, focusFrame, frameOf, lookOf, topFrame, type Look } from './camera/frame';
  import { MODES, clearBehind, look, move, startBody, viewAngle, type Body, type Place, type Solid } from './camera/explore';
  import { createInput, type Settings, type Stick } from './camera/input';
  import type { ExploreId, ModeId } from './camera/types';
  import { planCrowd } from './crowd';
  import { dressCity, type InfoOf } from './dress';
  import { buildInside, planInside } from './interior';
  import { isWeak } from './renderer';
  import { createFrames, framesOf } from './frames';
  import { LEVELS, PLAIN_LEVEL, calmPixels, calmStep, measure, pickLevel, startCalm, startQuality, stillPixels } from './quality';
  import { makePost, type Post } from '../world/post';
  import { makeAnswers, makeStage } from './stage';
  import { makeField } from './solids';
  import { makeTerrain } from './terrain';
  import { WORLD } from './wilds';
  import { WHEELS } from '../world/models/vehicles';
  import type { Placed } from '../world/batch';
  import type { Player } from '../sound/player';
  import type { Source } from '../sound/scape';
  import type { Weather } from '../world/weather';
  import { raising } from './works';
  import { BUILT, planWorld, type Density } from './world';
  import { FOOT_BRIDGE } from './outskirts';

  let {
    city,
    full,
    title,
    phase,
    infoOf,
    titleOf,
    answeredOf,
    allAnswers,
    selection,
    highlight,
    mode,
    view = 'city',
    inside,
    alive,
    weather = 'clear',
    print = false,
    graphics = 'auto',
    settings,
    density = 'normal',
    crowdSize = 'normal',
    numbers = true,
    opening = 0,
    sound,
    onselect,
    onhover,
    onready,
    onprogress,
    onshown,
    before = null,
    onplace,
    onstick
  }: {
    city: CitySpec;
    /** The city with every response. Different from `city` only during a replay. */
    full: CitySpec;
    title: string;
    /** 0 day, 1 night. */
    phase: number;
    infoOf: InfoOf;
    titleOf: (questionId: string) => string;
    answeredOf: (questionId: string) => { answered: number; responses: number };
    /** Answers in the full city, also during a replay. */
    allAnswers: number;
    selection: Selection;
    /** The answer that the pointer is on, here or in the detail sheet. */
    highlight: { questionId: string; optionId: string } | null;
    mode: ModeId;
    /** The fixed view of the overview camera. */
    view?: 'city' | 'top';
    /** The question whose building you are in. */
    inside: string | null;
    /** The city moves: people walk and cars drive. */
    alive: boolean;
    weather?: Weather;
    /** For paper: white ground, clear colours, no shadows, no sky. */
    print?: boolean;
    /** Soft shade, light rays, reflections, and glow. "auto" stops them on a computer that is too slow. */
    graphics?: 'auto' | 'full' | 'simple';
    settings: Settings;
    density?: Density;
    crowdSize?: Density;
    numbers?: boolean;
    /** Raise this number to play the opening. */
    opening?: number;
    /** Plays the city. It gets the place of the ear and everything that makes noise. */
    sound?: Player;
    onselect: (s: Selection) => void;
    onhover: (h: Hover | null) => void;
    /** Tells the page how many responses one person stands for. */
    onready?: (info: { perPerson: number; people: number }) => void;
    /** How much of the city is ready to draw, from 0 to 1. */
    onprogress?: (part: number) => void;
    /** The first whole picture is on the canvas. */
    onshown?: () => void;
    /** The share of each answer in an older survey, for the lines in the city. */
    before?: ((questionId: string, optionId: string) => number | undefined) | null;
    /** The place of the player, a few times each second. */
    onplace?: (p: { x: number; z: number; yaw: number; near: string | null }) => void;
    /** The thumb on the stick of a touch screen, or null. */
    onstick?: (s: Stick | null) => void;
  } = $props();

  const { size, invalidate, renderer, scene, dpr, autoRender, renderStage } = useThrelte();
  interactivity({ filter: (hits) => (mode === 'orbit' && !inside ? hits.slice(0, 1) : []) });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // a still city draws its shadows once
  const redraw = () => {
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  };

  let controls = $state<Controls>();
  let camera = $state<PerspectiveCamera>();
  let reduced = $state(false);
  onMount(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    reduced = q.matches;
    const follow = (e: MediaQueryListEvent) => (reduced = e.matches);
    q.addEventListener('change', follow);
    return () => q.removeEventListener('change', follow);
  });

  const small = $derived($size.width < 768);
  // The side panel is 20rem wide with a 1rem margin on wide screens. Below that it sits at the bottom.
  const inset = $derived(!small && selection.questionId ? (direction() === 'rtl' ? -336 : 336) / $size.width : 0);
  const cover = $derived(small ? { top: 0.1, bottom: selection.districtId ? 0.44 : 0.12 } : { top: 0.085, bottom: 0.08 });
  const aspect = $derived($size.width > 0 && $size.height > 0 ? $size.width / $size.height : 16 / 9);
  const goal = $derived(view === 'top' ? topFrame(city, aspect, cover) : focusFrame(city, selection, aspect, inset, cover));
  const whole = $derived(fitFrame(city, aspect, 0));
  const start = untrack(() => eyeOf(goal)); // first frame only; later moves are animated

  // ── The surroundings: built once for a layout. A replay step or a selection changes only the answers. ──
  const layout = $derived(JSON.stringify([city.bounds, city.buildings.map((b) => [b.x, b.z]), title]));
  const weak = isWeak();
  const isSmall = untrack(() => small) || weak;
  const trees = $derived(weak && density === 'normal' ? 'low' : density);
  const SOME: Record<Density, number> = { off: 0, low: 0.45, normal: 1 };
  const stage = $derived.by(() => {
    void layout;
    return untrack(() => {
      const world = planWorld(city, trees, weather === 'autumn');
      const loops = city.buildings.map((b) => ({ x: b.x * LOT, z: b.z * LOT, i: b.x, j: b.z }));
      return { ...makeStage(world, { reach: whole.distance, size: city.bounds, small: isSmall, weak, title, loops, trees: SOME[trees] }, renderer, scene), world };
    });
  });
  $effect(() => {
    const s = stage;
    return () => s.dispose();
  });
  $effect(() => {
    stage.setProps(planWorld(untrack(() => city), trees, weather === 'autumn').props, SOME[trees], weather === 'autumn');
    seen.setX(1e9);
    redraw();
  });
  $effect(() => {
    stage.setWeather(weather);
    redraw();
  });
  $effect(() => {
    stage.setPrint(print);
    redraw();
  });
  $effect(() => {
    stage.setPlane(!reduced);
    redraw();
  });
  $effect(() => {
    stage.setDay(1 - phase);
    redraw();
  });

  // ── The answers ──
  const PEOPLE = weak ? 90 : isSmall ? 220 : 700;
  const capacity = $derived(city.buildings.reduce((n, b) => n + 1 + b.units.length * 6, 1)); // a site, and up to 6 steps of a tower
  const answers = $derived(makeAnswers(stage, capacity, PEOPLE));
  $effect(() => {
    const a = answers;
    return () => a.dispose();
  });
  const boxes = $derived(boxesOf(city, selection));
  const building = $derived(city !== full);
  $effect(() => {
    answers.fill(boxes, infoOf, riseAt);
    redraw();
  });
  $effect(() => {
    const { props, labels } = dressed(city);
    answers.dress(props, labels);
    seen.setX(1e9);
    redraw();
    // The signs use the page font. Draw them again when it has loaded.
    if (document.fonts.status !== 'loaded') void document.fonts.ready.then(() => { answers.dress(props, labels); redraw(); });
  });
  const dressed = (c: CitySpec) => dressCity(c, selection, infoOf, titleOf, { numbers, full: building ? full : undefined, autumn: weather === 'autumn' });
  const crowd = $derived(planCrowd(city, (q, o) => infoOf(q, o)?.count ?? 0, crowdSize === 'off' ? 0 : crowdSize === 'low' ? PEOPLE * 0.35 : PEOPLE, allAnswers));
  $effect(() => {
    const sel = selection;
    answers.setCrowd(crowd, (q) => (sel.questionId ? q !== sel.questionId : sel.districtId ? !city.buildings.some((b) => b.questionId === q && b.districtId === sel.districtId) : false), untrack(() => time));
    onready?.({ perPerson: crowd.k, people: crowd.people.length });
    redraw();
  });

  // The opening: buildings rise, one district after the other.
  let rising = -1;
  const RISE = 3.4;
  const STAGGER = 0.7;
  function riseAt(districtId: string) {
    if (rising < 0) return 1;
    const i = city.districts.findIndex((d) => d.id === districtId);
    const t = Math.min(1, Math.max(0, (rising - i * STAGGER) / RISE));
    return 1 - (1 - t) ** 1.6;
  }
  const showDressing = (on: boolean) => {
    answers.root.visible = on;
    answers.near.visible = answers.mid.visible = answers.far.visible = on;
  };
  function finishOpening() {
    if (rising < 0) return;
    rising = -1;
    answers.fill(boxes, infoOf, riseAt);
    answers.raise([]);
    showDressing(true);
    redraw();
  }
  $effect(() => {
    if (opening === 0 || weak || untrack(() => reduced)) return;
    rising = 0;
    untrack(() => { answers.fill(boxes, infoOf, riseAt); showDressing(false); });
    invalidate();
  });

  // ── What the pointer is on, and what is open ──
  const outline = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ side: BackSide }));
  const plinth = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  outline.visible = plinth.visible = false;
  $effect(() => {
    const h = highlight;
    const hit = h ? boxes.filter((b) => b.part === 'body' && b.questionId === h.questionId && b.optionId === h.optionId) : [];
    outline.visible = hit.length > 0;
    if (hit.length) {
      const top = Math.max(...hit.map((b) => b.position[1] + b.scale[1] / 2));
      const w = Math.max(...hit.map((b) => b.scale[0]));
      outline.position.set(hit[0]!.position[0], top / 2, hit[0]!.position[2]);
      outline.scale.set(w + 0.34, top + 0.34, w + 0.34);
    }
    const open = city.buildings.find((b) => b.questionId === selection.questionId);
    plinth.visible = !!open && mode === 'orbit';
    if (open) {
      plinth.position.set(open.x * LOT, PODIUM_H * 0.45, open.z * LOT);
      plinth.scale.set(INNER + 0.5, PODIUM_H * 0.9, INNER + 0.5);
    }
    (outline.material as MeshBasicMaterial).color.set(phase > 0.5 ? '#ffe2a8' : '#ffffff');
    (plinth.material as MeshBasicMaterial).color.set(phase > 0.5 ? '#ffd58a' : '#ffffff');
    invalidate();
  });

  // ── The older survey: thin lines at the height that each answer had. The floors never change for it. ──
  const frames = createFrames();
  $effect(() => {
    frames.fill(before ? framesOf(city, before, selection) : [], !selection.questionId);
    redraw();
  });
  $effect(() => {
    frames.setNight(phase > 0.5);
    invalidate();
  });
  onMount(() => () => frames.dispose());

  // ── The overview camera ──
  const NEAREST = 5;
  const FARTHEST = 1.7; // times the distance that shows the whole city
  const orbit = createOrbit();
  let placed = false;
  $effect(() => {
    if (!camera || !controls) return;
    orbit.enter({ camera, controls });
    // Any input stops a flight, so the camera never fights the hand.
    const stop = () => { orbit.stop(); finishOpening(); };
    controls.addEventListener('start', stop);
    const c = controls;
    if (!placed) orbit.place(untrack(() => goal));
    else {
      // Back from a walk: look where the walk looked, then fly out.
      c.target.copy(camera.getWorldDirection(new Vector3()).multiplyScalar(20).add(camera.position));
      orbit.flyTo(untrack(() => goal));
    }
    placed = true;
    invalidate();
    return () => {
      c.removeEventListener('start', stop);
      orbit.exit();
    };
  });
  // Each later change of goal starts a flight.
  $effect(() => {
    const g = goal;
    if (!placed || mode !== 'orbit') return;
    orbit.flyTo(g);
    invalidate();
  });
  /** For the page: back to the start view, a zoom step, a turn, and a flight to a point. */
  export const resetView = () => { orbit.flyTo(goal); invalidate(); };
  /** For a shared file: where the hand put the camera, and back to such a place. */
  export const lookNow = (): Look | undefined => { const now = mode === 'orbit' ? orbit.current() : undefined; return now && lookOf(now, goal); };
  export const lookAgain = (l: Look) => { orbit.flyTo(frameOf(l, goal)); invalidate(); };
  export const zoom = (k: number) => { orbit.dolly(k); invalidate(); };
  export const turn = (a: number) => { orbit.turn(a); invalidate(); };
  export const heading = () => (camera ? Math.atan2(camera.matrixWorld.elements[8]!, camera.matrixWorld.elements[10]!) : 0);
  export const snapshot = (scale: number): HTMLCanvasElement => {
    const r = renderer.getPixelRatio();
    renderer.setPixelRatio(scale);
    draw();
    const copy = document.createElement('canvas');
    copy.width = renderer.domElement.width;
    copy.height = renderer.domElement.height;
    copy.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(r);
    invalidate();
    return copy;
  };

  /**
   * A picture of what is open, in any size, with nothing of the page in the way. The view of the person does not move.
   * `safe` is the city that everybody may see. The people go away: they stand at the answers that are hidden.
   */
  export const portrait = (width: number, height: number, safe: CitySpec, signs: boolean): HTMLCanvasElement | null => {
    const cam = camera;
    if (!cam) return null;
    const size = renderer.getSize(new Vector2());
    const ratio = renderer.getPixelRatio();
    const [position, turned, wide, open] = [cam.position.clone(), cam.quaternion.clone(), cam.aspect, cam.fov];
    const f = focusFrame(city, selection, width / height, 0, { top: 0.02, bottom: 0.04 });
    const shown = [outline, frames.mesh, answers.near, answers.mid, answers.far].map((m) => [m, m.visible] as const);
    for (const [m] of shown) m.visible = false;
    answers.fill(boxesOf(safe, selection), infoOf, riseAt);
    const forAll = dressed(safe);
    answers.dress(forAll.props, signs ? forAll.labels : forAll.labels.filter((l) => !l.facing)); // a sign on a roof has the exact answer
    cam.position.set(...eyeOf(f));
    cam.lookAt(...f.target);
    Object.assign(cam, { aspect: width / height, fov: FOV });
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    stage.sky.position.copy(cam.position);
    stage.aim(f.target[0], f.target[2], f.distance * 0.95);
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    draw();
    const copy = Object.assign(document.createElement('canvas'), { width, height });
    copy.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.x, size.y, false);
    cam.position.copy(position);
    cam.quaternion.copy(turned);
    Object.assign(cam, { aspect: wide, fov: open });
    cam.updateProjectionMatrix();
    for (const [m, v] of shown) m.visible = v;
    answers.fill(boxes, infoOf, riseAt);
    const own = dressed(city);
    answers.dress(own.props, own.labels);
    redraw();
    return copy;
  };

  /** Put the camera at its goal at once: for a picture that cannot wait for a flight. */
  export const settle = () => { orbit.place(goal); };

  /** Fly once round the city for a film. `onstart` gets the canvas at the first frame. */
  let film = $state.raw<{ t: number; seconds: number; tall: number; end: () => void } | null>(null);
  export const flyRound = (seconds: number, onstart: (c: HTMLCanvasElement) => void) =>
    new Promise<void>((end) => {
      orbit.stop();
      film = { t: 0, seconds, tall: contentBox(city).max[1], end };
      onstart(renderer.domElement);
      invalidate();
    });

  // ── Moving through the city ──
  const body: Body = startBody(0, 0, 0, 0);
  const input = createInput(() => settings, (dx, dy) => { look(body, dx, dy); invalidate(); }, (s) => onstick?.(s), () => invalidate());
  export const setUp = (v: number) => input.setUp(v);
  let third = $state(false);
  export const toggleThird = () => { third = !third; invalidate(); };
  /** Go to the front of a building at once: the map and the search use it. */
  export function travel(questionId: string) {
    const b = city.buildings.find((x) => x.questionId === questionId);
    if (!b) return;
    Object.assign(body, startBody(b.x * LOT + 5.4, Math.max(body.y, 0.72), b.z * LOT + INNER / 2 - 0.9, 0.2));
    invalidate();
  }

  const CRAFT: Partial<Record<ExploreId, ModelName>> = { car: 'car.sedan', bird: 'bird' };
  /** What you see of your own car when you look out of it. */
  const COCKPIT: Partial<Record<ExploreId, ModelName>> = { car: 'cockpit.car' };
  /** Your car: a body that leans in a bend and dips when you brake, and four wheels that turn. The front ones steer. */
  function carParts(b: Body, y: number): Placed[] {
    const ry = b.yaw + Math.PI;
    const [c, n] = [Math.cos(ry), Math.sin(ry)];
    const tint: Placed['tint'] = [0.88, 0.42, 0.3];
    return [
      { model: 'car.body', x: b.x, y, z: b.z, ry, rz: b.roll, rx: -b.push * 0.035, tint },
      ...[1, -1].flatMap((side) => [1, -1].map((end): Placed => {
        const [x, z] = [side * WHEELS.side, end * WHEELS.axle];
        // The wheels of the left side are turned round, so their rims look outside. Then they roll the other way.
        return { model: 'car.wheel', x: b.x + x * c + z * n, y: y + WHEELS.r, z: b.z - x * n + z * c, ry: ry + (side < 0 ? Math.PI : 0) - (end > 0 ? b.steer * 0.5 : 0), rx: (side * b.rolled) / WHEELS.r };
      }))
    ];
  }
  const craft = $derived(makeBatch(stage.material, true));
  const avatar = $derived(makePeople(stage.uniforms, 1));
  $effect(() => {
    const [c, a] = [craft, avatar];
    a.dress(0, { ...randomLook(() => 0.31), top: 7, legs: 18 });
    return () => { c.dispose(); a.mesh.dispose(); };
  });

  const walls = $derived(makeField(boxesOf(city).filter((b) => b.part === 'body' && b.scale[1] > 0.5).map((b) => ({ x0: b.position[0] - b.scale[0] / 2, x1: b.position[0] + b.scale[0] / 2, z0: b.position[2] - b.scale[2] / 2, z1: b.position[2] + b.scale[2] / 2, h: b.position[1] + b.scale[1] / 2 }))));
  /** Everything solid near a place. The same answer serves all the small steps of one picture. */
  let found: { x: number; z: number; at: number; list: readonly Solid[] } | null = null;
  function solidsNear(x: number, z: number): readonly Solid[] {
    const [i, j] = [Math.round(x), Math.round(z)];
    if (found?.x !== i || found.z !== j || found.at !== time) found = { x: i, z: j, at: time, list: [...walls(x, z), ...stage.solidsNear(x, z), ...answers.solidsNear(x, z)] };
    return found.list;
  }
  const onSquare = (x: number, z: number) => stage.world.map.at(Math.round(x / LOT), Math.round(z / LOT)) === BUILT && Math.max(Math.abs(x - Math.round(x / LOT) * LOT), Math.abs(z - Math.round(z / LOT) * LOT)) < INNER / 2;
  const outside = $derived.by<Place>(() => {
    const land = makeTerrain(stage.world.land, FOOT_BRIDGE, stage.core, stage.lakes);
    return {
      near: solidsNear,
      built: (i, j) => stage.world.map.at(i, j) === BUILT,
      groundAt: (x, z) => (onSquare(x, z) ? PODIUM_H : land.height(x, z)),
      closed: (x, z, car) => land.wet(x, z) || (car && onSquare(x, z)),
      paved: land.paved,
      bounds: { x0: -WORLD, x1: WORLD, z0: -WORLD, z1: WORLD }
    };
  });

  const room = $derived.by(() => {
    const id = inside;
    if (!id) return null;
    return untrack(() => {
      const b = full.buildings.find((x) => x.questionId === id);
      const colors = new Map(boxesOf(full).filter((x) => x.questionId === id).map((x) => [x.optionId, x.color]));
      const list = (b?.units ?? []).flatMap((x) => { const i = infoOf(id, x.optionId); return i ? [{ optionId: x.optionId, label: i.label, count: i.count, share: i.share, color: colors.get(x.optionId) ?? '#999999' }] : []; });
      const plan = planInside({ title: titleOf(id), ...answeredOf(id) }, list);
      return { plan, ...buildInside(plan, b?.seed ?? 1) };
    });
  });
  $effect(() => {
    const r = room;
    return () => r?.dispose();
  });

  let last: { x: number; y: number; z: number; yaw: number } | null = null; // the street, while you are inside
  $effect(() => {
    const m = mode;
    if (!camera) return;
    if (m === 'orbit') {
      input.attach(renderer.domElement, true);
      return () => input.detach();
    }
    const cam = camera;
    return untrack(() => {
      const from = cam.position;
      const spec = MODES[m];
      const b = city.buildings.find((x) => x.questionId === selection.questionId) ?? city.buildings.find((x) => x.districtId === selection.districtId) ?? city.buildings[0];
      const [cx, cz] = b ? [b.x * LOT, b.z * LOT] : [0, 0];
      if (m === 'bird') Object.assign(body, startBody(from.x, Math.min(60, Math.max(14, from.y)), from.z, cam.rotation.y || 0), { pitch: from.y > 30 ? -0.35 : -0.12 });
      else if (m === 'car') Object.assign(body, startBody(cx, spec.eye!, cz + LOT / 2 - 1.6, Math.PI / 2), { pitch: -0.1 });
      else Object.assign(body, startBody(cx + 5.4, spec.eye!, cz + INNER / 2 - 0.9, 0.2));
      if (m === 'bird') {
        const d = cam.getWorldDirection(new Vector3());
        body.yaw = Math.atan2(-d.x, -d.z);
      }
      third = m !== 'walk';
      cam.near = 0.05;
      input.attach(renderer.domElement);
      invalidate();
      return () => {
        input.detach();
        cam.near = 1;
        cam.fov = FOV;
        cam.rotation.set(0, 0, 0, 'XYZ');
        cam.updateProjectionMatrix();
        last = null;
      };
    });
  });
  $effect(() => {
    // Rooms have their own lamps. Little of the sky reaches them.
    if (room) scene.environmentIntensity = 0.32;
    else stage.setDay(1 - phase);
    redraw();
  });
  $effect(() => {
    if (inside && room) {
      last ??= { ...body };
      const s = room.plan.start;
      Object.assign(body, startBody(s.x, 0.72, s.z, s.yaw));
    } else if (!inside && last) {
      Object.assign(body, last);
      last = null;
    }
    invalidate();
  });

  // ── One loop. It asks for a frame only while something moves. ──
  const quality = startQuality(weak ? LEVELS.length - 1 : isSmall ? 2 : 1);
  const fullPixels = Math.min(devicePixelRatio, isSmall ? 1.75 : 2);
  let pixels = 1;
  let shot = 0;
  let changed = 0; // when the view became another one
  $effect(() => {
    void [mode, inside];
    changed = performance.now();
  });
  let flowing = false; // was the last frame also part of a movement?
  let clock = 0; // Threlte gives at most 0.1 s as `delta`, which hides very slow frames
  /** A moving picture may have fewer pixels. A still one has all of them, or almost all on a very slow computer. */
  const setPixels = (k: number) => {
    if (k === pixels) return;
    pixels = k;
    dpr.set(fullPixels * k);
  };
  setPixels(stillPixels(quality));
  let calmShare = 1; // the pixels of a calm city, found by `prepare`
  const calm = startCalm();

  // ── The picture: plain, or with the passes of post.ts. ──
  let post: Post | null = null;
  let tooSlow = $state(isSmall); // "auto" gave up, for this visit
  const rich = $derived(!weak && !print && graphics !== 'simple' && (graphics === 'full' || !tooSlow));
  function draw(simple = !rich) {
    if (!camera) return;
    if (weak) return renderer.render(scene, camera);
    post ??= makePost(renderer);
    post.render(scene, camera, room ? room.uniforms : stage.uniforms, room ? null : stage.sun, simple);
  }
  /**
   * Before anybody sees the city: build the shaders, wait for the font of the signs, and find the level that this computer
   * can draw. The page shows its loader. So the first picture is whole and sharp, and nothing changes after it.
   */
  let prepared = false;
  onMount(() => {
    let gone = false;
    const soon = (ms: number) => new Promise((r) => setTimeout(r, ms));
    async function prepare() {
      while (!camera && !gone) await soon(16); // the camera can come a moment later
      if (gone) return;
      onprogress?.(0.3);
      await soon(0); // the page draws its number
      if (!weak) {
        post ??= makePost(renderer);
        // A driver that never answers must not hide the city for ever.
        await Promise.race([Promise.all([post.warm(scene, camera!, stage.uniforms), document.fonts.ready]), soon(9000)]);
      }
      if (gone) return;
      onprogress?.(0.75);
      await soon(0);
      stage.roam(0, 0);
      solidsNear(0, 0); // reads every model once: not in the first second of a walk
      if (!weak) findLevel();
      show();
    }
    function findLevel() {
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const time = (share: number, simple: boolean) => {
        renderer.setPixelRatio(fullPixels * share);
        const once = () => { renderer.shadowMap.needsUpdate = true; draw(simple); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }; // reading waits for the card
        once(); // new sizes take time once
        const from = performance.now();
        once();
        once();
        return (performance.now() - from) / 2;
      };
      calmShare = calmPixels(time(1, !rich));
      quality.level = pickLevel(time, quality.level);
      if (quality.level >= PLAIN_LEVEL) tooSlow = true;
      renderer.setPixelRatio(fullPixels * pixels);
    }
    function show() {
      if (prepared || gone) return;
      prepared = true;
      redraw();
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!gone) { onprogress?.(1); onshown?.(); } }));
    }
    // Whatever goes wrong here, the city shows. It then finds its level while it moves.
    void prepare().catch(show);
    const late = setTimeout(show, 15000);
    return () => { gone = true; clearTimeout(late); };
  });
  autoRender.set(false);
  useTask(() => { if (prepared) draw(); }, { stage: renderStage, autoInvalidate: false });
  $effect(() => {
    void rich;
    redraw();
  });
  onMount(() => () => post?.dispose());
  const lastView = new Matrix4();
  let still = 0; // seconds since the camera moved
  let time = 0;
  let told = 0;
  const seen = new Vector3(1e9, 0, 0);
  useTask(
    (delta) => {
      const now = performance.now();
      hear(now);
      const real = (now - clock) / 1000;
      clock = now;
      if (!camera || !prepared) return;
      const dt = Math.min(delta, 0.1);
      let busy = false;
      let shadows = false;
      if (rising >= 0) {
        rising += dt;
        if (rising > RISE + STAGGER * city.districts.length || quality.level === LEVELS.length - 1) finishOpening();
        else { answers.fill(boxes, infoOf, riseAt); answers.raise(raising(boxes, riseAt, rising)); renderer.shadowMap.needsUpdate = true; busy = true; }
      }
      if (film) {
        // The film uses the real clock, so a slow computer gives the same path with fewer pictures.
        film.t = Math.min(1, film.t + Math.min(real, 0.25) / film.seconds);
        const { eye, target } = flyover(whole, film.tall, film.t);
        camera.position.set(...eye);
        camera.lookAt(...target);
        controls?.target.set(...target);
        busy = true;
        if (film.t >= 1) {
          const { end } = film;
          film = null;
          orbit.place(goal);
          end();
        }
      } else if (mode === 'orbit') {
        // A very slow computer needs many seconds for the frames of a flight, so there the camera jumps.
        const keys = input.drive();
        if (keys.up || keys.forward || keys.side) finishOpening();
        if (orbit.travel(keys, dt, { middle: [((city.bounds.w - 1) / 2) * LOT, ((city.bounds.d - 1) / 2) * LOT], reach: WORLD, near: NEAREST, far: whole.distance * FARTHEST })) busy = true;
        if (orbit.moving) { orbit.update(dt, { reducedMotion: reduced || quality.level === LEVELS.length - 1 }); busy = true; }
      } else {
        const place = inside && room ? { near: () => room.plan.solids, built: () => false, bounds: room.plan.bounds } : outside;
        const id = inside ? 'walk' : mode;
        const wish = input.drive();
        // On foot the arrows turn the head. A car and a bird steer with them.
        if (id === 'walk') look(body, wish.turn * dt * 1.9 * settings.look, 0);
        else wish.side = Math.max(-1, Math.min(1, wish.side + wish.turn));
        move(body, id, wish, dt, place);
        const spec = MODES[id];
        const follow = third && !inside;
        const back = follow ? clearBehind(body, spec.chase[0], spec.chase[1], place.near) : 0;
        const cosP = Math.cos(body.pitch);
        camera.position.set(body.x + Math.sin(body.yaw) * cosP * back, Math.max(0.2, body.y + (follow ? spec.chase[1] : 0) - Math.sin(body.pitch) * back), body.z + Math.cos(body.yaw) * cosP * back);
        camera.rotation.set(body.pitch, body.yaw, reduced ? 0 : -body.roll * (follow ? 0.35 : 1), 'YXZ');
        const fov = viewAngle(settings.fov, aspect);
        if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
        const model = CRAFT[mode as ExploreId];
        const cockpit = !follow && !inside ? COCKPIT[mode as ExploreId] : undefined;
        craft.mesh.visible = (follow && !!model) || !!cockpit;
        if (cockpit) craft.fill([{ model: cockpit, x: body.x, y: body.y, z: body.z, ry: body.yaw, s: 0.5, tint: [0.88, 0.42, 0.3] }]);
        else if (craft.mesh.visible && model) {
          craft.fill(mode === 'car' ? carParts(body, body.y - spec.eye!) : [{ model, x: body.x, y: body.y, z: body.z, ry: body.yaw + Math.PI, rz: body.roll, rx: -body.pitch * 0.6, s: 1.5, tint: [0.88, 0.42, 0.3] }]);
        }
        avatar.mesh.visible = follow && mode === 'walk';
        if (avatar.mesh.visible) { avatar.pose(0, body.x, body.y - spec.eye!, body.z, body.yaw + Math.PI, 1.12, Math.abs(body.v) + Math.abs(body.vs) > 0.2 ? POSE.walk : POSE.stand, body.walked * 8); avatar.commit(1); }
        busy = true;
        if ((told += dt) > 0.12) {
          told = 0;
          const j = city.buildings.find((x) => Math.abs(body.x - x.x * LOT) < INNER / 2 + 2.6 && Math.abs(body.z - x.z * LOT) < INNER / 2 + 2.6);
          onplace?.({ x: body.x, z: body.z, yaw: body.yaw, near: mode === 'walk' ? (j?.questionId ?? null) : null });
        }
      }
      stage.sky.position.copy(camera.position);
      if (!room) {
        const t = mode === 'orbit' && controls && !film ? controls.target : null;
        const far = t ? camera.position.distanceTo(t) : 0;
        // On foot, the middle of the shadows is a little in front of you. A film sees the whole city.
        const moved = t ? stage.aim(t.x, t.z, far * 0.95) : film ? stage.aim(0, 0, 1e9) : stage.aim(camera.position.x - Math.sin(body.yaw) * 22, camera.position.z - Math.cos(body.yaw) * 22, 45 + body.y * 1.6);
        const [mx, mz] = t ? [t.x, t.z] : film ? [0, 0] : [camera.position.x, camera.position.z];
        if (stage.roam(mx, mz)) { seen.setX(1e9); renderer.shadowMap.needsUpdate = true; invalidate(); }
        if (moved) { renderer.shadowMap.needsUpdate = true; invalidate(); }
      }
      camera.updateMatrixWorld();
      still = lastView.equals(camera.matrixWorld) ? still + real : 0;
      lastView.copy(camera.matrixWorld);
      // The hand or a flight turns the city: then speed matters. Otherwise the city lives calmly, with every pixel.
      const quiet = mode === 'orbit' && !busy && still > 0.3;
      if (quiet && alive && !reduced && quality.level < LEVELS.length - 1) {
        const step = calmStep(calm, real);
        if (step === 0) return;
        time += step;
        stage.live(step);
        answers.walk(time);
        setPixels(calmShare);
        if (++shot % 3 === 0) renderer.shadowMap.needsUpdate = true;
        flowing = false;
        invalidate();
        return;
      }
      // In the explore modes frames are drawn anyway, so the city lives there too.
      if ((alive || film || mode !== 'orbit') && !reduced && !quiet) {
        time += dt;
        if (inside && room) room.live(time);
        else { stage.live(dt, mode === 'orbit' || film || body.y > 3 ? null : { x: body.x, z: body.z, r: mode === 'car' ? 0.9 : 0.3 }); answers.walk(time); }
        shadows = true;
        busy = true;
      }
      // More leaves on the trees that you come near.
      if (!room && seen.distanceTo(camera.position) > 3) {
        seen.copy(camera.position);
        const a = stage.detail(seen);
        const b = answers.detail(seen);
        if (a || b) redraw(); // one more picture. The city does not move, so it keeps all its pixels
      }
      if (busy) {
        // The first pictures of a new view build new things. They say nothing about this computer.
        if (flowing && now - changed > 2500 && measure(quality, real)) {
          if (quality.level >= PLAIN_LEVEL) tooSlow = true;
          if (quality.level === LEVELS.length - 1) stage.lighten();
        }
        const level = LEVELS[quality.level]!;
        // One picture is a jump and not a movement: it keeps its pixels. A new size costs a second picture.
        if (flowing) setPixels(level.pixels);
        flowing = true;
        if (shadows && ++shot % level.shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
        invalidate();
        return;
      }
      flowing = false;
      if (pixels !== stillPixels(quality)) {
        setPixels(stillPixels(quality));
        redraw();
      }
    },
    { autoInvalidate: false }
  );

  // ── The sound. The ear is the camera, in every mode. ──
  let heardAt = 0;
  let stepped = 0;
  const forward = new Vector3();
  const upward = new Vector3();
  const lastEar = new Vector3();
  function hear(now: number) {
    if (!sound?.on || !camera) return;
    footstep(sound, camera.position);
    if (now - heardAt < 80) return;
    const dt = Math.min(0.5, (now - heardAt) / 1000);
    heardAt = now;
    const p = camera.position;
    camera.getWorldDirection(forward);
    upward.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const speed = Math.min(60, lastEar.distanceTo(p) / dt);
    lastEar.copy(p);
    const lives = alive && !reduced;
    const around = room || p.y > 40 ? null : answers.beside(p.x, p.z, 15);
    const sources: Source[] = room
      ? room.plan.rooms.map((r, i) => ({ id: `room${i}`, kind: 'talk', x: r.x, y: 0.7, z: r.z, level: Math.min(1, 0.25 + r.share) }))
      : stage.sources(p, lives || mode !== 'orbit');
    if (around?.talk) sources.push({ id: 'talk', kind: 'talk', y: 0.8, ...around.talk });
    if (rising >= 0) city.buildings.forEach((b, i) => { if (riseAt(b.districtId) < 1) sources.push({ id: `raise${i}`, kind: i % 3 === 0 ? 'digger' : i % 3 === 1 ? 'hammer' : 'crane', x: b.x * LOT, y: 2, z: b.z * LOT, level: 1 }); });
    if (mode === 'car') sources.push({ id: 'me', kind: 'car', x: p.x, y: p.y - 0.3, z: p.z, level: 0.7, rate: 0.75 + Math.abs(body.v) * 0.05 + Math.max(0, body.push) * 0.25 });
    sound.hear({ ear: { x: p.x, y: p.y, z: p.z, ahead: [forward.x, forward.y, forward.z], up: [upward.x, upward.y, upward.z] }, sources, day: 1 - phase, weather, inside: !!room, speed: orbit.moving ? 0 : speed, birds: stage.birds, dogs: stage.dogs, walkers: lives ? (around?.walkers ?? []) : [] }, now / 1000);
  }

  /** Looked at on every picture, or your own steps have no even beat. */
  function footstep(sound: Player, p: Vector3) {
    if (mode === 'walk' && body.air === 0 && Math.floor(body.walked / 0.62) !== stepped) {
      stepped = Math.floor(body.walked / 0.62);
      // Streets and squares are stone. A park and the open land are grass.
      const toRoad = (v: number) => LOT / 2 - Math.abs(v - Math.round(v / LOT) * LOT);
      const stone = !!room || stage.world.map.at(Math.round(p.x / LOT), Math.round(p.z / LOT)) === BUILT || Math.min(toRoad(p.x), toRoad(p.z)) < 4.6;
      sound.step(!stone, stepped);
    }
  }

  type Pointer = { delta: number; instanceId?: number; stopPropagation: () => void; nativeEvent: PointerEvent };
  const click = (layer: 'square' | 'round') => (e: Pointer) => {
    const b = answers.boxAt(layer, e.instanceId);
    if (e.delta > 4 || !b) return; // a drag is an orbit, not a click
    e.stopPropagation();
    onselect(selectBuilding(b.questionId, city));
  };
  const over = (layer: 'square' | 'round') => (e: Pointer) => {
    const b = answers.boxAt(layer, e.instanceId);
    renderer.domElement.style.cursor = b ? 'pointer' : '';
    onhover(b && b.optionId ? { questionId: b.questionId, optionId: b.optionId, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } : null);
  };
  const overPerson = (layer: 'near' | 'mid' | 'far') => (e: Pointer) => {
    const p = answers.personAt(layer, e.instanceId);
    if (p) onhover({ questionId: p.questionId, optionId: p.optionId, person: crowd.k, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
  };
  const leave = () => {
    renderer.domElement.style.cursor = '';
    onhover(null);
  };
</script>

<T.PerspectiveCamera bind:ref={camera} makeDefault fov={FOV} position={start} near={1} far={Math.max(5000, whole.distance * 14)}>
  {#if mode === 'orbit'}
    <OrbitControls enabled={!film} bind:ref={controls} enableDamping={!reduced} dampingFactor={0.09} zoomToCursor minDistance={NEAREST} maxDistance={whole.distance * FARTHEST} maxPolarAngle={Math.PI / 2.06} screenSpacePanning={false} />
  {/if}
</T.PerspectiveCamera>

{#if room}
  <T is={room.root} dispose={false} />
{:else}
  <T is={stage.root} dispose={false} />
  <T is={outline} dispose={false} />
  <T is={plinth} dispose={false} />
  <T is={frames.mesh} dispose={false} />
  <T is={craft.mesh} dispose={false} />
  <T is={avatar.mesh} dispose={false} />
  {#key answers}
    <T is={answers.root} dispose={false} />
    <T is={answers.machines} dispose={false} />
    <T is={answers.square} dispose={false} onclick={click('square')} onpointermove={over('square')} onpointerleave={leave} />
    <T is={answers.round} dispose={false} onclick={click('round')} onpointermove={over('round')} onpointerleave={leave} />
    <T is={answers.near} dispose={false} onpointermove={overPerson('near')} onpointerleave={leave} />
    <T is={answers.mid} dispose={false} onpointermove={overPerson('mid')} onpointerleave={leave} />
    <T is={answers.far} dispose={false} onpointermove={overPerson('far')} onpointerleave={leave} />
  {/key}
{/if}
