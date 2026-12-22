/**
 * Birds, in day mode only: flocks that wheel over the part of the city the camera looks at.
 * Each bird is one small mesh with two wings. The wings flap in the vertex shader, so the CPU only moves the flock.
 */
import { BufferAttribute, BufferGeometry, ConeGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, ShaderMaterial, SphereGeometry, Vector3, type Camera } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, type Uniforms } from './common';

const VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aKind;
  attribute float aSpan;
  attribute vec3 aColor;
  attribute vec3 aDark;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vColor;
  void main() {
    vec3 p = position;
    // Some of the time the bird beats its wings, some of the time it glides.
    float amp = 0.35 + 0.65 * smoothstep(-0.3, 0.5, sin(uTime * 0.37 + aPhase * 40.0));
    float beat = sin(uTime * (5.5 + aPhase * 1.5) + aPhase * 6.283 - aSpan * 1.5); // the tip trails the shoulder
    float lift = beat * amp * pow(aSpan, 1.25) * 0.95;
    p.y += lift + (1.0 - amp) * pow(aSpan, 1.5) * 0.12; // a glide holds the wings in a shallow vee
    p.z += aSpan * aSpan * (0.18 + 0.2 * amp * beat); // the tips sweep back as they come down
    vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    vColor = mix(aColor, aDark, aKind);
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vColor;
  ${GLSL_COMMON}
  void main() {
    if (uDay < 0.02) discard;
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    // Sun from above and behind, sky light from all round, and a little light through the wing.
    float sun = max(dot(n, normalize(uLightDir)), 0.0);
    float sky = 0.5 + 0.5 * n.y;
    vec3 col = vColor * (0.5 * sky + 0.55 * sun + 0.2);
    gl_FragColor = vec4(fogged(col, vWorld, uFogColor, uFogNear * 0.8, uFogFar * 0.9), clamp((uDay - 0.02) * 3.0, 0.0, 1.0));
  }
`;

/** A gull-like bird, beak toward -z: a body, a head with a beak, a fan tail, and two long swept wings. */
function birdGeometry() {
  const parts: BufferGeometry[] = [];
  const finish = (g: BufferGeometry, color: [number, number, number], dark: [number, number, number], span = 0) => {
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const fill = (c: [number, number, number]) => new BufferAttribute(new Float32Array(Array.from({ length: n }, () => c).flat()), 3);
    g.setAttribute('aColor', fill(color));
    g.setAttribute('aDark', fill(dark));
    g.setAttribute('aSpan', new BufferAttribute(new Float32Array(n).fill(span), 1));
    parts.push(g);
  };
  const white: [number, number, number] = [0.96, 0.96, 0.94];
  const grey: [number, number, number] = [0.62, 0.66, 0.72];
  const ink: [number, number, number] = [0.07, 0.07, 0.08];
  // Dark birds (crows, swifts): one dark tone all over.
  const crow: [number, number, number] = [0.1, 0.11, 0.13];

  finish(new SphereGeometry(1, 10, 7).scale(0.16, 0.15, 0.52), white, crow);
  finish(new SphereGeometry(1, 8, 6).scale(0.1, 0.1, 0.11).translate(0, 0.05, -0.52), white, crow);
  finish(new ConeGeometry(0.028, 0.16, 6).rotateX(-Math.PI / 2).translate(0, 0.04, -0.7), [0.95, 0.72, 0.18], crow);
  // Wings: strips along the span. The chord narrows toward the tip, and the tip is swept back and black.
  const N = 7;
  for (const side of [-1, 1]) {
    const pos: number[] = [], col: number[] = [], dark: number[] = [], span: number[] = [], nor: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = side * (0.1 + t * 1.65);
      const lead = -0.16 + t * t * 0.5;
      const chord = 0.52 * (1 - 0.74 * Math.pow(t, 1.3)) + 0.04;
      // A shallow vee, and a gentle curve at the wrist.
      const y = 0.03 + t * 0.06;
      pos.push(x, y, lead, x, y, lead + chord);
      const tip = t > 0.72 ? Math.min(1, (t - 0.72) / 0.18) : 0;
      const c = [0, 1, 2].map((k) => grey[k] * (1 - tip) + ink[k] * tip);
      col.push(...c, ...(i > 0 && t > 0.72 ? c : c));
      dark.push(...crow, ...crow);
      span.push(t, t);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    g.setAttribute('aColor', new BufferAttribute(new Float32Array(col), 3));
    g.setAttribute('aDark', new BufferAttribute(new Float32Array(dark), 3));
    g.setAttribute('aSpan', new BufferAttribute(new Float32Array(span), 1));
    g.setIndex(idx);
    parts.push(g);
  }

  // Primary feathers: four black "fingers" fanned out behind the tip of each wing, so the wing ends in feathers, not in a point.
  for (const side of [-1, 1]) {
    const t0 = 0.7;
    const x0 = side * (0.1 + t0 * 1.65);
    const lead0 = -0.16 + t0 * t0 * 0.5;
    const chord0 = 0.52 * (1 - 0.74 * Math.pow(t0, 1.3)) + 0.04;
    for (let f = 0; f < 4; f++) {
      const spread = f / 3;
      const tipX = side * (1.9 + 0.05 * (1 - spread));
      const tipZ = lead0 + chord0 * (0.2 + spread * 0.85) + 0.18 + spread * 0.2;
      const pos = [x0, 0.06, lead0 + chord0 * (0.15 + spread * 0.7), x0, 0.06, lead0 + chord0 * (0.3 + spread * 0.7), tipX, 0.1, tipZ];
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
      g.setAttribute('aColor', new BufferAttribute(new Float32Array([...ink, ...ink, ...ink]), 3));
      g.setAttribute('aDark', new BufferAttribute(new Float32Array([...crow, ...crow, ...crow]), 3));
      g.setAttribute('aSpan', new BufferAttribute(new Float32Array([t0, t0, 1.02]), 1));
      g.setIndex([0, 1, 2]);
      parts.push(g);
    }
  }
  // Tail feathers: five narrow blades fanned out behind the body.
  for (let f = -2; f <= 2; f++) {
    const a = f * 0.13;
    const pos = [-0.025, 0.0, 0.42, 0.025, 0.0, 0.42, Math.sin(a) * 0.5, 0.0, 0.42 + Math.cos(a) * 0.5];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    const c = f % 2 ? [0.82, 0.83, 0.85] : [0.95, 0.95, 0.94];
    g.setAttribute('aColor', new BufferAttribute(new Float32Array([...c, ...c, ...c]), 3));
    g.setAttribute('aDark', new BufferAttribute(new Float32Array([...crow, ...crow, ...crow]), 3));
    g.setAttribute('aSpan', new BufferAttribute(new Float32Array(3), 1));
    g.setIndex([0, 1, 2]);
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

const FLOCKS = 10;
const PER = 16;
/** When day comes, each flock starts this far to one side of the screen and flies in over ENTRY seconds, one flock after another. */
const FAR = 520;
const ENTRY = 11;
const STAGGER = 0.6;
/** The sky repeats every this many units, so there are birds wherever you go. A flock jumps only when it is half of it away, a few pixels big. */
const SKY = 900;
const wrap = (v: number, centre: number) => v - Math.round((v - centre) / SKY) * SKY;

export function makeBirds(rand: () => number, uniforms: Uniforms) {
  const n = FLOCKS * PER;
  const geo = birdGeometry();
  const phase = new Float32Array(n);
  const kind = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    phase[i] = rand();
    kind[i] = Math.floor(i / PER) % 3 === 0 ? 1 : 0; // one flock in three is dark
  }
  geo.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  geo.setAttribute('aKind', new InstancedBufferAttribute(kind, 1));
  const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, side: 2 });
  const mesh = new InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.visible = false;

  // Each flock has its own path in the world: a circle that drifts its own way. The camera has no part in it.
  const flocks = Array.from({ length: FLOCKS }, (_, f) => {
    const heading = rand() * 6.28, drift = 2 + rand() * 4;
    return {
      r: 40 + rand() * 80, // the circle the flock flies
      h: 45 + rand() * 85,
      w: (0.07 + rand() * 0.08) * (f % 2 ? 1 : -1), // radians a second, and which way
      a: rand() * 6.28,
      x: (rand() * 2 - 1) * 220, // where the circle starts, round the first view
      z: -80 + (rand() * 2 - 1) * 220,
      vx: Math.cos(heading) * drift,
      vz: Math.sin(heading) * drift
    };
  });
  const o = new Object3D();
  const look = new Vector3();
  const m = new Matrix4();
  const right = new Vector3();
  const before = new Float32Array(n * 2); // where each bird was, to point its beak the way it moves
  let since = 0; // seconds since day came
  return {
    mesh,
    /** Fly the flocks along their paths. (cx, cz) is only used to pick the nearest copy of the sky. `camera` says where off screen is. */
    update(dt: number, time: number, cx: number, cz: number, day: number, camera: Camera) {
      const show = day > 0.02;
      const arriving = show && !mesh.visible; // day has just come
      mesh.visible = show;
      if (!show) return;
      if (arriving) {
        since = 0;
        right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize(); // the way in is fixed for this day
      } else since += dt;
      for (let f = 0; f < FLOCKS; f++) {
        const fl = flocks[f];
        fl.a += fl.w * dt;
        fl.x += fl.vx * dt;
        fl.z += fl.vz * dt;
        const hx = wrap(fl.x, cx), hz = wrap(fl.z, cz);
        const k = Math.min(1, Math.max(0, (since - f * STAGGER) / ENTRY));
        const left = (1 - k) * (1 - k) * FAR * (f % 2 ? 1 : -1); // eases in: fast far away, gentle on arrival
        for (let b = 0; b < PER; b++) {
          const i = f * PER + b;
          // Each bird has its own place in the flock, and drifts a little.
          const slot = ((i * 2.399) % 6.28);
          const spread = 4 + (b % 5) * 2.6;
          const a = fl.a + (b - PER / 2) * 0.02;
          const x = hx + Math.cos(a) * fl.r + Math.cos(slot) * spread + Math.sin(time * 0.3 + i) * 0.8 + right.x * left;
          const z = hz + Math.sin(a) * fl.r + Math.sin(slot) * spread + right.z * left;
          const y = fl.h + Math.sin(time * 0.5 + i * 1.7) * 2.5 + (b % 3) * 1.4;
          // On its circle a bird heads along the tangent, (-sin a, cos a) times the turn. On the way in it heads where it moves.
          let dirx = -Math.sin(a) * fl.w * fl.r + fl.vx;
          let dirz = Math.cos(a) * fl.w * fl.r + fl.vz;
          if (k < 1) {
            const vx = arriving ? -right.x * Math.sign(left) : x - before[i * 2];
            const vz = arriving ? -right.z * Math.sign(left) : z - before[i * 2 + 1];
            const len = Math.hypot(vx, vz);
            if (len > 1e-6) {
              dirx = vx / len;
              dirz = vz / len;
            }
          }
          before[i * 2] = x;
          before[i * 2 + 1] = z;
          look.set(x - dirx, y + 0.2, z - dirz); // an object's +z faces its target, and the beak is at -z
          o.position.set(x, y, z);
          o.up.set(0, 1, 0);
          o.lookAt(look);
          o.rotateZ(-Math.sign(fl.w) * 0.35); // bank into the turn
          o.scale.setScalar(1.7);
          o.updateMatrix();
          mesh.setMatrixAt(i, m.copy(o.matrix));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
