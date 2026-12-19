/**
 * The sky: stars that twinkle and dim near the horizon, and a moon with seas and craters made from
 * 3D noise on a sphere (no seam, no image file). In day mode the moon becomes the sun.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, Points, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Uniforms } from './common';

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aBright;
  attribute float aPhase;
  attribute vec3 aTint;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDpr;
  uniform float uDay;
  uniform float uStars;
  varying float vA;
  varying float vBig;
  varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.75 + 0.25 * sin(uTime * (0.8 + aPhase * 0.5) * uMotion + aPhase * 30.0);
    float horizon = smoothstep(0.02, 0.22, normalize(position).y); // thick air at the horizon dims a star
    vA = aBright * tw * horizon * (1.0 - uDay) * uStars;
    vBig = step(2.4, aSize);
    vTint = aTint;
    gl_PointSize = aSize * uDpr * (vBig > 0.5 ? 4.0 : 1.0);
  }
`;
const STAR_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  varying float vBig;
  varying vec3 vTint;
  void main() {
    if (vA < 0.004) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    float core = pow(max(1.0 - d, 0.0), vBig > 0.5 ? 6.0 : 1.6);
    float spike = vBig > 0.5 ? pow(max(1.0 - abs(p.x) * 9.0, 0.0), 2.0) * max(1.0 - abs(p.y) * 2.0, 0.0) + pow(max(1.0 - abs(p.y) * 9.0, 0.0), 2.0) * max(1.0 - abs(p.x) * 2.0, 0.0) : 0.0;
    gl_FragColor = vec4(vTint, (core + spike * 0.55) * vA);
  }
`;

export function makeStars(rand: () => number, count: number, uniforms: Uniforms & { uStars: { value: number } }) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const bright = new Float32Array(count);
  const phase = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  const R = 900;
  for (let i = 0; i < count; i++) {
    const az = rand() * Math.PI * 2; // the whole sky: the camera can turn
    const el = Math.asin(rand() * 0.96);
    pos.set([Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, -Math.cos(az) * Math.cos(el) * R], i * 3);
    const q = rand();
    size[i] = q > 0.988 ? 2.6 : 1.0 + q * q * 1.9;
    bright[i] = 0.35 + 0.65 * rand() ** 1.7;
    phase[i] = rand() * 6.28;
    const t = rand(); // blue-white to warm
    tint.set([0.78 + 0.22 * t, 0.86 + 0.1 * t, 1 - 0.28 * t], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  g.setAttribute('aBright', new BufferAttribute(bright, 1));
  g.setAttribute('aPhase', new BufferAttribute(phase, 1));
  g.setAttribute('aTint', new BufferAttribute(tint, 3));
  const pts = new Points(g, new ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  pts.frustumCulled = false;
  pts.renderOrder = -2;
  return pts;
}

const MOON_VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vW;
  varying vec3 vV;
  void main() {
    vP = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = normalize(mat3(modelMatrix) * position);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const MOON_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uSun;
  uniform float uDay;
  varying vec3 vP;
  varying vec3 vW;
  varying vec3 vV;

  float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 17.3), h31(p + 41.7)); }
  float vnoise3(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * vnoise3(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }

  // Craters at one scale: x = bowl (darkens), y = bright rim.
  vec2 craters(vec3 p, float scale, float seed) {
    vec3 q = p * scale + seed;
    vec3 c = floor(q);
    float bowl = 0.0, rim = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 cell = c + vec3(float(x), float(y), float(z));
      if (h31(cell + 9.7) < 0.35) continue; // not every cell has a crater
      float r = 0.18 + 0.30 * h31(cell + 5.1);
      float d = length(q - (cell + h33(cell))) / r;
      bowl = max(bowl, (1.0 - smoothstep(0.0, 0.95, d)) * (0.55 + 0.45 * h31(cell + 2.2)));
      rim = max(rim, smoothstep(0.78, 0.98, d) * (1.0 - smoothstep(0.98, 1.3, d)));
    }
    return vec2(bowl, rim);
  }

  void main() {
    vec3 p = normalize(vP);
    float facing = max(dot(normalize(vW), vV), 0.0);
    // The sun: a white-hot disc, darker and warmer at the edge.
    vec3 sun = mix(vec3(1.0, 0.72, 0.38), vec3(1.25, 1.18, 1.02), pow(facing, 0.45));
    if (uDay > 0.995) { gl_FragColor = vec4(sun, 1.0); return; }

    float sea = smoothstep(0.50, 0.60, fbm(p * 1.9 + 3.0)) * (0.55 + 0.45 * smoothstep(-0.6, 0.5, p.x + 0.2 * p.y));
    float albedo = mix(0.80, 0.40, sea);
    vec2 c1 = craters(p, 3.4, 1.0);
    vec2 c2 = craters(p, 7.8, 4.0);
    vec2 c3 = craters(p, 17.0, 9.0);
    albedo -= (c1.x * 0.20 + c2.x * 0.16 + c3.x * 0.10) * (1.0 - sea * 0.55);
    albedo += (c1.y * 0.14 + c2.y * 0.12 + c3.y * 0.07) * (1.0 - sea * 0.4);
    albedo += (fbm(p * 38.0) - 0.5) * 0.11;
    albedo *= 0.94 + 0.12 * fbm(p * 5.0 + 20.0);

    float ndl = dot(normalize(vW), normalize(uSun));
    // The moon is rough: it stays bright almost to the terminator, then falls off fast.
    float lit = smoothstep(-0.06, 0.20, ndl) * (0.78 + 0.22 * max(ndl, 0.0));
    vec3 moon = vec3(1.0, 0.985, 0.94) * albedo * (0.02 + 0.98 * lit) * 1.12;
    moon += vec3(0.30, 0.42, 0.62) * albedo * 0.045 * (1.0 - lit); // earthshine
    moon *= mix(0.72, 1.0, pow(facing, 0.28));
    gl_FragColor = vec4(mix(moon, sun, uDay), 1.0);
  }
`;

export function makeMoon(radius: number, uniforms: Uniforms) {
  const mat = new ShaderMaterial({
    vertexShader: MOON_VERT,
    fragmentShader: MOON_FRAG,
    uniforms: { uSun: { value: new Vector3(0.62, 0.22, 0.75) }, uDay: uniforms.uDay }
  });
  const moon = new Mesh(new SphereGeometry(radius, 96, 64), mat);
  moon.frustumCulled = false;
  moon.renderOrder = -1;
  return { moon, sunDir: mat.uniforms.uSun.value as Vector3 };
}
