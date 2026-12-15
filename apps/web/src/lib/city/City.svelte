<script lang="ts">
  import { T, useTask } from '@threlte/core';
  import { untrack } from 'svelte';
  import { Instance, InstancedMesh, OrbitControls, interactivity } from '@threlte/extras';
  import type { CitySpec } from '@form-city/city';
  import type { PerspectiveCamera } from 'three';
  import type { OrbitControls as Controls } from 'three/addons/controls/OrbitControls.js';
  import { selectBuilding, type Selection } from '../explorer/explorer';
  import type { Atmosphere } from '../theme/theme';
  import { LOT, PARTS, boxesOf, focusFrame, type Box } from './boxes';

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
  const goal = $derived(focusFrame(city, selection));
  const eye = (g: typeof goal): [number, number, number] => [g.target[0] + g.radius * 0.8, g.target[1] + g.radius * 0.88, g.target[2] + g.radius * 1.05];
  const start = untrack(() => eye(focusFrame(city, selection))); // first frame only; later moves are animated

  // Fly the camera to the goal. The task runs only while moving, so a still city costs no frames.
  const fly = useTask(
    (dt) => {
      if (!camera || !controls) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const k = reduce ? 1 : 1 - Math.exp(-dt * 5);
      const want = eye(goal);
      let gap = 0;
      for (const i of [0, 1, 2] as const) {
        const axis = (['x', 'y', 'z'] as const)[i];
        const dp = want[i] - camera.position[axis];
        const dt2 = goal.target[i] - controls.target[axis];
        camera.position[axis] += dp * k;
        controls.target[axis] += dt2 * k;
        gap = Math.max(gap, Math.abs(dp), Math.abs(dt2));
      }
      controls.update();
      if (gap < 0.02) fly.stop();
    },
    { autoStart: false }
  );
  // First placement is a jump, not a flight: the controls start looking at the origin.
  let placed = false;
  $effect(() => {
    if (placed || !camera || !controls) return;
    const g = untrack(() => goal);
    camera.position.set(...eye(g));
    controls.target.set(...g.target);
    controls.update();
    placed = true;
  });

  // Each later change of goal starts a flight. untrack: start() must not become a dependency of this effect,
  // or every stop() could start the flight again.
  $effect(() => {
    void goal;
    if (placed) untrack(() => fly.start());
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

<T.PerspectiveCamera bind:ref={camera} makeDefault fov={42} position={start} near={0.1} far={focusFrame(city, {}).radius * 8}>
  <OrbitControls bind:ref={controls} enableDamping maxDistance={focusFrame(city, {}).radius * 2.6} maxPolarAngle={Math.PI / 2.05} />
</T.PerspectiveCamera>

<T.HemisphereLight color={atmo.ambientSky} groundColor={atmo.ambientGround} intensity={atmo.ambient} />
<!-- The sun by day and the moon by night: the same light, another color and strength. -->
<T.DirectionalLight position={[goal.radius, goal.radius * 1.4, goal.radius * 0.6]} color={atmo.light} intensity={atmo.lightIntensity} />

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
