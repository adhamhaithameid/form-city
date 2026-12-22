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
  DataTexture,
  DoubleSide,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  NearestFilter,
  Points,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2
} from 'three';
import { GLSL_COMMON, LAKE, PITCH, ROAD, WALK, WATER_IN, WATER_OUT, BRIDGE_EVERY, avenueClosed, blockKind, h2, isBridge, isLandAt, parkStyle, rgb, roadCentre, roadExists, streetClosed, type Uniforms } from './common';

export const PARK_N = 64;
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
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  uniform sampler2D uParks;
  uniform vec2 uParkOrg;
  varying vec3 vWorld;
  ${GLSL_COMMON}

  // A thin line, smooth at any distance.
  float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }

  float soft(float d, float w, float a) { return 1.0 - smoothstep(w - a, w + a, abs(d)); }

  // What the window map says about a block: x is 0 built, 1 park, 2 Central Park, 3 the reservoir. y is the park's layout.
  vec2 blockAt(vec2 b) {
    vec2 t = (b - uParkOrg + 0.5) / ${PARK_N.toFixed(1)};
    if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) return vec2(0.0);
    vec4 c = texture2D(uParks, t);
    return floor(c.rg * 255.0 + 0.5);
  }
  bool central(float i, float j) { return blockAt(vec2(i, j)).x > 1.5; }

  void main() {
    vec2 p = vWorld.xz;
    float P = ${PITCH.toFixed(1)};
    // The rivers are not ground: the water below shows through. Bridges stay.
    float ax = abs(p.x);
    float sn = floor(p.y / P);
    bool onBridge = mod(sn, ${BRIDGE_EVERY.toFixed(1)}) < 0.5 && abs(p.y - (sn + 0.5) * P) < ${WALK.toFixed(1)};
    if (ax > ${WATER_IN.toFixed(1)} && ax < ${WATER_OUT.toFixed(1)} && !onBridge) discard;
    // The reservoir: a smooth rounded shape, so the shore never has a corner.
    vec2 lc = vec2(${((LAKE.x0 + LAKE.x1) / 2).toFixed(1)}, ${((LAKE.z0 + LAKE.z1) / 2).toFixed(1)});
    vec2 lh = vec2(${((LAKE.x1 - LAKE.x0) / 2).toFixed(1)}, ${((LAKE.z1 - LAKE.z0) / 2).toFixed(1)});
    vec2 lq = (p - lc) / lh;
    float ang = atan(lq.y, lq.x);
    float lake = length(lq) * (1.0 + 0.07 * sin(ang * 3.0 + 0.8) + 0.05 * sin(ang * 5.0 + 2.3));
    if (lake < 1.0) discard;
    // Distance across each road: du for roads along z (avenues), dv for roads along x (streets).
    float u = mod(p.x, P) - P * 0.5;
    float v = mod(p.y, P) - P * 0.5;
    float du = abs(u), dv = abs(v);
    bool avenue = du < ${ROAD.toFixed(1)};
    bool street = dv < ${ROAD.toFixed(1)};
    // Between two blocks of Central Park there is no road: the lawn runs on.
    float i0 = floor(p.x / P), j0 = floor(p.y / P);
    float bx = floor(p.x / P + 0.5), bz = floor(p.y / P + 0.5);
    bool four = central(i0, j0) && central(i0 + 1.0, j0) && central(i0, j0 + 1.0) && central(i0 + 1.0, j0 + 1.0);
    bool goneA = du < ${(WALK + 0.6).toFixed(1)} && // up to the hedge, so no hedge marks a road that is not there
       (dv < ${ROAD.toFixed(1)} ? four : (central(i0, bz) && central(i0 + 1.0, bz)));
    bool goneS = dv < ${(WALK + 0.6).toFixed(1)} && (du < ${ROAD.toFixed(1)} ? four : (central(bx, j0) && central(bx, j0 + 1.0)));
    if (goneA) { avenue = false; du = 99.0; }
    if (goneS) { street = false; dv = 99.0; }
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
      vec2 blk = blockAt(vec2(bx, bz));
      if (blk.x < 0.5) {
        // Inside a block: large pavers.
        vec2 t = p / 1.4;
        vec2 tf = abs(fract(t) - 0.5);
        float joint = 1.0 - smoothstep(0.46, 0.5, max(tf.x, tf.y));
        col = mix(vec3(0.06, 0.065, 0.08), vec3(0.46, 0.45, 0.43), day) * (0.88 + 0.1 * hash(floor(t))) * (0.85 + 0.15 * joint);
      } else {
        // A park: lawn in patches, cut in stripes. Stone paths cross it; Central Park has a ring path round the reservoir.
        vec2 q = p - vec2(bx, bz) * P;
        float blotch = vnoise(p * 0.22) * 0.6 + vnoise(p * 1.9) * 0.4;
        vec3 lawnNight = vec3(0.035, 0.07, 0.04) * (0.8 + 0.5 * blotch);
        vec3 lawnDay = mix(vec3(0.2, 0.38, 0.14), vec3(0.34, 0.52, 0.2), blotch) * (0.94 + 0.06 * step(0.5, fract(p.x * 0.3 + p.y * 0.05)));
        col = mix(lawnNight, lawnDay, day);
        // The edge softness comes from the world position: q jumps between blocks, and its own derivative would draw a seam there.
        float aa = length(fwidth(p)) * 0.7;
        float pathK = 0.0;
        float styleP = blk.x > 1.5 ? 0.0 : blk.y; // 0 cross paths, 1 a pond with a ring, 2 plain lawn
        if (styleP < 1.5 && blk.x < 2.5) pathK = max(soft(q.x, 1.0, aa), soft(q.y, 1.0, aa));
        if (blk.x > 1.5 && blk.x < 2.5) pathK = max(pathK, soft(length(q) - 3.6, 0.9, aa)); // a round plaza where the paths meet
        if (styleP > 0.5 && styleP < 1.5) pathK = max(pathK, soft(length(q) - 6.6, 0.8, aa)); // the ring round a pond
        float rim = line(lake - 1.34, 0.07); // the path round the reservoir
        pathK = max(pathK, rim * step(1.0, lake) * step(lake, 1.5));
        vec3 stone = mix(vec3(0.1, 0.095, 0.085), vec3(0.62, 0.58, 0.5), day) * (0.92 + 0.12 * hash(floor(p * 2.5)));
        col = mix(col, stone, pathK * 0.95);
        // Light under the park lamps at night (PARK_LAMP: two on each arm of the cross).
        vec2 aq = abs(q);
        float lamp = min(length(aq - vec2(1.7, 8.0)), length(aq - vec2(8.0, 1.7)));
        if (blk.x < 2.5) col += vec3(1.0, 0.8, 0.5) * exp(-lamp * lamp / 8.0) * 0.28 * (1.0 - day);
        // The pond is a small basin of water, with a stone lip.
        if (styleP > 0.5 && styleP < 1.5) {
          float r = length(q);
          vec3 pondW = mix(vec3(0.01, 0.03, 0.06), vec3(0.13, 0.33, 0.45), day) + vec3(0.02) * vnoise(p * 3.0 + uTime * 0.4);
          col = mix(col, stone * 0.8, 1.0 - smoothstep(4.0, 4.3, r));
          col = mix(col, pondW, 1.0 - smoothstep(3.6, 3.9, r));
        }
        // The reservoir's shore: wet dark stone at the water line.
        col = mix(col, col * 0.45, (1.0 - smoothstep(1.0, 1.05, lake)) * step(1.0, lake));
      }
      // A low hedge along the edge of a block where its sidewalk is.
      float edge = min(du, dv) - ${WALK.toFixed(1)};
      if (blk.x > 0.5 && edge < 0.55) {
        vec3 hedge = mix(vec3(0.02, 0.05, 0.03), vec3(0.14, 0.3, 0.1), day) * (0.8 + 0.4 * vnoise(p * 4.0));
        col = mix(col, hedge, 1.0 - smoothstep(0.4, 0.55, edge));
      }
    }

    // A stone quay along the water.
    float quay = min(abs(ax - ${WATER_IN.toFixed(1)}), abs(ax - ${WATER_OUT.toFixed(1)}));
    if (!onBridge) col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.9, quay)) * step(${WATER_IN.toFixed(1)} - 1.2, ax) * step(ax, ${WATER_OUT.toFixed(1)} + 1.2);

    // Lamp light on the ground at night: pools along both sides of every road that is there.
    float along = abs(mod(p.y, ${LAMP_GAP.toFixed(1)}) - ${(LAMP_GAP / 2).toFixed(1)});
    float across = abs(abs(u) - ${LAMP_OFF.toFixed(1)});
    float poolA = exp(-(along * along + across * across) / 9.0);
    float along2 = abs(mod(p.x, ${LAMP_GAP.toFixed(1)}) - ${(LAMP_GAP / 2).toFixed(1)});
    float across2 = abs(abs(v) - ${LAMP_OFF.toFixed(1)});
    float poolB = exp(-(along2 * along2 + across2 * across2) / 9.0);
    // A pool reaches further than the road is wide, so ask whether the road is there, not whether this point is on it.
    float noAvenue = central(i0, bz) && central(i0 + 1.0, bz) ? 0.0 : 1.0;
    float noStreet = central(bx, j0) && central(bx, j0 + 1.0) ? 0.0 : 1.0;
    float pool = max(poolA * step(dv, P * 0.5 - 0.1) * noAvenue, poolB * noStreet);
    col += vec3(1.0, 0.78, 0.5) * pool * 0.32 * (1.0 - day);

    col = fogged(col, vWorld, uFogColor, uFogNear, uFogFar);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** A small map of which blocks are parks, for the ground shader. It is made again when the window moves. */
export function makeParkMap() {
  const data = new Uint8Array(PARK_N * PARK_N * 4);
  const tex = new DataTexture(data, PARK_N, PARK_N, RGBAFormat, UnsignedByteType);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  const org = { value: new Vector2(0, 0) };
  return {
    tex,
    org,
    /** The blocks within PARK_N / 2 of block (ci, cj). Outside them the map says "built". */
    fill(ci: number, cj: number) {
      const i0 = ci - PARK_N / 2, j0 = cj - PARK_N / 2;
      for (let j = 0; j < PARK_N; j++) {
        for (let i = 0; i < PARK_N; i++) {
          const k = (j * PARK_N + i) * 4;
          data[k] = blockKind(i0 + i, j0 + j);
          data[k + 1] = parkStyle(i0 + i, j0 + j);
        }
      }
      org.value.set(i0, j0);
      tex.needsUpdate = true;
    }
  };
}

export function makeGround(uniforms: Uniforms, parks: ReturnType<typeof makeParkMap>) {
  const g = new Mesh(
    new PlaneGeometry(2800, 2800),
    new ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms: { ...uniforms, uParks: { value: parks.tex }, uParkOrg: parks.org } })
  );
  g.rotation.x = -Math.PI / 2;
  g.frustumCulled = false;
  return g;
}

// ── Water: the rivers and the reservoir ──────────────────────────────────────────────────────────

const WATER_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uMotion;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec3 vWorld;
  ${GLSL_COMMON}

  // One swell running in direction dir: adds its slope to s. len is the wave length, amp the steepness.
  void swell(inout vec2 s, vec2 p, vec2 dir, float len, float amp, float t) {
    float k = 6.2831 / len;
    s += dir * cos(dot(p, dir) * k - t * sqrt(9.8 * k) * 0.55) * amp;
  }

  void main() {
    vec2 p = vWorld.xz;
    float t = uTime * uMotion;
    float ax = abs(p.x);
    bool river = ax > ${(WATER_IN - 2).toFixed(1)} && ax < ${(WATER_OUT + 2).toFixed(1)};
    vec2 q = river ? p + vec2(0.0, t * 1.4) : p; // the rivers flow to the south, the reservoir does not
    // How far the shore is: rivers have two straight banks, the reservoir its rounded shape.
    vec2 lc = vec2(${((LAKE.x0 + LAKE.x1) / 2).toFixed(1)}, ${((LAKE.z0 + LAKE.z1) / 2).toFixed(1)});
    vec2 lh = vec2(${((LAKE.x1 - LAKE.x0) / 2).toFixed(1)}, ${((LAKE.z1 - LAKE.z0) / 2).toFixed(1)});
    vec2 lq = (p - lc) / lh;
    float ang = atan(lq.y, lq.x);
    float lake = length(lq) * (1.0 + 0.07 * sin(ang * 3.0 + 0.8) + 0.05 * sin(ang * 5.0 + 2.3));
    float shore = river ? min(ax - ${WATER_IN.toFixed(1)}, ${WATER_OUT.toFixed(1)} - ax) : (1.0 - lake) * min(lh.x, lh.y);

    // Swells in several directions, and a fine noisy ripple on top. Far off the ripples are smoothed away, so they never shimmer.
    float detail = 1.0 - smoothstep(60.0, 260.0, length(cameraPosition - vWorld));
    vec2 slope = vec2(0.0);
    swell(slope, q, normalize(vec2(0.9, 0.45)), 11.0, 0.045, t);
    swell(slope, q, normalize(vec2(-0.35, 0.94)), 7.3, 0.04, t);
    swell(slope, q, normalize(vec2(0.55, -0.83)), 4.1, 0.035 * detail, t);
    swell(slope, q, normalize(vec2(-0.98, -0.2)), 2.6, 0.03 * detail, t);
    vec2 n1 = vec2(vnoise(q * 0.6 + vec2(t * 0.5, 0.0)), vnoise(q * 0.6 + vec2(5.2, t * 0.45))) - 0.5;
    slope += n1 * 0.14 * detail;
    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));

    // Plain water: its own colour, shaded by the swell, with only a little of the sky in it. No mirror, no sun path.
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 deep = mix(vec3(0.012, 0.035, 0.065), vec3(0.07, 0.24, 0.36), uDay);
    vec3 shallow = mix(vec3(0.02, 0.055, 0.075), vec3(0.13, 0.38, 0.42), uDay);
    vec3 col = mix(shallow, deep, smoothstep(0.0, 9.0, shore));
    col *= 1.0 + clamp(dot(slope, vec2(0.7, 0.7)), -0.12, 0.12) * 1.5 + (n1.y * 0.1) * detail; // crests lighter, troughs darker
    col = mix(col, mix(uFogColor, uSkyTop, 0.5), fres * 0.18);

    // At night a few soft warm smears from the lights on the banks.
    float smear = pow(vnoise(vec2(p.x * 0.3 + n1.x, p.y * 0.9 + t * 0.4)), 6.0);
    col += vec3(1.0, 0.7, 0.4) * smear * 0.18 * (1.0 - uDay) * (1.0 - smoothstep(4.0, 30.0, shore));

    // Foam where the water meets the stone, breathing in and out.
    float edge = 0.55 + 0.35 * sin(t * 1.3 + dot(p, vec2(0.7, 0.9))) + vnoise(p * 1.4 + t * 0.4) * 0.7;
    float foam = (1.0 - smoothstep(edge * 0.4, edge, shore)) * smoothstep(0.3, 0.75, vnoise(p * 3.0 - t * 0.6));
    col = mix(col, mix(vec3(0.12, 0.15, 0.2), vec3(0.8, 0.88, 0.92), uDay), foam * 0.5 * detail);

    col = fogged(col, vWorld, uFogColor, uFogNear, uFogFar);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Stone walls where the ground stops at the water: two along each river, and one round the reservoir. */
export function makeBanks() {
  const stone = new MeshLambertMaterial({ color: rgb(0.36, 0.35, 0.33), side: DoubleSide });
  const wall = new BoxGeometry(0.5, 1.2, 1600).translate(0, -0.62, 0); // the top sits just under the ground
  const rivers = [-WATER_OUT, -WATER_IN, WATER_IN, WATER_OUT].map((x) => {
    const m = new Mesh(wall, stone);
    m.position.x = x;
    return m;
  });
  const SEG = 128;
  const cx = (LAKE.x0 + LAKE.x1) / 2, cz = (LAKE.z0 + LAKE.z1) / 2;
  const pos: number[] = [], idx: number[] = [];
  for (let k = 0; k <= SEG; k++) {
    const a = (k / SEG) * Math.PI * 2;
    // The shore is where lakeValue is 1.
    const r = 1 / (1 + 0.07 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2.3));
    const x = cx + ((LAKE.x1 - LAKE.x0) / 2) * r * Math.cos(a), z = cz + ((LAKE.z1 - LAKE.z0) / 2) * r * Math.sin(a);
    pos.push(x, -0.02, z, x, -1.2, z);
    if (k < SEG) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
  }
  const ring = new BufferGeometry();
  ring.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  ring.setIndex(idx);
  ring.computeVertexNormals();
  return {
    meshes: [...rivers, new Mesh(ring, stone)],
    /** The river walls go with the camera, so they have no end. */
    follow(z: number) {
      for (const m of rivers) m.position.z = z;
    }
  };
}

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

const MAX_PARK_LAMPS = 2400;
/** Where the park lamps stand, from the block centre: two along each arm of the cross paths. The ground draws their light in the same places. */
const PARK_LAMP: [number, number][] = [[1.7, 8], [-1.7, -8], [8, -1.7], [-8, 1.7]];
export function parkLampSpots(ci: number, cj: number, R: number): [number, number][] {
  const spots: [number, number][] = [];
  for (let j = cj - R; j <= cj + R; j++) {
    for (let i = ci - R; i <= ci + R; i++) {
      const kind = blockKind(i, j);
      if (kind !== 1 && kind !== 2) continue;
      for (const [dx, dz] of PARK_LAMP) spots.push([i * PITCH + dx, j * PITCH + dz]);
    }
  }
  const cx = (LAKE.x0 + LAKE.x1) / 2, cz = (LAKE.z0 + LAKE.z1) / 2;
  if (Math.abs(cx - ci * PITCH) < R * PITCH && Math.abs(cz - cj * PITCH) < R * PITCH) {
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const r = 1.42 / (1 + 0.07 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2.3)); // just outside the ring path
      spots.push([cx + ((LAKE.x1 - LAKE.x0) / 2) * r * Math.cos(a), cz + ((LAKE.z1 - LAKE.z0) / 2) * r * Math.sin(a)]);
    }
  }
  return spots;
}

// ── Street lamps: rebuilt around the camera with the buildings ─────────────────────────────────

const MAX_LAMPS = 3600;

export function makeLamps() {
  const metal = new MeshLambertMaterial({ color: rgb(0.22, 0.24, 0.27) });
  const pole = new InstancedMesh(new CylinderGeometry(0.05, 0.07, 3.4, 6).translate(0, 1.7, 0), metal, MAX_LAMPS);
  const arm = new InstancedMesh(new BoxGeometry(0.7, 0.06, 0.06).translate(0.35, 0, 0), metal, MAX_LAMPS);
  const headMat = new MeshLambertMaterial({ color: rgb(0.3, 0.3, 0.3), emissive: rgb(1, 0.82, 0.55), emissiveIntensity: 0.9 });
  const head = new InstancedMesh(new BoxGeometry(0.42, 0.1, 0.2), headMat, MAX_LAMPS);
  // Park lamps: a short green post with a round glass globe on top.
  const post = new InstancedMesh(new CylinderGeometry(0.045, 0.085, 2.1, 6).translate(0, 1.05, 0), new MeshLambertMaterial({ color: rgb(0.1, 0.2, 0.16) }), MAX_PARK_LAMPS);
  const globe = new InstancedMesh(new SphereGeometry(0.2, 10, 8).translate(0, 2.25, 0), headMat, MAX_PARK_LAMPS);
  const meshes = [pole, arm, head, post, globe];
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
          if (gap(zz) || !roadExists(i) || avenueClosed(i, zz)) continue;
          for (const sgn of [-1, 1]) spots.push({ x: c + sgn * (LAMP_OFF + 0.5), z: zz, ax: -sgn, az: 0 });
        }
      }
      for (let j = cj - R - 1; j <= cj + R; j++) {
        const c = roadCentre(j);
        for (let x = Math.floor(x0 / LAMP_GAP) * LAMP_GAP; x < x1; x += LAMP_GAP) {
          const xx = x + LAMP_GAP / 2;
          if (gap(xx) || !isLandAt(xx, c) || streetClosed(j, xx)) continue;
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
      for (const m of [pole, arm, head]) m.count = n;
      // The parks near here, lit along their paths, and the path round the reservoir.
      let np = 0;
      const park = (x: number, z: number) => {
        if (np >= MAX_PARK_LAMPS) return;
        o.position.set(x, 0, z);
        o.rotation.set(0, 0, 0);
        o.updateMatrix();
        post.setMatrixAt(np, o.matrix);
        globe.setMatrixAt(np++, o.matrix);
        lights.push({ x, y: 2.25, z, color: [1, 0.84, 0.56], size: 0.5 });
      };
      for (const [x, z] of parkLampSpots(ci, cj, R + 3)) park(x, z);
      post.count = globe.count = np;
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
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
          if (!roadExists(a) || (avenueClosed(a, cz) && streetClosed(n, cx))) {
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
