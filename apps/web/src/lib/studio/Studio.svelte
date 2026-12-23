<script lang="ts">
  import { T, useTask, useThrelte } from '@threlte/core';
  import { OrbitControls } from '@threlte/extras';
  import { untrack } from 'svelte';
  import { CircleGeometry, Color, DirectionalLight, Mesh, ShadowMaterial, type PerspectiveCamera } from 'three';
  import type { OrbitControls as Controls } from 'three/addons/controls/OrbitControls.js';
  import { makePeople, randomLook } from '../world/people';
  import { makeSkyLight } from '../world/sky';
  import { makeUniforms } from '../world/units';
  import type { Asset } from './assets';
  import { frameOf, show } from './show';

  let { asset, tint, night, wire, turning, person, onfacts }: { asset: Asset; tint: string; night: boolean; wire: boolean; turning: boolean; person: boolean; onfacts: (f: { triangles: number }) => void } = $props();

  const { scene, renderer, size, invalidate } = useThrelte();
  const FOV = 30;
  let camera = $state<PerspectiveCamera>();
  let controls = $state<Controls>();

  const uniforms = makeUniforms(0);
  uniforms.uFogNear.value = 1e5;
  uniforms.uFogFar.value = 2e5;
  uniforms.uLightDir.value.set(-0.5, 0.74, 0.5).normalize();
  const light = makeSkyLight(renderer, uniforms);
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.radius = 4;
  const floor = new Mesh(new CircleGeometry(1, 64).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.28 }));
  floor.receiveShadow = true;
  // A person of 1.75 m, to show how big a thing is.
  const figure = makePeople(uniforms, 1);
  figure.dress(0, randomLook(() => 0.4));

  const shown = $derived.by(() => {
    const [a, t, w] = [asset, tint, wire];
    return untrack(() => show(a, uniforms, t, w));
  });
  $effect(() => {
    const s = shown;
    onfacts({ triangles: s.triangles });
    return () => s.dispose();
  });

  $effect(() => {
    uniforms.uDay.value = night ? 0 : 1;
    if (night) {
      uniforms.uFogColor.value.set(0.15, 0.2, 0.31);
      uniforms.uSkyTop.value.set(0.025, 0.04, 0.095);
    } else {
      uniforms.uFogColor.value.set(0.78, 0.85, 0.91);
      uniforms.uSkyTop.value.set(0.2, 0.42, 0.74);
    }
    sun.color.set(night ? '#8fb0ff' : '#fff0d8');
    sun.intensity = night ? 1.1 : 3.6;
    scene.background = new Color(night ? '#1b1e25' : '#e9e7e2');
    scene.environment = light.update();
    scene.environmentIntensity = night ? 5 : 1.25;
    invalidate();
  });

  // A new asset comes into the frame. A change of colour or light leaves the camera where it is.
  let framed = '';
  $effect(() => {
    const b = shown.bounds;
    const f = frameOf(b, FOV, $size.width / Math.max(1, $size.height));
    const r = f.radius;
    sun.position.copy(f.target).addScaledVector(uniforms.uLightDir.value, r * 6);
    sun.target.position.copy(f.target);
    Object.assign(sun.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: r * 0.5, far: r * 14 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = r * 0.006;
    floor.scale.setScalar(r * 14);
    figure.pose(0, b.min.x - 0.45, 0, b.max.z * 0.4, 0.4, 1, 1, 0);
    figure.commit(person ? 1 : 0);
    if (camera && controls && framed !== asset.id) {
      framed = asset.id;
      camera.position.copy(f.eye);
      camera.near = r / 60;
      camera.far = r * 80;
      camera.updateProjectionMatrix();
      controls.target.copy(f.target);
      controls.minDistance = r * 0.35;
      controls.maxDistance = r * 14;
      controls.update();
    }
    invalidate();
  });
  $effect(() => () => {
    light.dispose();
    figure.mesh.geometry.dispose();
    scene.environment = null;
  });

  useTask(
    (dt) => {
      if (!turning || !camera || !controls) return;
      camera.position.sub(controls.target).applyAxisAngle(camera.up, dt * 0.5).add(controls.target);
      controls.update();
      invalidate();
    },
    { autoInvalidate: false }
  );
  /** Puts the camera back. */
  export const reset = () => { const f = frameOf(shown.bounds, FOV, $size.width / $size.height); camera?.position.copy(f.eye); controls?.target.copy(f.target); controls?.update(); invalidate(); };
</script>

<T.PerspectiveCamera bind:ref={camera} makeDefault fov={FOV}>
  <OrbitControls bind:ref={controls} enableDamping />
</T.PerspectiveCamera>
<T is={sun} dispose={false} />
<T is={sun.target} dispose={false} />
<T is={floor} />
<T is={figure.mesh} dispose={false} />
<T is={shown.root} dispose={false} />
