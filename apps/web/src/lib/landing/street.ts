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
  SphereGeometry
} from 'three';
import { BLOCKS, GLSL_COMMON, PITCH, ROAD, WALK, rgb, roadCentre, type Uniforms } from './common';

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
  const g = new Mesh(new PlaneGeometry(1600, 1600), new ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms }));
  g.rotation.x = -Math.PI / 2;
  g.position.set(0, 0, -150);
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
  g.setAttribute('aColor', new BufferAttribute(color, 3));
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  g.setAttribute('aBlink', new BufferAttribute(blink, 1));
  g.setAttribute('aPhase', new BufferAttribute(phase, 1));
  g.setAttribute('aNight', new BufferAttribute(night, 1));
  const pts = new Points(g, new ShaderMaterial({ vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  pts.frustumCulled = false;
  return { points: pts, position };
}

// ── Street lamps ────────────────────────────────────────────────────────────────────────────────

const near = (x: number, z: number) => Math.abs(x) < 170 && z > -330 && z < 90;

export function makeLamps() {
  const spots: { x: number; z: number; ax: number; az: number }[] = [];
  for (let i = BLOCKS.i[0] - 1; i <= BLOCKS.i[1]; i++) {
    const c = roadCentre(i);
    for (let z = -336; z < 90; z += LAMP_GAP) {
      const zz = z + LAMP_GAP / 2;
      if (Math.abs((((zz % PITCH) + PITCH) % PITCH) - PITCH / 2) < WALK + 0.5) continue; // not inside a crossing
      for (const s of [-1, 1]) if (near(c, zz)) spots.push({ x: c + s * (LAMP_OFF + 0.5), z: zz, ax: -s, az: 0 });
    }
  }
  for (let j = BLOCKS.j[0] - 1; j <= BLOCKS.j[1]; j++) {
    const c = roadCentre(j);
    for (let x = -168; x < 168; x += LAMP_GAP) {
      const xx = x + LAMP_GAP / 2;
      if (Math.abs((((xx % PITCH) + PITCH) % PITCH) - PITCH / 2) < WALK + 0.5) continue;
      for (const s of [-1, 1]) if (near(xx, c)) spots.push({ x: xx, z: c + s * (LAMP_OFF + 0.5), ax: 0, az: -s });
    }
  }
  const metal = new MeshLambertMaterial({ color: rgb(0.22, 0.24, 0.27) });
  const pole = new InstancedMesh(new CylinderGeometry(0.05, 0.07, 3.4, 6).translate(0, 1.7, 0), metal, spots.length);
  const arm = new InstancedMesh(new BoxGeometry(0.7, 0.06, 0.06).translate(0.35, 0, 0), metal, spots.length);
  const head = new InstancedMesh(new BoxGeometry(0.42, 0.1, 0.2), new MeshLambertMaterial({ color: rgb(0.3, 0.3, 0.3), emissive: rgb(1, 0.82, 0.55), emissiveIntensity: 0.9 }), spots.length);
  const o = new Object3D();
  const lights: LightSpec[] = [];
  spots.forEach((s, i) => {
    const yaw = Math.atan2(-s.az, s.ax);
    o.position.set(s.x, 0, s.z);
    o.rotation.set(0, 0, 0);
    o.updateMatrix();
    pole.setMatrixAt(i, o.matrix);
    o.position.set(s.x, 3.35, s.z);
    o.rotation.set(0, yaw, 0);
    o.updateMatrix();
    arm.setMatrixAt(i, o.matrix);
    const hx = s.x + s.ax * 0.62;
    const hz = s.z + s.az * 0.62;
    o.position.set(hx, 3.3, hz);
    o.updateMatrix();
    head.setMatrixAt(i, o.matrix);
    lights.push({ x: hx, y: 3.2, z: hz, color: [1, 0.8, 0.55], size: 0.55 });
  });
  for (const m of [pole, arm, head]) m.frustumCulled = false;
  return { meshes: [pole, arm, head], lights, headMaterial: head.material as MeshLambertMaterial };
}

// ── Traffic ─────────────────────────────────────────────────────────────────────────────────────

type Car = { lane: number; along: boolean; dir: number; s: number; speed: number; min: number; max: number };
const CAR_COLORS: [number, number, number][] = [
  [0.75, 0.75, 0.76], [0.1, 0.1, 0.11], [0.55, 0.06, 0.06], [0.08, 0.16, 0.36], [0.85, 0.85, 0.83], [0.32, 0.34, 0.36], [0.75, 0.55, 0.1], [0.12, 0.3, 0.2]
];

export function makeTraffic(rand: () => number, count: number) {
  const cars: Car[] = [];
  for (let k = 0; k < count; k++) {
    const along = rand() < 0.62; // along z (avenues) or along x (streets)
    const dir = rand() < 0.5 ? 1 : -1;
    if (along) {
      const i = Math.floor(-4 + rand() * 8);
      cars.push({ lane: roadCentre(i) + dir * 1.6 * -1, along, dir, s: 0, speed: 5 + rand() * 5, min: -320, max: 80 });
    } else {
      const j = Math.floor(-10 + rand() * 12);
      cars.push({ lane: roadCentre(j) + dir * 1.6, along, dir, s: 0, speed: 5 + rand() * 5, min: -170, max: 170 });
    }
    const c = cars[k];
    c.speed = 5.5 + ((Math.abs(c.lane) * 0.37) % 1) * 4; // one speed per lane, so cars never drive through each other
    c.s = c.min + rand() * (c.max - c.min);
  }
  const body = new InstancedMesh(new BoxGeometry(0.76, 0.34, 1.8).translate(0, 0.32, 0), new MeshLambertMaterial(), count);
  const cabin = new InstancedMesh(new BoxGeometry(0.66, 0.26, 0.95).translate(0, 0.62, -0.1), new MeshLambertMaterial({ color: rgb(0.07, 0.09, 0.12) }), count);
  const wheels = new InstancedMesh(new BoxGeometry(0.8, 0.22, 1.3).translate(0, 0.13, 0), new MeshLambertMaterial({ color: rgb(0.03, 0.03, 0.035) }), count);
  for (let k = 0; k < count; k++) body.setColorAt(k, rgb(...CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)]));
  for (const m of [body, cabin, wheels]) m.frustumCulled = false;

  const lights: LightSpec[] = [];
  for (let k = 0; k < count; k++) {
    for (let q = 0; q < 2; q++) lights.push({ x: 0, y: 0, z: 0, color: [1, 0.95, 0.82], size: 0.22, nightOnly: true });
    for (let q = 0; q < 2; q++) lights.push({ x: 0, y: 0, z: 0, color: [1, 0.12, 0.08], size: 0.16, nightOnly: false });
  }

  const o = new Object3D();
  return {
    meshes: [wheels, body, cabin],
    lights,
    /** Move the cars and their lights. `first` is the index of their first light in the light buffer. */
    update(dt: number, pos: BufferAttribute, first: number) {
      cars.forEach((c, k) => {
        c.s += c.dir * c.speed * dt;
        if (c.s > c.max) c.s = c.min;
        if (c.s < c.min) c.s = c.max;
        const x = c.along ? c.lane : c.s;
        const z = c.along ? c.s : c.lane;
        const yaw = c.along ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        o.position.set(x, 0, z);
        o.rotation.set(0, yaw, 0);
        o.updateMatrix();
        body.setMatrixAt(k, o.matrix);
        cabin.setMatrixAt(k, o.matrix);
        wheels.setMatrixAt(k, o.matrix);
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const rx = fz;
        const rz = -fx;
        const b = first + k * 4;
        for (let q = 0; q < 2; q++) {
          const side = q ? 0.27 : -0.27;
          pos.setXYZ(b + q, x + fx * 0.92 + rx * side, 0.36, z + fz * 0.92 + rz * side);
          pos.setXYZ(b + 2 + q, x - fx * 0.92 + rx * side, 0.4, z - fz * 0.92 + rz * side);
        }
      });
      body.instanceMatrix.needsUpdate = true;
      cabin.instanceMatrix.needsUpdate = true;
      wheels.instanceMatrix.needsUpdate = true;
      pos.needsUpdate = true;
    }
  };
}

// ── People ──────────────────────────────────────────────────────────────────────────────────────

const CLOTHES: [number, number, number][] = [
  [0.15, 0.18, 0.28], [0.5, 0.12, 0.12], [0.2, 0.2, 0.2], [0.7, 0.62, 0.48], [0.12, 0.3, 0.32], [0.55, 0.5, 0.45], [0.35, 0.22, 0.4], [0.8, 0.8, 0.78]
];
const SKIN: [number, number, number][] = [[0.93, 0.76, 0.62], [0.78, 0.57, 0.42], [0.55, 0.38, 0.26], [0.36, 0.25, 0.18]];

export function makePeople(rand: () => number, count: number) {
  type Walker = { along: boolean; line: number; s: number; dir: number; speed: number; phase: number; min: number; max: number };
  const walkers: Walker[] = [];
  for (let k = 0; k < count; k++) {
    const along = rand() < 0.6;
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (3.6 + rand() * 0.8);
    const dir = rand() < 0.5 ? 1 : -1;
    if (along) {
      const i = Math.floor(-3 + rand() * 6);
      walkers.push({ along, line: roadCentre(i) + off, s: -150 + rand() * 210, dir, speed: 0.45 + rand() * 0.25, phase: rand() * 6, min: -150, max: 60 });
    } else {
      const j = Math.floor(-5 + rand() * 7);
      walkers.push({ along, line: roadCentre(j) + off, s: -100 + rand() * 200, dir, speed: 0.45 + rand() * 0.25, phase: rand() * 6, min: -100, max: 100 });
    }
  }
  const body = new InstancedMesh(new CapsuleGeometry(0.1, 0.32, 2, 6).translate(0, 0.27, 0), new MeshLambertMaterial(), count);
  const head = new InstancedMesh(new SphereGeometry(0.085, 8, 6).translate(0, 0.62, 0), new MeshLambertMaterial(), count);
  for (let k = 0; k < count; k++) {
    body.setColorAt(k, rgb(...CLOTHES[Math.floor(rand() * CLOTHES.length)]));
    head.setColorAt(k, rgb(...SKIN[Math.floor(rand() * SKIN.length)]));
  }
  body.frustumCulled = false;
  head.frustumCulled = false;
  const m = new Matrix4();
  return {
    meshes: [body, head],
    update(dt: number, time: number) {
      walkers.forEach((w, k) => {
        w.s += w.dir * w.speed * dt;
        if (w.s > w.max) w.s = w.min;
        if (w.s < w.min) w.s = w.max;
        const step = time * w.speed * 9 + w.phase;
        const bob = Math.abs(Math.sin(step)) * 0.03;
        const sway = Math.sin(step) * 0.04;
        const x = w.along ? w.line + sway * 0.3 : w.s;
        const z = w.along ? w.s : w.line + sway * 0.3;
        m.makeRotationZ(sway * 0.25).setPosition(x, bob, z);
        body.setMatrixAt(k, m);
        head.setMatrixAt(k, m);
      });
      body.instanceMatrix.needsUpdate = true;
      head.instanceMatrix.needsUpdate = true;
    }
  };
}
