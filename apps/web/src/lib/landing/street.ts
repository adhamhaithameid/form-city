/**
 * Street level: the ground (asphalt, lane marks, crossings, tiled sidewalks, paved squares, lamp light),
 * street lamps, cars with head and tail lights, and people on the sidewalks.
 * The road grid is the one in common.ts, so the ground shader draws it from the world position alone.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import { GLSL_COMMON, PITCH, ROAD, WALK, h2, rgb, roadCentre, type Uniforms } from './common';

const LAMP_GAP = 14;
const LAMP_OFF = 4.0; // lamp head, from the road centre line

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
  uniform float uDay;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec3 vWorld;
  ${GLSL_COMMON}

  // A thin line, smooth at any distance.
  float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }

  void main() {
    vec2 p = vWorld.xz;
    float P = ${PITCH.toFixed(1)};
    // Distance across each road: du for roads along z (avenues), dv for roads along x (streets).
    float u = mod(p.x, P) - P * 0.5;
    float v = mod(p.y, P) - P * 0.5;
    float du = abs(u), dv = abs(v);
    bool avenue = du < ${ROAD.toFixed(1)};
    bool street = dv < ${ROAD.toFixed(1)};
    float day = uDay;
    vec3 col;

    if (avenue || street) {
      // Asphalt: grain, patches, and worn tyre tracks.
      float grain = vnoise(p * 9.0) * 0.5 + vnoise(p * 1.3) * 0.5;
      col = mix(vec3(0.05, 0.055, 0.065), vec3(0.32, 0.33, 0.35), day) * (0.82 + 0.3 * grain);
      float lane = avenue && !street ? du : (street && !avenue ? dv : 9.0);
      col *= 1.0 - 0.08 * line(abs(lane) - 1.6, 0.35);
      vec3 yellow = mix(vec3(0.45, 0.36, 0.12), vec3(0.85, 0.68, 0.2), day);
      vec3 white = mix(vec3(0.38, 0.4, 0.44), vec3(0.86, 0.86, 0.84), day);
      if (avenue && !street) {
        col = mix(col, yellow, max(line(u - 0.1, 0.045), line(u + 0.1, 0.045)));
        col = mix(col, white, line(du - 3.0, 0.05));
        // Crossings where the avenue meets a cross street's sidewalk.
        float zebra = step(0.5, fract(p.x * 1.25)) * step(${ROAD.toFixed(1)} + 0.3, dv) * step(dv, ${WALK.toFixed(1)} - 0.2);
        col = mix(col, white, zebra * step(du, 2.8));
      }
      if (street && !avenue) {
        col = mix(col, yellow, max(line(v - 0.1, 0.045), line(v + 0.1, 0.045)));
        col = mix(col, white, line(dv - 3.0, 0.05));
        float zebra = step(0.5, fract(p.y * 1.25)) * step(${ROAD.toFixed(1)} + 0.3, du) * step(du, ${WALK.toFixed(1)} - 0.2);
        col = mix(col, white, zebra * step(dv, 2.8));
      }
    } else if (du < ${WALK.toFixed(1)} || dv < ${WALK.toFixed(1)}) {
      // Sidewalk: square slabs with grout, a curb at the road.
      vec2 t = p / 0.62;
      vec2 tf = abs(fract(t) - 0.5);
      float grout = 1.0 - smoothstep(0.44, 0.5, max(tf.x, tf.y) + fwidth(t.x) * 0.5);
      float slab = hash(floor(t));
      col = mix(vec3(0.09, 0.095, 0.11), vec3(0.58, 0.57, 0.55), day) * (0.9 + 0.14 * slab) * (0.82 + 0.18 * grout);
      float curb = min(du, dv);
      col *= 1.0 + 0.35 * line(curb - ${ROAD.toFixed(1)} - 0.12, 0.1);
    } else {
      // Inside a block: large pavers.
      vec2 t = p / 1.4;
      vec2 tf = abs(fract(t) - 0.5);
      float joint = 1.0 - smoothstep(0.46, 0.5, max(tf.x, tf.y));
      col = mix(vec3(0.06, 0.065, 0.08), vec3(0.46, 0.45, 0.43), day) * (0.88 + 0.1 * hash(floor(t))) * (0.85 + 0.15 * joint);
    }

    // Lamp light on the ground at night: pools along both sides of every road.
    float along = abs(mod(p.y, ${LAMP_GAP.toFixed(1)}) - ${(LAMP_GAP / 2).toFixed(1)});
    float across = abs(du - ${LAMP_OFF.toFixed(1)});
    float poolA = exp(-(along * along + across * across) / 9.0);
    float along2 = abs(mod(p.x, ${LAMP_GAP.toFixed(1)}) - ${(LAMP_GAP / 2).toFixed(1)});
    float across2 = abs(dv - ${LAMP_OFF.toFixed(1)});
    float poolB = exp(-(along2 * along2 + across2 * across2) / 9.0);
    float pool = max(poolA * step(dv, P * 0.5 - 0.1), poolB);
    col += vec3(1.0, 0.78, 0.5) * pool * 0.32 * (1.0 - day);

    col = fogged(col, vWorld, uFogColor, uFogNear, uFogFar);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function makeGround(uniforms: Uniforms) {
  const g = new Mesh(new PlaneGeometry(2800, 2800), new ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms }));
  g.rotation.x = -Math.PI / 2;
  g.frustumCulled = false;
  return g;
}

// ── Light points: lamp heads, head and tail lights, beacons. Soft discs that keep a size in the world. ──

const LIGHT_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aBlink;
  attribute float aPhase;
  attribute float aNight;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDay;
  uniform float uDpr;
  varying vec3 vColor;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float blink = aBlink > 0.5 ? mix(0.15, 1.0, smoothstep(0.35, 0.8, 0.5 + 0.5 * sin(uTime * 2.2 * uMotion + aPhase))) : 1.0;
    vA = blink * mix(1.0, 1.0 - aNight, uDay);
    vColor = aColor;
    gl_PointSize = clamp(aSize * 900.0 / -mv.z, 1.5, 48.0) * uDpr;
  }
`;
const LIGHT_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (pow(max(1.0 - d, 0.0), 3.0) + 0.6 * pow(max(1.0 - d, 0.0), 12.0)) * vA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

export type LightSpec = { x: number; y: number; z: number; color: [number, number, number]; size: number; blink?: boolean; phase?: number; nightOnly?: boolean };

export function makeLights(uniforms: Uniforms, specs: LightSpec[]) {
  const n = specs.length;
  const pos = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const blink = new Float32Array(n);
  const phase = new Float32Array(n);
  const night = new Float32Array(n);
  specs.forEach((s, i) => {
    pos.set([s.x, s.y, s.z], i * 3);
    color.set(s.color, i * 3);
    size[i] = s.size;
    blink[i] = s.blink ? 1 : 0;
    phase[i] = s.phase ?? 0;
    night[i] = s.nightOnly === false ? 0 : 1;
  });
  const g = new BufferGeometry();
  const position = new BufferAttribute(pos, 3);
  g.setAttribute('position', position);
  const colorAttr = new BufferAttribute(color, 3);
  g.setAttribute('aColor', colorAttr);
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  g.setAttribute('aBlink', new BufferAttribute(blink, 1));
  g.setAttribute('aPhase', new BufferAttribute(phase, 1));
  g.setAttribute('aNight', new BufferAttribute(night, 1));
  const pts = new Points(g, new ShaderMaterial({ vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  pts.frustumCulled = false;
  return { points: pts, position, color: colorAttr };
}

// ── Street lamps: rebuilt around the camera with the buildings ─────────────────────────────────

const MAX_LAMPS = 3600;

export function makeLamps() {
  const metal = new MeshLambertMaterial({ color: rgb(0.22, 0.24, 0.27) });
  const pole = new InstancedMesh(new CylinderGeometry(0.05, 0.07, 3.4, 6).translate(0, 1.7, 0), metal, MAX_LAMPS);
  const arm = new InstancedMesh(new BoxGeometry(0.7, 0.06, 0.06).translate(0.35, 0, 0), metal, MAX_LAMPS);
  const headMat = new MeshLambertMaterial({ color: rgb(0.3, 0.3, 0.3), emissive: rgb(1, 0.82, 0.55), emissiveIntensity: 0.9 });
  const head = new InstancedMesh(new BoxGeometry(0.42, 0.1, 0.2), headMat, MAX_LAMPS);
  const meshes = [pole, arm, head];
  for (const m of meshes) {
    m.frustumCulled = false;
    m.count = 0;
  }
  const o = new Object3D();
  return {
    meshes,
    headMaterial: headMat,
    /** Lamps along every road within `R` blocks of block (ci, cj). Returns their light points. */
    fill(ci: number, cj: number, R: number): LightSpec[] {
      const spots: { x: number; z: number; ax: number; az: number }[] = [];
      const x0 = (ci - R) * PITCH, x1 = (ci + R) * PITCH, z0 = (cj - R) * PITCH, z1 = (cj + R) * PITCH;
      const gap = (v: number) => Math.abs((((v % PITCH) + PITCH) % PITCH) - PITCH / 2) < WALK + 0.5; // inside a crossing
      for (let i = ci - R - 1; i <= ci + R; i++) {
        const c = roadCentre(i);
        for (let z = Math.floor(z0 / LAMP_GAP) * LAMP_GAP; z < z1; z += LAMP_GAP) {
          const zz = z + LAMP_GAP / 2;
          if (gap(zz)) continue;
          for (const sgn of [-1, 1]) spots.push({ x: c + sgn * (LAMP_OFF + 0.5), z: zz, ax: -sgn, az: 0 });
        }
      }
      for (let j = cj - R - 1; j <= cj + R; j++) {
        const c = roadCentre(j);
        for (let x = Math.floor(x0 / LAMP_GAP) * LAMP_GAP; x < x1; x += LAMP_GAP) {
          const xx = x + LAMP_GAP / 2;
          if (gap(xx)) continue;
          for (const sgn of [-1, 1]) spots.push({ x: xx, z: c + sgn * (LAMP_OFF + 0.5), ax: 0, az: -sgn });
        }
      }
      const lights: LightSpec[] = [];
      const n = Math.min(spots.length, MAX_LAMPS);
      for (let i = 0; i < n; i++) {
        const sp = spots[i];
        const yaw = Math.atan2(-sp.az, sp.ax);
        o.position.set(sp.x, 0, sp.z);
        o.rotation.set(0, 0, 0);
        o.updateMatrix();
        pole.setMatrixAt(i, o.matrix);
        o.position.set(sp.x, 3.35, sp.z);
        o.rotation.set(0, yaw, 0);
        o.updateMatrix();
        arm.setMatrixAt(i, o.matrix);
        const hx = sp.x + sp.ax * 0.62;
        const hz = sp.z + sp.az * 0.62;
        o.position.set(hx, 3.3, hz);
        o.updateMatrix();
        head.setMatrixAt(i, o.matrix);
        lights.push({ x: hx, y: 3.2, z: hz, color: [1, 0.8, 0.55], size: 0.55 });
      }
      for (const m of meshes) {
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
      }
      return lights;
    }
  };
}

// ── Traffic signals ─────────────────────────────────────────────────────────────────────────────

const CYCLE = 24;
/** 0 green, 1 yellow, 2 red, for traffic on the avenue (along z) and on the street (along x) at crossing (a, n). */
export function signal(a: number, n: number, time: number) {
  const t = (time + h2(a, n, 9) * CYCLE) % CYCLE;
  const avenue = t < 10 ? 0 : t < 12 ? 1 : 2;
  const street = t < 12 ? 2 : t < 22 ? 0 : 1;
  return { avenue, street };
}
const SIGNAL_COLORS: [number, number, number][] = [[0.25, 1, 0.45], [1, 0.8, 0.2], [1, 0.2, 0.15]];
const SIG_R = 4;
const SIG_COUNT = (2 * SIG_R + 1) ** 2 * 2;

export function makeSignals(uniforms: Uniforms) {
  const specs: LightSpec[] = Array.from({ length: SIG_COUNT }, () => ({ x: 0, y: -999, z: 0, color: [1, 0.2, 0.15] as [number, number, number], size: 0.5, nightOnly: false }));
  const lights = makeLights(uniforms, specs);
  return {
    points: lights.points,
    update(fx: number, fz: number, time: number) {
      const ci = Math.round(fx / PITCH - 0.5), cj = Math.round(fz / PITCH - 0.5);
      let k = 0;
      for (let a = ci - SIG_R; a <= ci + SIG_R; a++) {
        for (let n = cj - SIG_R; n <= cj + SIG_R; n++) {
          const cx = roadCentre(a), cz = roadCentre(n);
          const sg = signal(a, n, time);
          lights.position.setXYZ(k, cx + 3.7, 3.4, cz - 3.7);
          lights.color.setXYZ(k++, ...SIGNAL_COLORS[sg.avenue]);
          lights.position.setXYZ(k, cx - 3.7, 3.4, cz + 3.7);
          lights.color.setXYZ(k++, ...SIGNAL_COLORS[sg.street]);
        }
      }
      lights.position.needsUpdate = true;
      lights.color.needsUpdate = true;
    }
  };
}

// ── Traffic: cars in lanes, with a gap to keep and red lights to stop at ─────────────────────────

type Car = { along: boolean; road: number; dir: number; s: number; v: number; vmax: number; live: boolean };
const CAR_COLORS: [number, number, number][] = [
  [0.75, 0.75, 0.76], [0.1, 0.1, 0.11], [0.55, 0.06, 0.06], [0.08, 0.16, 0.36], [0.85, 0.85, 0.83], [0.32, 0.34, 0.36], [0.75, 0.55, 0.1], [0.12, 0.3, 0.2]
];
const CAR_R = 200; // how far from the camera cars live
const CAR_ROADS = 3; // blocks either side of the camera that carry cars: traffic is thick where you look
const CAR_LEN = 2.1;

export function makeTraffic(rand: () => number, max: number) {
  const cars: Car[] = Array.from({ length: max }, () => ({ along: rand() < 0.6, road: 0, dir: rand() < 0.5 ? 1 : -1, s: 0, v: 0, vmax: 5.5 + rand() * 4, live: false }));
  const body = new InstancedMesh(new BoxGeometry(0.76, 0.34, 1.8).translate(0, 0.32, 0), new MeshLambertMaterial(), max);
  const cabin = new InstancedMesh(new BoxGeometry(0.66, 0.26, 0.95).translate(0, 0.62, -0.1), new MeshLambertMaterial({ color: rgb(0.07, 0.09, 0.12) }), max);
  const wheels = new InstancedMesh(new BoxGeometry(0.8, 0.22, 1.3).translate(0, 0.13, 0), new MeshLambertMaterial({ color: rgb(0.03, 0.03, 0.035) }), max);
  for (let k = 0; k < max; k++) body.setColorAt(k, rgb(...CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)]));
  const meshes = [wheels, body, cabin];
  for (const m of meshes) m.frustumCulled = false;

  const lights: LightSpec[] = [];
  for (let k = 0; k < max; k++) {
    for (let q = 0; q < 2; q++) lights.push({ x: 0, y: -999, z: 0, color: [1, 0.95, 0.82], size: 0.22, nightOnly: true });
    for (let q = 0; q < 2; q++) lights.push({ x: 0, y: -999, z: 0, color: [1, 0.12, 0.08], size: 0.16, nightOnly: false });
  }

  const laneX = (c: Car) => roadCentre(c.road) - c.dir * 1.6;
  const laneZ = (c: Car) => roadCentre(c.road) + c.dir * 1.6;
  const respawn = (c: Car, fx: number, fz: number, anywhere: boolean) => {
    c.along = rand() < 0.6;
    c.dir = rand() < 0.5 ? 1 : -1;
    const f = c.along ? fx : fz;
    const g = c.along ? fz : fx;
    c.road = Math.floor(f / PITCH - 0.5) + Math.floor(rand() * (2 * CAR_ROADS + 1)) - CAR_ROADS;
    c.s = anywhere ? g + (rand() * 2 - 1) * CAR_R : g - c.dir * CAR_R + rand() * 40;
    c.v = c.vmax * 0.8;
  };
  const o = new Object3D();
  const lanes = new Map<string, Car[]>();
  return {
    meshes,
    lights,
    /** Move the cars and their lights. `first` is the index of their first light in the light buffer. */
    update(dt: number, fx: number, fz: number, time: number, active: number, pos: BufferAttribute, first: number, started: boolean) {
      body.count = cabin.count = wheels.count = active;
      lanes.clear();
      for (let k = 0; k < active; k++) {
        const c = cars[k];
        const f = c.along ? fx : fz;
        const g = c.along ? fz : fx;
        const off = Math.abs(roadCentre(c.road) - f) > (CAR_ROADS + 2) * PITCH || Math.abs(c.s - g) > CAR_R + 20;
        if (!c.live || off) {
          respawn(c, fx, fz, !c.live);
          c.live = true;
        }
        const key = (c.along ? 'a' : 's') + c.road + (c.dir > 0 ? '+' : '-');
        let l = lanes.get(key);
        if (!l) lanes.set(key, (l = []));
        l.push(c);
      }
      for (const l of lanes.values()) {
        const dir = l[0].dir;
        l.sort((a, b) => (a.s - b.s) * dir); // the last one leads
        for (let q = 0; q < l.length; q++) {
          const c = l[q];
          let gap = 99;
          if (q + 1 < l.length) gap = (l[q + 1].s - c.s) * dir - CAR_LEN;
          // The next crossing ahead, and whether its light is red for this lane.
          const n = dir > 0 ? Math.floor(c.s / PITCH - 0.5) + 1 : Math.ceil(c.s / PITCH - 0.5) - 1;
          const stop = Math.abs(roadCentre(n) - c.s) - ROAD - 1.4;
          if (stop > -0.3 && stop < 16) {
            const sg = signal(c.along ? c.road : n, c.along ? n : c.road, time);
            const state = c.along ? sg.avenue : sg.street;
            if (state === 2 || (state === 1 && stop > 5)) gap = Math.min(gap, stop);
          }
          const vt = c.vmax * Math.min(1, Math.max(0, (gap - 1.2) / 9));
          c.v += Math.max(-9 * dt, Math.min(3 * dt, vt - c.v));
          if (started) c.s += dir * c.v * dt;
        }
      }
      for (let k = 0; k < max; k++) {
        const b = first + k * 4;
        if (k >= active) {
          for (let q = 0; q < 4; q++) pos.setXYZ(b + q, 0, -999, 0);
          continue;
        }
        const c = cars[k];
        const x = c.along ? laneX(c) : c.s;
        const z = c.along ? c.s : laneZ(c);
        const yaw = c.along ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        o.position.set(x, 0, z);
        o.rotation.set(0, yaw, 0);
        o.updateMatrix();
        body.setMatrixAt(k, o.matrix);
        cabin.setMatrixAt(k, o.matrix);
        wheels.setMatrixAt(k, o.matrix);
        const fx2 = Math.sin(yaw), fz2 = Math.cos(yaw);
        const rx = fz2, rz = -fx2;
        for (let q = 0; q < 2; q++) {
          const side = q ? 0.27 : -0.27;
          pos.setXYZ(b + q, x + fx2 * 0.92 + rx * side, 0.36, z + fz2 * 0.92 + rz * side);
          pos.setXYZ(b + 2 + q, x - fx2 * 0.92 + rx * side, 0.4, z - fz2 * 0.92 + rz * side);
        }
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
      pos.needsUpdate = true;
    }
  };
}

// ── People: they walk the sidewalks, with swinging legs and arms ─────────────────────────────────

const CLOTHES: [number, number, number][] = [
  [0.15, 0.18, 0.28], [0.5, 0.12, 0.12], [0.2, 0.2, 0.2], [0.7, 0.62, 0.48], [0.12, 0.3, 0.32], [0.55, 0.5, 0.45], [0.35, 0.22, 0.4], [0.8, 0.8, 0.78], [0.85, 0.55, 0.15]
];
const TROUSERS: [number, number, number][] = [[0.12, 0.15, 0.25], [0.1, 0.1, 0.11], [0.3, 0.25, 0.2], [0.35, 0.36, 0.4]];
const SKIN: [number, number, number][] = [[0.93, 0.76, 0.62], [0.78, 0.57, 0.42], [0.55, 0.38, 0.26], [0.36, 0.25, 0.18]];
const PEOPLE_R = 150;
const SCALE_V = new Vector3(1.25, 1.25, 1.25); // a person is 0.68 units tall in the world; a little more reads from far away

export function makePeople(rand: () => number, max: number) {
  type Walker = { along: boolean; road: number; side: number; s: number; dir: number; speed: number; phase: number; live: boolean };
  const walkers: Walker[] = Array.from({ length: max }, () => ({ along: rand() < 0.6, road: 0, side: rand() < 0.5 ? -1 : 1, s: 0, dir: rand() < 0.5 ? 1 : -1, speed: 0.5 + rand() * 0.35, phase: rand() * 6.3, live: false }));
  const mat = () => new MeshLambertMaterial();
  const torso = new InstancedMesh(new CapsuleGeometry(0.085, 0.2, 2, 6).translate(0, 0.43, 0), mat(), max);
  const head = new InstancedMesh(new SphereGeometry(0.075, 8, 6).translate(0, 0.66, 0), mat(), max);
  const leg = new InstancedMesh(new BoxGeometry(0.07, 0.3, 0.08).translate(0, -0.15, 0), mat(), max * 2);
  const arm = new InstancedMesh(new BoxGeometry(0.05, 0.24, 0.06).translate(0, -0.12, 0), mat(), max * 2);
  for (let k = 0; k < max; k++) {
    torso.setColorAt(k, rgb(...CLOTHES[Math.floor(rand() * CLOTHES.length)]));
    head.setColorAt(k, rgb(...SKIN[Math.floor(rand() * SKIN.length)]));
    const tr = rgb(...TROUSERS[Math.floor(rand() * TROUSERS.length)]);
    const sk = rgb(...SKIN[Math.floor(rand() * SKIN.length)]);
    leg.setColorAt(k * 2, tr);
    leg.setColorAt(k * 2 + 1, tr);
    arm.setColorAt(k * 2, sk);
    arm.setColorAt(k * 2 + 1, sk);
  }
  const meshes = [torso, head, leg, arm];
  for (const m of meshes) m.frustumCulled = false;
  const base = new Matrix4(), part = new Matrix4(), tmp = new Matrix4(), rot = new Matrix4();
  return {
    meshes,
    update(dt: number, fx: number, fz: number, time: number, active: number) {
      torso.count = head.count = active;
      leg.count = arm.count = active * 2;
      for (let k = 0; k < active; k++) {
        const w = walkers[k];
        const f = w.along ? fx : fz;
        const g = w.along ? fz : fx;
        if (!w.live || Math.abs(roadCentre(w.road) - f) > 5 * PITCH || Math.abs(w.s - g) > PEOPLE_R + 15) {
          w.along = rand() < 0.6;
          w.dir = rand() < 0.5 ? 1 : -1;
          w.side = rand() < 0.5 ? -1 : 1;
          const ff = w.along ? fx : fz;
          const gg = w.along ? fz : fx;
          w.road = Math.floor(ff / PITCH - 0.5) + Math.floor(rand() * 9) - 4;
          w.s = w.live ? gg - w.dir * PEOPLE_R + rand() * 20 : gg + (rand() * 2 - 1) ** 3 * PEOPLE_R; // at first, most are near the camera
          w.live = true;
        }
        w.s += w.dir * w.speed * dt;
        const step = time * w.speed * 7 + w.phase;
        const swing = Math.sin(step) * 0.7;
        const bob = Math.abs(Math.cos(step)) * 0.02;
        const off = w.side * (3.9 + ((w.phase * 7.3) % 1) * 0.4);
        const x = w.along ? roadCentre(w.road) + off : w.s;
        const z = w.along ? w.s : roadCentre(w.road) + off;
        const yaw = w.along ? (w.dir > 0 ? 0 : Math.PI) : w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        base.makeRotationY(yaw).scale(SCALE_V).setPosition(x, bob, z);
        torso.setMatrixAt(k, base);
        head.setMatrixAt(k, base);
        for (let q = 0; q < 2; q++) {
          const sgn = q ? 1 : -1;
          part.makeTranslation(sgn * 0.045, 0.3, 0).multiply(rot.makeRotationX(swing * sgn));
          leg.setMatrixAt(k * 2 + q, tmp.multiplyMatrices(base, part));
          part.makeTranslation(sgn * 0.12, 0.5, 0).multiply(rot.makeRotationX(-swing * sgn * 0.9));
          arm.setMatrixAt(k * 2 + q, tmp.multiplyMatrices(base, part));
        }
      }
      for (const m of meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  };
}
