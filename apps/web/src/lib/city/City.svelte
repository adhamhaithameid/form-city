<script lang="ts">
  import { T } from '@threlte/core';
  import { Instance, InstancedMesh, OrbitControls } from '@threlte/extras';
  import type { CitySpec } from '@form-city/city';
  import { LOT, boxesOf, frame } from './boxes';

  let { city }: { city: CitySpec } = $props();

  const boxes = $derived(boxesOf(city));
  const view = $derived(frame(city));
  const cam = $derived<[number, number, number]>([
    view.target[0] + view.radius * 0.8,
    view.radius * 0.88,
    view.target[2] + view.radius * 1.05
  ]);
</script>

<T.PerspectiveCamera makeDefault fov={42} position={cam} near={0.1} far={view.radius * 8}>
  <OrbitControls enableDamping target={view.target} maxDistance={view.radius * 2.6} maxPolarAngle={Math.PI / 2.05} />
</T.PerspectiveCamera>

<T.HemisphereLight args={['#ffffff', '#8892a6', 1.1]} />
<T.DirectionalLight position={[view.radius, view.radius * 1.4, view.radius * 0.6]} intensity={1.6} />

<T.Mesh position={[view.target[0], -0.02, view.target[2]]} rotation.x={-Math.PI / 2}>
  <T.PlaneGeometry args={[city.bounds.w * LOT + 12, city.bounds.d * LOT + 12]} />
  <T.MeshStandardMaterial color="#d9dde3" />
</T.Mesh>

<InstancedMesh>
  <T.BoxGeometry />
  <T.MeshStandardMaterial />
  {#each boxes as box (box.key)}
    <Instance position={box.position} scale={box.scale} color={box.color} />
  {/each}
</InstancedMesh>
