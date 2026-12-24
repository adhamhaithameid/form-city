/** A calm lake with a sandy shore. It lies just over the ground. The ripples are soft: it is water, not a mirror. */
import { CircleGeometry, Mesh, ShaderMaterial } from 'three';
import { GLSL_COMMON, type Uniforms } from './units';

export function makeLake(uniforms: Uniforms, x: number, z: number, r: number) {
  const mesh = new Mesh(
    new CircleGeometry(r * 1.25, 72),
    new ShaderMaterial({
      uniforms: { ...uniforms },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec2 vP;
        void main() {
          vP = position.xy;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uPost;
        varying vec3 vWorld;
        varying vec2 vP;
        ${GLSL_COMMON}
        void main() {
          float a = atan(vP.y, vP.x);
          float d = length(vP * vec2(1.0, 1.15)) / ${r.toFixed(1)} * (1.0 + 0.05 * sin(a * 3.0 + 1.0) + 0.035 * sin(a * 5.0 + 2.0));
          if (d > 1.07) discard;
          vec2 p = vWorld.xz;
          float ripple = 0.8 * vnoise(p * vec2(0.55, 0.8) + vec2(uTime * 0.5, uTime * 0.22)) + 0.45 * vnoise(p * vec2(1.1, 1.7) - vec2(uTime * 0.45, uTime * 0.2)) + 0.25 * vnoise(p * 3.1 + vec2(0.0, uTime * 0.7));
          // Low waves run to the shore.
          float shore = smoothstep(0.86, 0.97, d) * smoothstep(0.75, 1.0, sin(d * 90.0 - uTime * 1.3 + 3.0 * vnoise(p * 0.4)));
          float near = 1.0 - smoothstep(80.0, 320.0, length(cameraPosition - vWorld));
          vec3 deep = mix(vec3(0.03, 0.07, 0.12), vec3(0.24, 0.5, 0.6), uDay);
          vec3 shallow = mix(vec3(0.05, 0.1, 0.14), vec3(0.5, 0.74, 0.74), uDay);
          vec3 col = mix(deep, shallow, smoothstep(0.55, 1.0, d));
          col *= 0.94 + 0.1 * ripple * (0.35 + 0.65 * near);
          col += vec3(0.55, 0.62, 0.66) * smoothstep(1.02, 1.32, ripple) * 0.16 * near * (0.25 + 0.75 * uDay);
          col += vec3(0.5) * shore * (0.15 + 0.4 * uDay);
          vec3 sand = mix(vec3(0.12, 0.12, 0.12), vec3(0.86, 0.79, 0.62), uDay);
          col = mix(col, sand, smoothstep(0.985, 1.0, d));
          if (d > 1.03 + 0.035 * vnoise(p * 1.6)) discard; // the sand has an uneven edge
          float water = 1.0 - smoothstep(0.96, 0.985, d);
          gl_FragColor = vec4(fogged(col, vWorld, uFogColor, uFogNear, uFogFar), 1.0 - uPost * water * 0.85);
        }`
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.03, z);
  return mesh;
}
