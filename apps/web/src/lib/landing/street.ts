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
  CylinderGeometry,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial
} from 'three';
import { GLSL_COMMON, LAKE, PITCH, ROAD, WALK, WATER_IN, WATER_OUT, BRIDGE_EVERY, h2, isBridge, isLandAt, rgb, roadCentre, roadExists, type Uniforms } from './common';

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
    // The rivers and the reservoir are not ground: the water below shows through. Bridges stay.
    float ax = abs(p.x);
    float sn = floor(p.y / P);
    bool onBridge = mod(sn, ${BRIDGE_EVERY.toFixed(1)}) < 0.5 && abs(p.y - (sn + 0.5) * P) < ${WALK.toFixed(1)};
    if (ax > ${WATER_IN.toFixed(1)} && ax < ${WATER_OUT.toFixed(1)} && !onBridge) discard;
    vec2 lc = vec2(${((LAKE.x0 + LAKE.x1) / 2).toFixed(1)}, ${((LAKE.z0 + LAKE.z1) / 2).toFixed(1)});
    vec2 lh = vec2(${((LAKE.x1 - LAKE.x0) / 2).toFixed(1)}, ${((LAKE.z1 - LAKE.z0) / 2).toFixed(1)});
    float lake = length((p - lc) / lh) + (vnoise(p * 0.12) - 0.5) * 0.35;
    if (lake < 1.0) discard;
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

    // A stone quay along the water, and grass around the reservoir.
    float quay = min(abs(ax - ${WATER_IN.toFixed(1)}), abs(ax - ${WATER_OUT.toFixed(1)}));
    if (!onBridge) col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.9, quay)) * step(${WATER_IN.toFixed(1)} - 1.2, ax) * step(ax, ${WATER_OUT.toFixed(1)} + 1.2);
    if (p.x > ${(LAKE.x0 - 14).toFixed(1)} && p.x < ${(LAKE.x1 + 14).toFixed(1)} && p.y > ${(LAKE.z0 - 14).toFixed(1)} && p.y < ${(LAKE.z1 + 14).toFixed(1)} && du >= ${WALK.toFixed(1)} && dv >= ${WALK.toFixed(1)}) {
      vec3 grass = mix(vec3(0.04, 0.07, 0.04), vec3(0.28, 0.46, 0.2), day) * (0.8 + 0.4 * vnoise(p * 1.7));
      col = mix(grass, col, smoothstep(0.9, 1.15, lake));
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

// ── Water: the rivers and the reservoir ──────────────────────────────────────────────────────────

const WATER_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDay;
  uniform vec3 uFogColor;
  uniform vec3 uSkyTop;
  uniform vec3 uLightDir;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec3 vWorld;
  ${GLSL_COMMON}
  void main() {
    vec2 p = vWorld.xz;
    float t = uTime * uMotion;
    // Two scales of ripple make the surface lean this way and that.
    vec2 g1 = vec2(vnoise(p * 0.09 + vec2(t * 0.35, 0.0)), vnoise(p * 0.09 + vec2(5.2, t * 0.3)));
    vec2 g2 = vec2(vnoise(p * 0.33 - vec2(t * 0.6, 0.0)), vnoise(p * 0.33 + vec2(3.1, -t * 0.5)));
    vec2 slope = (g1 - 0.5) * 0.5 + (g2 - 0.5) * 0.3;
    vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 deep = mix(vec3(0.008, 0.025, 0.05), vec3(0.05, 0.18, 0.27), uDay);
    vec3 sky = mix(uFogColor, uSkyTop, 0.3);
    vec3 col = mix(deep, sky, 0.1 + 0.9 * fres);
    // The glitter of the sun, or the moon, on the ripples.
    vec3 R = reflect(-V, N);
    float glint = pow(max(dot(R, normalize(uLightDir)), 0.0), mix(160.0, 240.0, uDay));
    col += mix(vec3(0.55, 0.66, 1.0) * 0.8, vec3(1.0, 0.95, 0.8) * 2.2, uDay) * glint;
    // At night the lights of both banks lie on the water in long warm streaks.
    float streak = pow(vnoise(vec2(p.x * 0.35, p.y * 1.6 + t * 0.5)), 3.0);
    col += vec3(1.0, 0.7, 0.4) * streak * 0.2 * (1.0 - uDay) * (1.0 - fres);
    col = fogged(col, vWorld, uFogColor, uFogNear, uFogFar);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** One sheet of water under the whole city. The ground cuts it away wherever there is land. */
export function makeWater(uniforms: Uniforms) {
  const w = new Mesh(new PlaneGeometry(2800, 2800), new ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: WATER_FRAG, uniforms }));
  w.rotation.x = -Math.PI / 2;
  w.frustumCulled = false;
  w.renderOrder = -1;
  return w;
}

// ── Bridges: piers, and parapets along the deck ─────────────────────────────────────────────────

const MAX_BRIDGE = 2400;

export function makeBridges() {
  const stone = new MeshLambertMaterial({ color: rgb(0.45, 0.45, 0.46) });
  const steel = new MeshLambertMaterial({ color: rgb(0.28, 0.3, 0.34) });
  const pier = new InstancedMesh(new BoxGeometry(3.6, 4.4, 5.6).translate(0, -2.1, 0), stone, MAX_BRIDGE);
  const rail = new InstancedMesh(new BoxGeometry(1, 0.7, 0.18).translate(0.5, 0.35, 0), steel, MAX_BRIDGE);
  const meshes = [pier, rail];
  for (const m of meshes) {
    m.frustumCulled = false;
    m.count = 0;
  }
  const o = new Object3D();
  return {
    meshes,
    fill(cj: number, R: number) {
      let np = 0, nr = 0;
      for (let j = cj - R; j <= cj + R; j++) {
        if (!isBridge(j)) continue;
        const z = roadCentre(j);
        for (const side of [-1, 1]) {
          for (let x = WATER_IN; x < WATER_OUT; x += 8) {
            const xx = side * x;
            if (np < MAX_BRIDGE && Math.round((x - WATER_IN) / 8) % 4 === 0) {
              o.position.set(xx, 0, z);
              o.updateMatrix();
              pier.setMatrixAt(np++, o.matrix);
            }
            for (const edge of [-1, 1]) {
              if (nr >= MAX_BRIDGE) break;
              o.position.set(side > 0 ? x : -x - 8, 0, z + edge * (WALK - 0.2));
              o.scale.set(8, 1, 1);
              o.updateMatrix();
              rail.setMatrixAt(nr++, o.matrix);
              o.scale.set(1, 1, 1);
            }
          }
        }
      }
      pier.count = np;
      rail.count = nr;
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    }
  };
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
          if (gap(zz) || !roadExists(i)) continue;
          for (const sgn of [-1, 1]) spots.push({ x: c + sgn * (LAMP_OFF + 0.5), z: zz, ax: -sgn, az: 0 });
        }
      }
      for (let j = cj - R - 1; j <= cj + R; j++) {
        const c = roadCentre(j);
        for (let x = Math.floor(x0 / LAMP_GAP) * LAMP_GAP; x < x1; x += LAMP_GAP) {
          const xx = x + LAMP_GAP / 2;
          if (gap(xx) || !isLandAt(xx, c)) continue;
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
          if (!roadExists(a)) {
            lights.position.setXYZ(k++, 0, -999, 0);
            lights.position.setXYZ(k++, 0, -999, 0);
            continue;
          }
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
