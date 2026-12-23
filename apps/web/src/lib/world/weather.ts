/** Rain and snow in the air: a box of drops that follows the camera. The vertex shader moves them, so a frame costs almost nothing. */
import { BufferAttribute, BufferGeometry, Group, LineSegments, Points, ShaderMaterial, type Object3D } from 'three';
import type { Uniforms } from './units';

export const WEATHER = ['clear', 'rain', 'snow', 'autumn'] as const;
export type Weather = (typeof WEATHER)[number];

const BOX = [44, 26, 44] as const;
const PARS = /* glsl */ `
  attribute vec3 seed;
  uniform float uTime;
  uniform float uDpr;
  varying float vA;
  // Each drop has a place in the box. It falls, and it comes back at the top. The box moves with the camera, the drops do not.
  vec3 fallen(vec3 speed) {
    vec3 size = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')});
    vec3 p = seed * size + speed * uTime;
    return mod(p - cameraPosition + size * 0.5, size) + cameraPosition - size * 0.5;
  }
`;

function drops(n: number, twice: boolean) {
  const seed = new Float32Array(n * 3 * (twice ? 2 : 1));
  const end = new Float32Array(n * (twice ? 2 : 1));
  let s = 7;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const v = [rand(), rand(), rand()];
    if (twice) {
      seed.set([...v, ...v], i * 6);
      end[i * 2 + 1] = 1;
    } else seed.set(v, i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(seed.length), 3));
  g.setAttribute('seed', new BufferAttribute(seed, 3));
  g.setAttribute('end', new BufferAttribute(end, 1));
  return g;
}

export function makeWeather(uniforms: Uniforms, small: boolean) {
  const root = new Group();
  const rain = new LineSegments(
    drops(small ? 900 : 2600, true),
    new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms,
      vertexShader: `${PARS}\nattribute float end;\nvoid main() { vec3 p = fallen(vec3(1.2, -17.0 - seed.x * 5.0, 0.6)); p += end * vec3(-0.03, 0.42, -0.015); vec4 mv = viewMatrix * vec4(p, 1.0); vA = (1.0 - end * 0.8) * smoothstep(0.6, 3.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'precision highp float;\nuniform float uDay;\nvarying float vA;\nvoid main() { gl_FragColor = vec4(mix(vec3(0.55, 0.62, 0.75), vec3(0.82, 0.87, 0.92), uDay), vA * 0.34); }'
    })
  );
  const snow = new Points(
    drops(small ? 900 : 2800, false),
    new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms,
      vertexShader: `${PARS}\nvoid main() { vec3 p = fallen(vec3(0.3, -1.1 - seed.x * 0.7, 0.2)); p.xz += 0.35 * vec2(sin(uTime * 0.9 + seed.z * 40.0), cos(uTime * 0.7 + seed.x * 40.0)); vec4 mv = viewMatrix * vec4(p, 1.0); vA = smoothstep(0.5, 2.5, -mv.z); gl_PointSize = clamp((30.0 + 26.0 * seed.y) * uDpr / -mv.z, 1.4, 14.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'precision highp float;\nuniform float uDay;\nvarying float vA;\nvoid main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(0.6, 0.68, 0.82), vec3(1.0), uDay), vA * 0.85 * (1.0 - smoothstep(0.4, 1.0, d))); }'
    })
  );
  const parts: Object3D[] = [rain, snow];
  for (const p of parts) p.frustumCulled = p.visible = false;
  root.add(...parts);
  return {
    root,
    set(w: Weather) {
      rain.visible = w === 'rain';
      snow.visible = w === 'snow';
      uniforms.uCloud.value = w === 'rain' ? 1 : w === 'snow' ? 0.8 : 0;
      uniforms.uWet.value = w === 'rain' ? 1 : 0;
      uniforms.uSnow.value = w === 'snow' ? 1 : 0;
    }
  };
}
