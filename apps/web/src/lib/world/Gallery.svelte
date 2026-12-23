<script lang="ts">
  import { T, useThrelte } from '@threlte/core';
  import { OrbitControls } from '@threlte/extras';
  import { mulberry32 } from '@form-city/city';
  import { DirectionalLight, Group, HemisphereLight } from 'three';
  import { makeBatch, type Placed } from './batch';
  import { model, type ModelName } from './catalog';
  import { makeGround } from './ground';
  import { propMaterial } from './material';
  import { makePeople, POSE, randomLook } from './people';
  import { makeSigns, type Label } from './signs';
  import { makeSkyDome } from './sky';
  import { hexToRgb, makeUniforms } from './units';

  let { names, people, night }: { names: ModelName[]; people: boolean; night: boolean } = $props();
  const { invalidate, renderer } = useThrelte();
  renderer.shadowMap.enabled = true;

  const u = makeUniforms(0);
  u.uLightDir.value.set(-0.5, 0.74, 0.5).normalize();
  const root = new Group();
  const hemi = new HemisphereLight(0xffffff, 0x9a917f, 2);
  const sun = new DirectionalLight(0xfff2dc, 2.3);
  sun.position.set(-40, 60, 40);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 200 });
  sun.shadow.mapSize.setScalar(4096);
  sun.shadow.normalBias = 0.05;
  const batch = makeBatch(propMaterial(u));
  const crowd = makePeople(u, 96);
  root.add(makeGround(u, new Uint8Array(1).fill(3), 1, [900, 900], 900).mesh, makeSkyDome(u), hemi, sun, batch.mesh, crowd.mesh);
  let signs: ReturnType<typeof makeSigns> | undefined;
  const TINTS = ['#d9694f', '#4f8fb8', '#e2a94a', '#5e9c74', '#b98cc0'];

  $effect(() => {
    u.uDay.value = night ? 0 : 1;
    hemi.intensity = night ? 0.7 : 2;
    sun.intensity = night ? 0.5 : 2.3;
    if (night) {
      u.uFogColor.value.set(0.12, 0.17, 0.28);
      u.uSkyTop.value.set(0.02, 0.035, 0.08);
    } else {
      u.uFogColor.value.set(0.8, 0.86, 0.9);
      u.uSkyTop.value.set(0.32, 0.55, 0.82);
    }
    // Rows of models, each scaled only by its own size, so scale differences stay visible.
    const items: Placed[] = [];
    const labels: Label[] = [];
    let [x, z, deep] = [-26, -12, 0];
    names.forEach((n, i) => {
      const b = model(n).boundingBox!;
      const s = n.startsWith('roof.') || ['parapet', 'balcony', 'awning', 'canopy', 'columns', 'pediment', 'steps', 'ladder', 'dock', 'scaffold', 'helipad', 'rug'].includes(n) ? 2.6 : n === 'cloud' ? 0.2 : 1;
      const w = Math.max(2.4, (b.max.x - b.min.x) * s + 1);
      if (x + w > 30) {
        x = -26;
        z += deep + 3;
        deep = 0;
      }
      items.push({ model: n, x: x + w / 2, y: Math.max(0, -b.min.y * s), z, s, ry: 0.5, tint: n.startsWith('tree') || ['bush', 'hedge'].includes(n) ? [0.45, 0.6, 0.3] : hexToRgb(TINTS[i % TINTS.length]!) });
      labels.push({ text: n, x: x + w / 2, y: 0.25, z: z + (b.max.z - b.min.z) * s * 0.6 + 0.5, width: Math.min(3, w), tilt: 0.7, ink: night ? '#ffffff' : '#1c1917' });
      deep = Math.max(deep, (b.max.z - b.min.z) * s);
      x += w;
    });
    batch.fill(items);
    const rand = mulberry32(5);
    for (let i = 0; i < 96; i++) {
      const look = randomLook(rand);
      crowd.dress(i, look);
      crowd.pose(i, -7 + (i % 16) * 0.95, 0, -3 + Math.floor(i / 16) * 1.3, 0.3, look.size, [POSE.walk, POSE.stand, POSE.talk][i % 3]!, i);
    }
    crowd.commit(people ? 96 : 0);
    signs?.meshes.forEach((m) => root.remove(m));
    signs?.dispose();
    signs = makeSigns(labels, u);
    if (signs.meshes.length) root.add(...signs.meshes);
    invalidate();
  });
</script>

<T.PerspectiveCamera makeDefault fov={40} position={people ? [0, 5, 14] : [2, 15, 19]} near={0.1} far={3000}>
  <OrbitControls enableDamping target={people ? [0, 0.4, 0] : [2, 0, -7]} />
</T.PerspectiveCamera>
<T is={root} dispose={false} />
