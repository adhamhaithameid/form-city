/**
 * Soft shadows under everything that moves: people, cars, a train. The big shadow map holds only what stands still, so it is
 * drawn once and not again and again while the city lives. That is what games do, and it keeps the pictures even.
 */
import { InstancedMesh, PlaneGeometry, ShadowMaterial } from 'three';
import type { Uniforms } from './units';

/** The sun of units `uLightDir`, seen from above: which way a shadow falls, and how long it is for one unit of height. */
interface Fall { x: number; z: number; long: number }
const fallOf = (d: { x: number; y: number; z: number }): Fall => {
  const flat = Math.hypot(d.x, d.z);
  return { x: -d.x / flat, z: -d.z / flat, long: flat / d.y };
};

export function makeShade(u: Uniforms, max: number) {
  const material = new ShadowMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDay = u.uDay;
    shader.uniforms.uCloud = u.uCloud;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz * 2.0;');
    // Where the shadow of a house lies already, there is no second one.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt;\nuniform float uDay;\nuniform float uCloud;')
      .replace(/gl_FragColor = vec4\([^;]*;/, `vec2 a = vAt * vAt;
        float shape = 1.0 - smoothstep(0.25, 1.0, a.x * a.x + a.y * a.y + a.x * a.y);
        gl_FragColor = vec4(vec3(0.02, 0.025, 0.04), shape * mix(0.42, 0.58, uDay) * (1.0 - 0.5 * uCloud) * getShadowMask());`);
  };
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, max);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  const fall = fallOf(u.uLightDir.value);
  const at = mesh.instanceMatrix.array;
  let n = 0;
  /** One flat shape: its middle, the direction of its length, its width, and its length. */
  const put = (x: number, y: number, z: number, dx: number, dz: number, w: number, l: number) => {
    if (n >= max) return;
    const i = n++ * 16;
    at[i] = dz * w; at[i + 2] = -dx * w;
    at[i + 5] = 1;
    at[i + 8] = dx * l; at[i + 10] = dz * l;
    at[i + 12] = x; at[i + 13] = y; at[i + 14] = z; at[i + 15] = 1;
  };
  return {
    mesh,
    start: () => void (n = 0),
    /** Somebody who stands: a thin shape that begins at the feet. */
    person(x: number, y: number, z: number, high: number) {
      const l = high * fall.long;
      put(x + (fall.x * l) / 2, y + 0.015, z + (fall.z * l) / 2, fall.x, fall.z, high * 0.42, l * 1.15);
    },
    /** A long thing on wheels. */
    thing(x: number, y: number, z: number, yaw: number, w: number, l: number, high: number) {
      const k = (high * fall.long) / 2;
      put(x + fall.x * k, y + 0.012, z + fall.z * k, Math.sin(yaw), Math.cos(yaw), w + 2 * k * Math.abs(fall.x * Math.cos(yaw) - fall.z * Math.sin(yaw)), l + 2 * k * Math.abs(fall.x * Math.sin(yaw) + fall.z * Math.cos(yaw)));
    },
    commit() {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      mesh.dispose();
    }
  };
}
