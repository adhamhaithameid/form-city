/**
 * Birds, in day mode only: flocks that wheel over the part of the city the camera looks at.
 * Each bird is one small mesh with two wings. The wings flap in the vertex shader, so the CPU only moves the flock.
 */
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, ShaderMaterial, Vector3 } from 'three';
import { GLSL_COMMON, type Uniforms } from './common';

const VERT = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  varying vec3 vWorld;
  void main() {
    vec3 p = position;
    float flap = sin(uTime * 7.0 + aPhase * 6.28);
    p.y += flap * abs(p.x) * 0.9; // wing tips lead the beat
    p.z += abs(p.x) * 0.25 - flap * abs(p.x) * 0.08;
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform float uDay;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec3 vWorld;
  ${GLSL_COMMON}
  void main() {
    if (uDay < 0.02) discard;
    float lit = gl_FrontFacing ? 1.0 : 0.75;
    vec3 col = vec3(0.07, 0.08, 0.1) * lit;
    gl_FragColor = vec4(fogged(col, vWorld, uFogColor, uFogNear * 0.6, uFogFar * 0.8), clamp((uDay - 0.02) * 3.0, 0.0, 1.0));
  }
`;

const FLOCKS = 7;
const PER = 16;

export function makeBirds(rand: () => number, uniforms: Uniforms) {
  const n = FLOCKS * PER;
  // A bird seen from behind: a body, a head, and two wings as triangles.
  const v = new Float32Array([
    0, 0, -0.5, -0.12, 0, 0.35, 0.12, 0, 0.35, // body
    0, 0, 0.1, -1.7, 0.05, 0.3, 0, 0, 0.55, // left wing
    0, 0, 0.1, 0, 0, 0.55, 1.7, 0.05, 0.3 // right wing
  ]);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(v, 3));
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) phase[i] = rand();
  geo.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, side: 2, depthWrite: false });
  const mesh = new InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.visible = false;

  const flocks = Array.from({ length: FLOCKS }, (_, f) => ({
    r: 50 + rand() * 90, // the circle the flock flies
    h: 45 + rand() * 85,
    w: (0.07 + rand() * 0.08) * (f % 2 ? 1 : -1), // radians a second, and which way
    a: rand() * 6.28,
    dx: (rand() * 2 - 1) * 70,
    dz: (rand() * 2 - 1) * 70
  }));
  const o = new Object3D();
  const look = new Vector3();
  const m = new Matrix4();
  return {
    mesh,
    /** Fly the flocks around (cx, cz), the ground point the camera looks at. */
    update(dt: number, time: number, cx: number, cz: number, day: number) {
      mesh.visible = day > 0.02;
      if (!mesh.visible) return;
      for (let f = 0; f < FLOCKS; f++) {
        const fl = flocks[f];
        fl.a += fl.w * dt;
        for (let b = 0; b < PER; b++) {
          const i = f * PER + b;
          // Each bird has its own place in the flock, and drifts a little.
          const slot = ((i * 2.399) % 6.28);
          const spread = 4 + (b % 5) * 2.6;
          const a = fl.a + (b - PER / 2) * 0.02;
          const x = cx + fl.dx + Math.cos(a) * fl.r + Math.cos(slot) * spread + Math.sin(time * 0.3 + i) * 0.8;
          const z = cz + fl.dz + Math.sin(a) * fl.r + Math.sin(slot) * spread;
          const y = fl.h + Math.sin(time * 0.5 + i * 1.7) * 2.5 + (b % 3) * 1.4;
          // Fly along the circle: the tangent is (-sin a, cos a) times the direction of turn.
          const dirx = -Math.sin(a) * Math.sign(fl.w);
          const dirz = Math.cos(a) * Math.sign(fl.w);
          look.set(x - dirx, y + 0.2, z - dirz); // an object's +z faces its target, and the beak is at -z
          o.position.set(x, y, z);
          o.up.set(0, 1, 0);
          o.lookAt(look);
          o.rotateZ(-Math.sign(fl.w) * 0.35); // bank into the turn
          o.scale.setScalar(1.6);
          o.updateMatrix();
          mesh.setMatrixAt(i, m.copy(o.matrix));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
