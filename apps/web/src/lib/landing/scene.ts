/**
 * The home page scene: a city at night, drawn with Three.js and no framework.
 * It is decoration. It reads no user data and it makes no network request.
 *
 * What it draws: a layered skyline whose windows light up near the pointer, a real-looking moon,
 * stars, and a construction site with a crane. Colours are written in display space, on purpose:
 * the renderer outputs them unchanged, so the art direction is what the screen shows.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Fog,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer
} from 'three';
import { mulberry32 } from '@form-city/city';

export type SceneOptions = {
  /** Draw one still frame and redraw only on input. For people who ask for less motion. */
  reducedMotion: boolean;
  /** Called when the moon moves on screen, with its centre and radius in CSS pixels. */
  onMoon?: (x: number, y: number, r: number) => void;
  /** Called once, after the first frame is on screen. */
  onReady?: () => void;
};

export type SceneHandle = { dispose: () => void };

const FOG = new Color().setRGB(0.1, 0.15, 0.25, LinearSRGBColorSpace); // the haze at the horizon
const rgb = (r: number, g: number, b: number) => new Color().setRGB(r, g, b, LinearSRGBColorSpace);

// ── Buildings ──────────────────────────────────────────────────────────────────────────────────

const BUILDING_VERT = /* glsl */ `
  attribute float aSeed;
  attribute float aDelay;
  attribute float aDur;
  attribute float aFlat;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec2 vCell;
  flat varying float vSeed;
  flat varying float vFlat;
  flat varying float vFace;
  flat varying float vUp;
  void main() {
    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    bool sideX = abs(normal.x) > 0.5;
    // Window cells come from the full-size box, so a rising building reveals windows and never squashes them.
    vCell = vec2((sideX ? position.z + 0.5 : position.x + 0.5) * (sideX ? sc.z : sc.x), position.y * sc.y);
    vFace = sideX ? 1.0 : 0.0;
    vUp = normal.y > 0.5 ? 1.0 : 0.0;
    vN = normal;
    vSeed = aSeed;
    vFlat = aFlat;
    float t = clamp((uTime - aDelay) / aDur, 0.0, 1.0);
    vec3 p = position;
    p.y *= 1.0 - pow(1.0 - t, 3.0);
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BUILDING_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uMotion;
  uniform vec2 uMouse;
  uniform float uRadius;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uMoonDir;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec2 vCell;
  flat varying float vSeed;
  flat varying float vFlat;
  flat varying float vFace;
  flat varying float vUp;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 N = normalize(vN);
    float dist = length(vWorld - cameraPosition);
    float haze = smoothstep(uFogNear, uFogFar, dist);

    // Walls: dark blue stone. Moonlight rims the roofs and the sides that face the moon.
    vec3 moonCol = vec3(0.55, 0.68, 0.98);
    float lit = max(dot(N, uMoonDir), 0.0);
    vec3 wall = vec3(0.052, 0.072, 0.120) + moonCol * lit * (vUp > 0.5 ? 0.30 : 0.16);
    wall += vec3(0.30, 0.17, 0.08) * 0.07 * (1.0 - smoothstep(0.0, 16.0, vWorld.y)); // street light bounces up the foot of a tower

    vec3 emit = vec3(0.0);
    float wash = 0.0;
    if (vFlat < 0.5 && vUp < 0.5) {
      vec2 cs = vec2(0.9, 1.3);
      vec2 g = vCell / cs;
      vec2 id = floor(g);
      vec2 f = fract(g);
      float fw = max(fwidth(g.x), fwidth(g.y));
      float soft = clamp(fw, 0.02, 0.5);
      vec2 e = vec2(0.17, 0.2);
      vec2 w = smoothstep(e, e + soft, f) * (1.0 - smoothstep(1.0 - e - soft, 1.0 - e, f));
      float mask = mix(0.34, w.x * w.y, 1.0 - smoothstep(0.30, 0.75, fw)); // far away: the average, not a moire
      float salt = vSeed * 1.37 + vFace * 7.1;
      float r = hash(id + salt);
      float r2 = hash(id * 1.7 + salt + 3.3);
      float r3 = hash(id * 2.3 + salt + 9.1);

      // At rest a few windows are on. Near the pointer, many more come on, one by one.
      float rest = step(0.89, r) * (0.8 + 0.2 * sin(uTime * (0.4 + r2 * 1.6) * uMotion + r3 * 40.0));
      float d = distance(gl_FragCoord.xy, uMouse) / uRadius;
      float near = 1.0 - smoothstep(0.0, 1.0, d);
      float cursor = smoothstep(r, r + 0.18, near * 1.05);
      float on = max(rest, cursor * 0.92);

      vec3 warm = vec3(1.0, 0.78, 0.42);
      vec3 amber = vec3(1.0, 0.58, 0.24);
      vec3 pale = vec3(0.82, 0.91, 1.0);
      vec3 colr = r2 < 0.62 ? warm : (r2 < 0.84 ? pale : amber);
      float bright = 0.7 + 0.6 * r3;
      emit = colr * on * bright * mask * 1.7;
      vec2 c = abs(f * 2.0 - 1.0);
      wash = on * pow(max(1.0 - c.x, 0.0) * max(1.0 - c.y, 0.0), 1.4) * 0.22 * (1.0 - smoothstep(0.30, 0.75, fw));
      emit += colr * wash;
      // A soft warm wash on the street side of the pointer.
      wall += vec3(1.0, 0.7, 0.4) * pow(1.0 - smoothstep(0.0, 1.5, d), 2.0) * 0.035;
    }

    vec3 col = wall + emit * (1.0 - haze * 0.75);
    col = mix(col, uFogColor, haze * 0.94);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither: no banding in the dark gradients
    gl_FragColor = vec4(col, 1.0);
  }
`;

type Part = { x: number; z: number; w: number; d: number; h: number; y: number; delay: number; dur: number; flat: boolean; seed: number };

/** Rows from front to back. Far rows are taller, so the skyline layers read as one deep city. */
const ROWS = [
  { z: -6, h: [4, 12], w: [3.6, 7.5], gap: [1.6, 4], delay: 0.0 },
  { z: -20, h: [6, 19], w: [4, 8.5], gap: [1.2, 3.4], delay: 0.14 },
  { z: -36, h: [7, 23], w: [4.5, 9.5], gap: [1, 3], delay: 0.28 },
  { z: -56, h: [8, 26], w: [5, 11], gap: [0.8, 2.6], delay: 0.42 },
  { z: -80, h: [9, 31], w: [6, 13], gap: [0.6, 2.2], delay: 0.56 },
  { z: -108, h: [10, 37], w: [7, 15], gap: [0.5, 1.8], delay: 0.7 }
];
const SITE = { row: 1, x: 12 }; // the construction site: row, and the x it sits nearest to
const FLOOR = 1.22;

function buildCity() {
  const rand = mulberry32(0xf0c17);
  const between = (a: number, b: number) => a + (b - a) * rand();
  const parts: Part[] = [];
  const beacons: { x: number; y: number; z: number; phase: number }[] = [];
  let site: { x: number; z: number; w: number; d: number; top: number } | null = null;

  ROWS.forEach((row, ri) => {
    const reach = 0.5 * 2.6 * Math.tan((17 * Math.PI) / 180) * 2 * (64 - row.z); // half the widest view at this depth
    let x = -reach;
    while (x < reach) {
      const w = between(row.w[0], row.w[1]);
      const d = between(row.w[0], row.w[1]);
      const cx = x + w / 2;
      // The skyline rises to the right and centre, and stays low on the left, where the headline is.
      const env = 0.38 + 0.62 * Math.max(0, Math.sin(((cx / reach) * 0.5 + 0.62) * Math.PI)) ** 0.8;
      let h = between(row.h[0], row.h[1]) * env;
      if (rand() < 0.1) h *= 1.35; // a few towers stand out
      h = Math.max(row.h[0] * 0.6, Math.round(h / FLOOR) * FLOOR);
      const delay = 0.15 + row.delay + ((cx + reach) / (2 * reach)) * 1.1 + rand() * 0.18;
      const dur = 0.9 + h / 45;
      const isSite = ri === SITE.row && !site && cx >= SITE.x;
      const z = row.z + between(-2, 2);
      parts.push({ x: cx, z, w, d, h, y: 0, delay, dur, flat: false, seed: rand() * 100 });
      if (isSite) site = { x: cx, z, w, d, top: h };

      if (!isSite && rand() < 0.55) {
        const ch = h * between(0.07, 0.16);
        parts.push({ x: cx, z, w: w * 0.62, d: d * 0.62, h: ch, y: h, delay: delay + dur * 0.85, dur: 0.5, flat: false, seed: rand() * 100 });
        if (rand() < 0.45) parts.push({ x: cx, z, w: 0.28, d: 0.28, h: ch * 2.2, y: h + ch, delay: delay + dur + 0.3, dur: 0.5, flat: true, seed: 0 });
      } else if (!isSite && rand() < 0.25) {
        parts.push({ x: cx, z, w: 0.3, d: 0.3, h: between(2.5, 6), y: h, delay: delay + dur, dur: 0.5, flat: true, seed: 0 });
      }
      if (!isSite && h > row.h[1] * 0.78 && ri < 5 && rand() < 0.6) beacons.push({ x: cx, y: h + 3, z, phase: rand() * 6 });
      x += w + between(row.gap[0], row.gap[1]);
    }
  });
  return { parts, beacons, site: site as { x: number; z: number; w: number; d: number; top: number } | null };
}

function makeBuildings(uniforms: Record<string, { value: unknown }>, parts: Part[]) {
  const geo = new BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const n = parts.length;
  const mesh = new InstancedMesh(
    geo,
    new ShaderMaterial({ vertexShader: BUILDING_VERT, fragmentShader: BUILDING_FRAG, uniforms }),
    n
  );
  const seed = new Float32Array(n);
  const delay = new Float32Array(n);
  const dur = new Float32Array(n);
  const flat = new Float32Array(n);
  const m = new Matrix4();
  parts.forEach((p, i) => {
    m.makeScale(p.w, p.h, p.d).setPosition(p.x, p.y, p.z);
    mesh.setMatrixAt(i, m);
    seed[i] = p.seed;
    delay[i] = p.delay;
    dur[i] = p.dur;
    flat[i] = p.flat ? 1 : 0;
  });
  geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
  geo.setAttribute('aDelay', new InstancedBufferAttribute(delay, 1));
  geo.setAttribute('aDur', new InstancedBufferAttribute(dur, 1));
  geo.setAttribute('aFlat', new InstancedBufferAttribute(flat, 1));
  mesh.frustumCulled = false;
  return mesh;
}

// ── Construction site: a frame on top of one tower, and a tower crane beside it ──────────────────

function lineGeometry(segs: number[][]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(segs.flat()), 3));
  return g;
}

function makeSite(site: { x: number; z: number; w: number; d: number; top: number }) {
  const group = new Group();
  const hw = site.w / 2;
  const hd = site.d / 2;

  // Open frame: four columns, a plate at every floor, and braces on the front.
  const frameFloors = 6;
  const top = site.top + frameFloors * FLOOR;
  const frame: number[][] = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) frame.push([sx * hw, site.top, sz * hd, sx * hw, top, sz * hd]);
  for (let i = 0; i <= frameFloors; i++) {
    const y = site.top + i * FLOOR;
    frame.push([-hw, y, hd, hw, y, hd], [hw, y, hd, hw, y, -hd], [hw, y, -hd, -hw, y, -hd], [-hw, y, -hd, -hw, y, hd]);
    if (i < frameFloors) frame.push(i % 2 ? [-hw, y, hd, hw, y + FLOOR, hd] : [hw, y, hd, -hw, y + FLOOR, hd]);
  }
  const frameMat = new LineBasicMaterial({ color: rgb(1, 0.62, 0.24), transparent: true, opacity: 0.85, fog: false });
  const frameLines = new LineSegments(lineGeometry(frame), frameMat);
  frameLines.position.set(site.x, 0, site.z);
  group.add(frameLines);

  // Crane: a lattice mast, a jib that turns, a counterweight, and a load on a cable.
  const mastH = top + 9;
  const cx = site.x + hw + 3.2;
  const cz = site.z + hd * 0.4;
  const s = 0.75;
  const mast: number[][] = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mast.push([sx * s, 0, sz * s, sx * s, mastH, sz * s]);
  for (let y = 0, k = 0; y < mastH; y += 2 * s, k++) {
    mast.push([-s, y, s, s, y, s], [s, y, s, s, y, -s], [s, y, -s, -s, y, -s], [-s, y, -s, -s, y, s]);
    mast.push(k % 2 ? [-s, y, s, s, y + 2 * s, s] : [s, y, s, -s, y + 2 * s, s]);
    mast.push(k % 2 ? [s, y, s, s, y + 2 * s, -s] : [s, y, -s, s, y + 2 * s, s]);
  }
  const lattice = new LineBasicMaterial({ color: rgb(0.38, 0.47, 0.62), transparent: true, opacity: 0.95 });
  const mastLines = new LineSegments(lineGeometry(mast), lattice);
  mastLines.position.set(cx, 0, cz);
  group.add(mastLines);

  const jib = new Group();
  jib.position.set(cx, mastH, cz);
  const front = 19;
  const back = 7;
  const j: number[][] = [];
  for (const y of [0.1, 1.5]) j.push([-back, y, 0, front, y, 0]);
  for (let x = -back; x < front; x += 1.6) j.push([x, 0.1, 0, x + 0.8, 1.5, 0], [x + 0.8, 1.5, 0, x + 1.6, 0.1, 0]);
  j.push([0, 6.5, 0, front, 1.5, 0], [0, 6.5, 0, -back, 1.5, 0], [0, 1.5, 0, 0, 6.5, 0]);
  const jibLines = new LineSegments(lineGeometry(j), lattice);
  jib.add(jibLines);
  const weight = new Mesh(new BoxGeometry(2.4, 2, 1.6), new MeshBasicMaterial({ color: rgb(0.2, 0.26, 0.38) }));
  weight.position.set(-back + 1.4, 0.6, 0);
  jib.add(weight);
  // The load hangs on a cable and sways a little.
  const load = new Group();
  load.position.set(13, 0, 0);
  const cable = new LineSegments(lineGeometry([[0, 0, 0, 0, -9, 0]]), new LineBasicMaterial({ color: rgb(0.5, 0.58, 0.72) }));
  const block = new Mesh(new BoxGeometry(2.2, 1.1, 1.1), new MeshBasicMaterial({ color: rgb(1, 0.62, 0.24), fog: false }));
  block.position.set(0, -9.6, 0);
  load.add(cable, block);
  jib.add(load);
  group.add(jib);

  return { group, jib, load, beacon: { x: cx, y: mastH + 6.8, z: cz }, tip: { x: cx, y: mastH + 0.8, z: cz, reach: front } };
}

// ── Ground: dark streets in a grid, fading into the haze ────────────────────────────────────────

const GROUND_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const GROUND_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec2 uMouse;
  uniform float uRadius;
  varying vec3 vWorld;
  void main() {
    vec2 g = vWorld.xz / 16.0;
    vec2 f = abs(fract(g - 0.5) - 0.5) / fwidth(g);
    float line = 1.0 - min(min(f.x, f.y), 1.0);
    float d = distance(gl_FragCoord.xy, uMouse) / uRadius;
    float glow = 1.0 - smoothstep(0.0, 1.4, d);
    float haze = smoothstep(uFogNear * 0.5, uFogFar, length(vWorld - cameraPosition));
    vec3 col = vec3(0.022, 0.032, 0.056) + vec3(1.0, 0.66, 0.3) * line * (0.09 + 0.2 * glow);
    col = mix(col, uFogColor, haze * 0.9);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ── Beacons: red aircraft lights that blink ──────────────────────────────────────────────────────

const BEACON_VERT = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDpr;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float k = 0.5 + 0.5 * sin(uTime * 2.2 * uMotion + aPhase);
    vA = mix(0.25, 1.0, smoothstep(0.35, 0.8, k));
    gl_PointSize = (5.0 + 5.0 * vA) * uDpr;
  }
`;
const BEACON_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(1.0 - d, 0.0), 2.0) * vA;
    gl_FragColor = vec4(1.0, 0.25, 0.2, a);
  }
`;

// ── Stars ────────────────────────────────────────────────────────────────────────────────────────

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aBright;
  attribute float aPhase;
  attribute vec3 aTint;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDpr;
  varying float vA;
  varying float vBig;
  varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.78 + 0.22 * sin(uTime * (0.8 + aPhase * 0.5) * uMotion + aPhase * 30.0);
    float horizon = smoothstep(0.0, 0.2, normalize(position).y); // thick air at the horizon dims a star
    vA = aBright * tw * horizon;
    vBig = step(2.2, aSize);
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
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    float core = pow(max(1.0 - d, 0.0), vBig > 0.5 ? 6.0 : 1.6);
    float cross = vBig > 0.5 ? pow(max(1.0 - abs(p.x) * 9.0, 0.0), 2.0) * max(1.0 - abs(p.y) * 2.0, 0.0) + pow(max(1.0 - abs(p.y) * 9.0, 0.0), 2.0) * max(1.0 - abs(p.x) * 2.0, 0.0) : 0.0;
    float a = (core + cross * 0.55) * vA;
    gl_FragColor = vec4(vTint, a);
  }
`;

function makeStars(rand: () => number, count: number, uniforms: Record<string, { value: unknown }>) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const bright = new Float32Array(count);
  const phase = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  const R = 520;
  for (let i = 0; i < count; i++) {
    const az = (rand() - 0.5) * Math.PI * 1.1; // around the view direction (-z)
    const el = Math.asin(rand() * 0.82); // more stars high up than at the horizon
    pos.set([Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, -Math.cos(az) * Math.cos(el) * R], i * 3);
    const q = rand();
    size[i] = q > 0.985 ? 2.6 : 1.1 + q * q * 2.0;
    bright[i] = 0.4 + 0.6 * rand() ** 1.6;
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
  const mat = new ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const pts = new Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

// ── Moon: craters and seas from 3D noise on a sphere, so there is no seam and no image file ─────

const MOON_VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vW;
  void main() {
    vP = position;
    vW = normalize(mat3(modelMatrix) * position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const MOON_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uSun;
  varying vec3 vP;
  varying vec3 vW;

  float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 17.3), h31(p + 41.7)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }

  // Craters at one scale: x = bowl (darkens), y = bright rim.
  vec2 craters(vec3 p, float scale, float seed) {
    vec3 q = p * scale + seed;
    vec3 c = floor(q);
    float bowl = 0.0, rim = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 cell = c + vec3(float(x), float(y), float(z));
      vec3 o = h33(cell);
      float r = 0.18 + 0.30 * h31(cell + 5.1);
      if (h31(cell + 9.7) < 0.35) continue; // not every cell has a crater
      float d = length(q - (cell + o)) / r;
      bowl = max(bowl, (1.0 - smoothstep(0.0, 0.95, d)) * (0.55 + 0.45 * h31(cell + 2.2)));
      rim = max(rim, smoothstep(0.78, 0.98, d) * (1.0 - smoothstep(0.98, 1.3, d)));
    }
    return vec2(bowl, rim);
  }

  void main() {
    vec3 p = normalize(vP);
    // Seas: large dark plains. Highlands: bright and pitted.
    float sea = smoothstep(0.50, 0.60, fbm(p * 1.9 + 3.0)) * (0.55 + 0.45 * smoothstep(-0.6, 0.5, p.x + 0.2 * p.y));
    float albedo = mix(0.80, 0.40, sea);
    vec2 c1 = craters(p, 3.4, 1.0);
    vec2 c2 = craters(p, 7.8, 4.0);
    vec2 c3 = craters(p, 17.0, 9.0);
    float pit = c1.x * 0.20 + c2.x * 0.16 + c3.x * 0.10;
    float rim = c1.y * 0.14 + c2.y * 0.12 + c3.y * 0.07;
    albedo = albedo - pit * (1.0 - sea * 0.55) + rim * (1.0 - sea * 0.4);
    albedo += (fbm(p * 38.0) - 0.5) * 0.11; // fine grain
    albedo *= 0.94 + 0.12 * fbm(p * 5.0 + 20.0);

    vec3 N = normalize(vW);
    float ndl = dot(N, normalize(uSun));
    // The moon is rough: it stays bright almost to the terminator, then falls off fast.
    float lit = smoothstep(-0.06, 0.20, ndl) * (0.78 + 0.22 * max(ndl, 0.0));
    vec3 tone = vec3(1.0, 0.985, 0.94);
    vec3 col = tone * albedo * (0.02 + 0.98 * lit) * 1.12;
    col += vec3(0.30, 0.42, 0.62) * albedo * 0.045 * (1.0 - lit); // light from the earth on the dark side
    float limb = pow(max(normalize(vP).z, 0.0), 0.28); // the edge is a little darker
    col *= mix(0.72, 1.0, limb);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function makeMoon(radius: number) {
  const mat = new ShaderMaterial({
    vertexShader: MOON_VERT,
    fragmentShader: MOON_FRAG,
    uniforms: { uSun: { value: new Vector3(0.62, 0.22, 0.75) } } // a waxing moon: the right side is lit
  });
  const moon = new Mesh(new SphereGeometry(radius, 96, 64), mat);
  moon.frustumCulled = false;
  return moon;
}

// ── The loop ─────────────────────────────────────────────────────────────────────────────────────

export function startScene(canvas: HTMLCanvasElement, opts: SceneOptions): SceneHandle {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // colours below are display colours
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  scene.fog = new Fog(FOG, 70, 190);
  const camera = new PerspectiveCamera(34, 1, 0.5, 1400);
  const motion = opts.reducedMotion ? 0 : 1;

  const city = buildCity();
  const shared = {
    uTime: { value: 0 },
    uMotion: { value: motion },
    uDpr: { value: 1 },
    uMouse: { value: new Vector2(-9999, -9999) },
    uRadius: { value: 200 },
    uFogColor: { value: new Vector3(0.1, 0.15, 0.25) },
    uFogNear: { value: 70 },
    uFogFar: { value: 190 },
    uMoonDir: { value: new Vector3(0.55, 0.6, -0.55).normalize() }
  };
  const buildings = makeBuildings(shared, city.parts);
  scene.add(buildings);

  let site: ReturnType<typeof makeSite> | null = null;
  if (city.site) {
    site = makeSite(city.site);
    scene.add(site.group);
  }

  // Beacons: tall towers, the crane mast top and the jib tip. The jib tip moves, so it is updated each frame.
  const lights = [...city.beacons];
  if (site) lights.push({ ...site.beacon, phase: 1.3 }, { x: 0, y: 0, z: 0, phase: 0.2 });
  const beaconPos = new Float32Array(lights.length * 3);
  const beaconPhase = new Float32Array(lights.length);
  lights.forEach((b, i) => {
    beaconPos.set([b.x, b.y, b.z], i * 3);
    beaconPhase[i] = b.phase;
  });
  const bg = new BufferGeometry();
  const beaconAttr = new BufferAttribute(beaconPos, 3);
  bg.setAttribute('position', beaconAttr);
  bg.setAttribute('aPhase', new BufferAttribute(beaconPhase, 1));
  const beacons = new Points(
    bg,
    new ShaderMaterial({ vertexShader: BEACON_VERT, fragmentShader: BEACON_FRAG, uniforms: shared, transparent: true, depthWrite: false, blending: AdditiveBlending })
  );
  beacons.frustumCulled = false;
  scene.add(beacons);

  const ground = new Mesh(new PlaneGeometry(900, 900), new ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms: shared }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, -150);
  ground.frustumCulled = false;
  scene.add(ground);

  const starCount = Math.min(4800, Math.round((innerWidth * innerHeight) / 300) + 1800);
  const stars = makeStars(mulberry32(0x57a25), starCount, shared);
  scene.add(stars);

  const MOON_R = 420;
  const moonRadius = MOON_R * Math.tan((3.3 * Math.PI) / 180);
  const moon = makeMoon(moonRadius);
  scene.add(moon);

  // Where the camera looks and where the moon is, as directions that do not change with size.
  const target = new Vector3(0, 14, 0);
  const moonDir = new Vector3();
  const tmp = new Vector3();

  // Pointer: the real one if it moved lately, otherwise a slow sweep along the skyline.
  const pointer = { x: 0.5, y: 0.6, at: -1e9, inside: false };
  const smooth = { x: 0.5, y: 0.6 }; // for the lights
  const look = { x: 0, y: 0 }; // for the camera
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / r.width;
    pointer.y = (e.clientY - r.top) / r.height;
    pointer.at = performance.now() / 1000;
    pointer.inside = true;
    wake();
  };
  const onLeave = () => {
    pointer.inside = false;
    wake();
  };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);

  let width = 1;
  let height = 1;
  let dpr = 1;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width));
    height = Math.max(1, Math.round(r.height));
    const budget = Math.sqrt(3.4e6 / (width * height));
    dpr = Math.max(1, Math.min(devicePixelRatio || 1, 2, budget));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    // A tall, narrow window gets a wider lens and a longer view, so the skyline still fits.
    const portrait = Math.max(0, 1.25 - aspect);
    camera.fov = 34 + 20 * Math.min(portrait, 0.9);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    shared.uDpr.value = dpr;
    shared.uRadius.value = Math.min(width, height) * 0.3 * dpr;
    // The moon sits upper right on a wide screen and higher on a tall one.
    const ndc = new Vector3(aspect > 1 ? 0.2 : 0.42, aspect > 1 ? 0.46 : 0.34, 0.5);
    camera.position.set(0, 9, 58);
    target.x = portrait * 10;
    camera.lookAt(target);
    camera.updateMatrixWorld();
    moonDir.copy(ndc.unproject(camera)).sub(camera.position).normalize();
    wake();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  let raf = 0;
  let last = 0;
  let t0 = -1;
  let frames = 0;
  let slow = 0;
  let ready = false;
  let alive = true;
  let animating = true;

  const frame = (now: number) => {
    raf = 0;
    if (!alive) return;
    const sec = now / 1000;
    if (t0 < 0) t0 = sec;
    const dt = Math.min(0.1, last ? sec - last : 0.016);
    last = sec;
    const run = motion ? sec - t0 : 99; // 99: the city stands, no rise to wait for
    shared.uTime.value = run;

    // Pointer or sweep.
    const idle = !pointer.inside || sec - pointer.at > 3.5;
    let px = pointer.x;
    let py = pointer.y;
    if (idle && motion) {
      px = 0.5 + 0.36 * Math.sin(run * 0.23 + 0.6);
      py = 0.7 + 0.1 * Math.sin(run * 0.41 + 1.3);
    } else if (idle) {
      px = -9;
      py = -9;
    }
    const k = motion ? 1 - Math.exp(-dt * 9) : 1;
    smooth.x += (px - smooth.x) * k;
    smooth.y += (py - smooth.y) * k;
    shared.uMouse.value.set(smooth.x * width * dpr, (1 - smooth.y) * height * dpr);

    // Camera: a slow push in at the start, then a drift, and a small turn toward the pointer.
    const lk = motion ? 1 - Math.exp(-dt * 2.2) : 1;
    look.x += ((pointer.inside ? pointer.x - 0.5 : 0) - look.x) * lk;
    look.y += ((pointer.inside ? pointer.y - 0.5 : 0) - look.y) * lk;
    const intro = motion ? 1 - Math.pow(1 - Math.min(1, run / 4.2), 3) : 1;
    const drift = motion ? Math.sin(run * 0.07) : 0;
    camera.position.set(look.x * 3.2 + drift * 2.2, 9 + (1 - intro) * -3.2 - look.y * 1.2, 58 + (1 - intro) * 16);
    tmp.set(target.x + look.x * 1.6 + drift * 0.8, 14 - look.y * 1.2, 0);
    camera.lookAt(tmp);
    camera.updateMatrixWorld();

    // Sky objects keep their direction from the camera.
    moon.position.copy(camera.position).addScaledVector(moonDir, MOON_R);
    moon.rotation.y = motion ? Math.sin(run * 0.03) * 0.06 : 0;
    stars.position.copy(camera.position);
    if (opts.onMoon) {
      tmp.copy(moon.position).project(camera);
      const rpx = ((moonRadius / (MOON_R * Math.tan((camera.fov * Math.PI) / 360))) * height) / 2;
      opts.onMoon((tmp.x * 0.5 + 0.5) * width, (1 - (tmp.y * 0.5 + 0.5)) * height, rpx);
    }

    if (site) {
      const sway = motion ? Math.sin(run * 0.16) : 0.3;
      site.jib.rotation.y = -0.35 + sway * 0.9;
      site.load.rotation.z = motion ? Math.sin(run * 0.9) * 0.012 : 0;
      // The jib tip beacon is the last light.
      const i = lights.length - 1;
      const a = site.jib.rotation.y;
      beaconAttr.setXYZ(i, site.tip.x + Math.cos(a) * site.tip.reach, site.tip.y, site.tip.z - Math.sin(a) * site.tip.reach);
      beaconAttr.needsUpdate = true;
    }

    renderer.render(scene, camera);
    frames++;
    canvas.dataset.frames = String(frames);
    if (!ready) {
      ready = true;
      canvas.dataset.ready = 'true';
      opts.onReady?.();
    }

    // If the machine is slow for a while, draw fewer pixels.
    if (motion && dt > 0.034) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 50 && dpr > 1) {
      slow = 0;
      dpr = Math.max(1, dpr * 0.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      shared.uDpr.value = dpr;
      shared.uRadius.value = Math.min(width, height) * 0.3 * dpr;
    }

    // With reduced motion, draw again only while the lights are catching up to the pointer.
    animating = motion !== 0 || Math.abs(px - smooth.x) > 0.001 || Math.abs(py - smooth.y) > 0.001;
    if (animating) raf = requestAnimationFrame(frame);
  };

  function wake() {
    if (!raf && alive) raf = requestAnimationFrame(frame);
  }
  wake();

  return {
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
