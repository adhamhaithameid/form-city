/** Small pictures of the assets. One small renderer draws them one after the other, when their place in the list comes into view. */
import { ACESFilmicToneMapping, Color, DirectionalLight, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { makeSkyLight } from '../world/sky';
import { makeUniforms } from '../world/units';
import type { Asset } from './assets';
import { frameOf, show } from './show';

const SIZE = 160;

export function createThumbs(tint: string) {
  const ready = new Map<string, string>();
  const queue: { asset: Asset; done: (url: string) => void }[] = [];
  let busy = false;
  let kit: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; sun: DirectionalLight; uniforms: ReturnType<typeof makeUniforms>; light: ReturnType<typeof makeSkyLight> } | undefined;

  const start = () => {
    const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE, false);
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    const uniforms = makeUniforms(0);
    uniforms.uDay.value = 1;
    uniforms.uFogNear.value = 1e5;
    uniforms.uFogFar.value = 2e5;
    uniforms.uFogColor.value.set(0.78, 0.85, 0.91);
    uniforms.uSkyTop.value.set(0.2, 0.42, 0.74);
    uniforms.uLightDir.value.set(-0.5, 0.74, 0.5).normalize();
    const scene = new Scene();
    const light = makeSkyLight(renderer, uniforms);
    scene.environment = light.update();
    scene.environmentIntensity = 1.25;
    scene.background = new Color('#e9e7e2');
    const sun = new DirectionalLight(0xfff0d8, 3.4);
    scene.add(sun, sun.target);
    return { renderer, scene, camera: new PerspectiveCamera(30, 1, 0.01, 500), sun, uniforms, light };
  };

  const next = () => {
    const job = queue.shift();
    if (!job) return void (busy = false);
    busy = true;
    // Between two pictures the page stays free for a click.
    setTimeout(() => {
      try {
        kit ??= start();
      } catch {
        queue.length = 0; // no WebGL: the names stay, without pictures
        busy = false;
        return;
      }
      const { renderer, scene, camera, sun, uniforms } = kit;
      const s = show(job.asset, uniforms, tint);
      scene.add(s.root);
      const f = frameOf(s.bounds, 30, 1);
      camera.position.copy(f.eye);
      camera.lookAt(f.target);
      sun.position.copy(f.target).addScaledVector(uniforms.uLightDir.value, f.radius * 6);
      sun.target.position.copy(f.target);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/webp', 0.8);
      scene.remove(s.root);
      s.dispose();
      ready.set(job.asset.id, url);
      job.done(url);
      next();
    }, 0);
  };

  return {
    get(asset: Asset, done: (url: string) => void) {
      const url = ready.get(asset.id);
      if (url) return done(url);
      queue.push({ asset, done });
      if (!busy) next();
    },
    dispose() {
      queue.length = 0;
      kit?.light.dispose();
      kit?.renderer.dispose();
      kit = undefined;
    }
  };
}
