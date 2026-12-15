<script lang="ts">
  import { T, useTask, useThrelte } from '@threlte/core';
  import { untrack } from 'svelte';
  import { Instance, InstancedMesh, OrbitControls, interactivity } from '@threlte/extras';
  import type { CitySpec } from '@form-city/city';
  import type { PerspectiveCamera } from 'three';
  import type { OrbitControls as Controls } from 'three/addons/controls/OrbitControls.js';
  import { selectBuilding, type Selection } from '../explorer/explorer';
  import type { Atmosphere } from '../theme/theme';
  import { LOT, PARTS, boxesOf, type Box } from './boxes';
  import { createOrbit } from './camera/orbit';
  import { FOV, eyeOf, fitFrame, focusFrame } from './camera/frame';

  export interface Hover {
    box: Box;
    x: number;
    y: number;
  }

  let {
    city,
    atmo,
    selection,
    onselect,
    onhover
  }: { city: CitySpec; atmo: Atmosphere; selection: Selection; onselect: (s: Selection) => void; onhover: (h: Hover | null) => void } = $props();

  interactivity();

  let controls = $state<Controls>();
  let camera = $state<PerspectiveCamera>();
  const boxes = $derived(boxesOf(city, selection));
  // One InstancedMesh per part type: a handful of draw calls however big the city is.
  const groups = $derived(PARTS.map((part) => ({ part, boxes: boxes.filter((b) => b.part === part) })).filter((g) => g.boxes.length > 0));
  const { size } = useThrelte();
  // The side panel is 20rem wide with a 1rem margin on wide screens. Below that it sits at the bottom.
  const inset = $derived($size.width >= 768 ? 336 / $size.width : 0);
  const aspect = $derived($size.width > 0 && $size.height > 0 ? $size.width / $size.height : 16 / 9);
  const goal = $derived(focusFrame(city, selection, aspect, inset));
  const whole = $derived(fitFrame(city, aspect, 0));
  const start = untrack(() => eyeOf(goal)); // first frame only; later moves are animated

  const orbit = createOrbit();
  const input = { reducedMotion: false };
  // The task runs only while the camera moves, so a still city costs no frames.
  const fly = useTask(
    (dt) => {
      input.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      orbit.update(dt, input);
      if (!orbit.moving) fly.stop();
    },
    { autoStart: false }
  );
  // First placement is a jump, not a flight: the controls start looking at the origin.
  let placed = false;
  $effect(() => {
    if (placed || !camera || !controls) return;
    orbit.enter({ camera, controls });
    orbit.place(untrack(() => goal));
    placed = true;
    return () => orbit.exit();
  });

  // Each later change of goal starts a flight. untrack: start() must not become a dependency of this effect,
  // or every stop() could start the flight again.
  $effect(() => {
    const g = goal;
    if (!placed) return;
    orbit.flyTo(g);
    untrack(() => fly.start());
  });

  // The instanced mesh refreshes its instances on every frame while `update` is true, and each refresh
  // asks for another frame: the page then renders forever. Refresh only for a few frames after the boxes change.
  let dirty = $state(true);
  $effect(() => {
    void boxes;
    dirty = true;
    let ticks = 0;
    let id = requestAnimationFrame(function step() {
      if (++ticks < 4) id = requestAnimationFrame(step);
      else dirty = false;
    });
    return () => cancelAnimationFrame(id);
  });

  const boxAt = (group: Box[], id: number | undefined) => (id === undefined ? undefined : group[id]);
</script>

<T.PerspectiveCamera bind:ref={camera} makeDefault fov={FOV} position={start} near={0.1} far={whole.distance * 8}>
  <OrbitControls bind:ref={controls} enableDamping maxDistance={whole.distance * 1.6} maxPolarAngle={Math.PI / 2.05} />
</T.PerspectiveCamera>

<T.HemisphereLight color={atmo.ambientSky} groundColor={atmo.ambientGround} intensity={atmo.ambient} />
<!-- The sun by day and the moon by night: the same light, another color and strength. -->
<T.DirectionalLight position={[whole.distance, whole.distance * 1.4, whole.distance * 0.6]} color={atmo.light} intensity={atmo.lightIntensity} />

<T.Mesh position={[city.bounds.w * LOT * 0.5, -0.02, city.bounds.d * LOT * 0.5]} rotation.x={-Math.PI / 2}>
  <T.PlaneGeometry args={[city.bounds.w * LOT + 12, city.bounds.d * LOT + 12]} />
  <T.MeshStandardMaterial color={atmo.ground} />
</T.Mesh>

{#each groups as group (group.part)}
  <InstancedMesh
    limit={5000}
    update={dirty}
    onclick={(e: { delta: number; instanceId?: number; stopPropagation: () => void }) => {
      const b = boxAt(group.boxes, e.instanceId);
      if (e.delta > 4 || !b) return; // a drag is an orbit, not a click
      e.stopPropagation();
      onselect(selectBuilding(b.questionId, city));
    }}
    onpointermove={(e: { instanceId?: number; nativeEvent: PointerEvent }) => {
      const b = boxAt(group.boxes, e.instanceId);
      onhover(b && b.optionId ? { box: b, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } : null);
    }}
    onpointerleave={() => onhover(null)}
  >
    {#if group.part === 'roofGable'}
      <!-- A four-sided pyramid whose base fits a unit square. -->
      <T.CylinderGeometry args={[0, Math.SQRT1_2, 1, 4]} oncreate={(g: { rotateY: (a: number) => void }) => g.rotateY(Math.PI / 4)} />
    {:else}
      <T.BoxGeometry />
    {/if}
    <!-- Lit windows at night: a warm glow in the towers (body parts only). -->
    <T.MeshStandardMaterial emissive={group.part === 'body' ? atmo.emissive : '#000000'} emissiveIntensity={group.part === 'body' ? atmo.emissiveIntensity : 0} />
    {#each group.boxes as box (box.key)}
      <Instance position={box.position} scale={box.scale} color={box.color} />
    {/each}
  </InstancedMesh>
{/each}
