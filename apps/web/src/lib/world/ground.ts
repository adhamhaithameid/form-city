/** The ground of a city: roads with marks and crossings, sidewalks, squares, parks, and open land. Drawn by one shader on one flat disc. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, DataTexture, Mesh, NearestFilter, Points, RGBAFormat, ShaderMaterial, UniformsLib, UniformsUtils, Vector2 } from 'three';
import { GLSL_COMMON, PITCH, ROAD, WALK, roadCentre, type Uniforms } from './units';

const LAMP_GAP = 14;
const LAMP_OFF = 4; // lamp head, from the road centre line
/** Where the park lamps stand, from the block centre: two on each arm of the cross paths. The shader draws their light there. */
export const PARK_LAMP: [number, number][] = [[1.7, 8], [-1.7, -8], [8, -1.7], [-8, 1.7]];

const GROUND_VERT = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  varying vec3 vWorld;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorld = worldPosition.xyz;
    vec4 mvPosition = viewMatrix * worldPosition;
    vec3 transformedNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * mvPosition;
    #include <shadowmap_vertex>
  }
`;

const GROUND_FRAG = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  uniform sampler2D uParks;
  uniform vec2 uParkOrg;
  uniform float uParkN;
  varying vec3 vWorld;
  ${GLSL_COMMON}

  // A thin line, smooth at any distance.
  float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }

  float soft(float d, float w, float a) { return 1.0 - smoothstep(w - a, w + a, abs(d)); }

  // What the window map says about a block: 0 built, 2 park, 3 the reservoir.
  float blockAt(vec2 b) {
    vec2 t = (b - uParkOrg + 0.5) / uParkN;
    if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) return 3.0; // outside the city: open land, no roads
    vec4 c = texture2D(uParks, t);
    return floor(c.r * 255.0 + 0.5);
  }
  bool central(float i, float j) { return blockAt(vec2(i, j)) > 1.5; }

  void main() {
    vec2 p = vWorld.xz;
    float P = ${PITCH.toFixed(1)};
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
      col = mix(vec3(0.1, 0.11, 0.14), vec3(0.4, 0.405, 0.42), day) * (0.88 + 0.2 * grain);
      float patchK = step(0.965, hash(floor(p / vec2(3.1, 2.3)))) * step(vnoise(p * 1.1), 0.6);
      col *= 1.0 - 0.1 * patchK;
      float lane = avenue && !street ? du : (street && !avenue ? dv : 9.0);
      col *= 1.0 - 0.08 * line(abs(lane) - 1.6, 0.35);
      vec3 yellow = mix(vec3(0.42, 0.36, 0.18), vec3(0.88, 0.76, 0.42), day);
      vec3 white = mix(vec3(0.38, 0.4, 0.44), vec3(0.86, 0.86, 0.84), day);
      if (avenue && !street) {
        // Dashes down the middle. Solid lines, a stop line, and an arrow near a crossing.
        float nearA = step(P * 0.5 - 7.0, P * 0.5 - dv + 2.0) * step(dv, 11.0);
        col = mix(col, yellow, line(u, 0.06) * max(step(0.45, fract(p.y / 2.4)), nearA));
        col = mix(col, white, step(abs(dv - 5.0), 0.12) * step(0.15, u * sign(v)) * step(du, 2.8));
        col = mix(col, white, line(du - 3.0, 0.05));
        // Crossings where the avenue meets a cross street's sidewalk.
        float zebra = step(0.5, fract(p.x * 1.25)) * step(${ROAD.toFixed(1)} + 0.3, dv) * step(dv, ${WALK.toFixed(1)} - 0.2);
        col = mix(col, white, zebra * step(du, 2.8));
      }
      if (street && !avenue) {
        float nearS = step(du, 11.0);
        col = mix(col, yellow, line(v, 0.06) * max(step(0.45, fract(p.x / 2.4)), nearS));
        col = mix(col, white, step(abs(du - 5.0), 0.12) * step(0.15, -v * sign(u)) * step(dv, 2.8));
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
      col = mix(vec3(0.16, 0.17, 0.2), vec3(0.7, 0.68, 0.64), day) * (0.93 + 0.09 * slab) * (0.82 + 0.18 * grout);
      float curb = min(du, dv);
      col *= 1.0 + 0.35 * line(curb - ${ROAD.toFixed(1)} - 0.12, 0.1);
    } else {
      float blk = blockAt(vec2(bx, bz));
      if (blk < 0.5) {
        // Inside a block: large pavers.
        vec2 t = p / 1.4;
        vec2 tf = abs(fract(t) - 0.5);
        float joint = 1.0 - smoothstep(0.46, 0.5, max(tf.x, tf.y));
        col = mix(vec3(0.13, 0.14, 0.17), vec3(0.46, 0.45, 0.43), day) * (0.88 + 0.1 * hash(floor(t))) * (0.85 + 0.15 * joint);
      } else {
        // A park: lawn in patches, cut in stripes. Stone paths cross it, and a ring path goes round the reservoir.
        vec2 q = p - vec2(bx, bz) * P;
        float blotch = vnoise(p * 0.22) * 0.6 + vnoise(p * 1.9) * 0.4;
        vec3 lawnNight = vec3(0.035, 0.07, 0.04) * (0.8 + 0.5 * blotch);
        vec3 lawnDay = mix(vec3(0.2, 0.38, 0.14), vec3(0.34, 0.52, 0.2), blotch) * (0.94 + 0.06 * step(0.5, fract(p.x * 0.3 + p.y * 0.05)));
        // The app: quiet grass, so the buildings carry the colour and nothing here looks like data.
        lawnDay = mix(vec3(0.44, 0.58, 0.36), vec3(0.6, 0.7, 0.44), blotch);
        float meadow = smoothstep(0.45, 0.8, vnoise(p * 0.045 + 7.0));
        lawnDay = mix(lawnDay, vec3(0.7, 0.72, 0.46), meadow * 0.45);
        // Tiny flowers, near the camera only.
        float bloom = step(0.988, hash(floor(p * 7.0))) * step(length(fract(p * 7.0) - 0.5), 0.36) * (1.0 - smoothstep(18.0, 60.0, length(cameraPosition - vWorld)));
        lawnDay = mix(lawnDay, mix(vec3(0.98, 0.95, 0.85), vec3(0.95, 0.75, 0.3), step(0.5, hash(floor(p * 7.0) + 4.0))), bloom);
        lawnNight = vec3(0.085, 0.125, 0.12) * (0.85 + 0.3 * blotch);
        col = mix(lawnNight, lawnDay, day);
        // The edge softness comes from the world position: q jumps between blocks, and its own derivative would draw a seam there.
        float aa = length(fwidth(p)) * 0.7;
        float pathK = 0.0;
        // Paths cross at the middle of each block, with a round plaza where they meet.
        if (blk < 2.5) pathK = max(max(soft(q.x, 1.0, aa), soft(q.y, 1.0, aa)), soft(length(q) - 3.6, 0.9, aa));
        vec3 stone = mix(vec3(0.1, 0.095, 0.085), vec3(0.62, 0.58, 0.5), day) * (0.92 + 0.12 * hash(floor(p * 2.5)));
        col = mix(col, stone, pathK * 0.95);
        // Light under the park lamps at night (PARK_LAMP: two on each arm of the cross).
        vec2 aq = abs(q);
        float lamp = min(length(aq - vec2(1.7, 8.0)), length(aq - vec2(8.0, 1.7)));
        if (blk < 2.5) col += vec3(1.0, 0.8, 0.5) * exp(-lamp * lamp / 8.0) * 0.28 * (1.0 - day);
      }
      // A low hedge along the edge of a block where its sidewalk is.
      float edge = min(du, dv) - ${WALK.toFixed(1)};
      if (blk > 0.5 && edge < 0.55) {
        vec3 hedge = mix(vec3(0.02, 0.05, 0.03), vec3(0.14, 0.3, 0.1), day) * (0.8 + 0.4 * vnoise(p * 4.0));
        col = mix(col, hedge, 1.0 - smoothstep(0.4, 0.55, edge));
      }
    }


    float sun = getShadowMask();
    col *= mix(0.8 + 0.2 * sun, 0.58 + 0.42 * sun, day);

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

/**
 * `kinds` is a square map, `n` blocks on each side, whose first block is `org`: 0 built, 2 park, 3 open land.
 * Everything outside the map is open land, so the city has no square edge.
 */
export function makeGround(uniforms: Uniforms, kinds: Uint8Array, n: number, org: [number, number], size: number) {
  const data = new Uint8Array(n * n * 4);
  kinds.forEach((k, i) => (data[i * 4] = k));
  const tex = new DataTexture(data, n, n, RGBAFormat);
  tex.magFilter = tex.minFilter = NearestFilter;
  tex.needsUpdate = true;
  const mesh = new Mesh(
    new CircleGeometry(size, 96),
    new ShaderMaterial({
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      lights: true,
      uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...uniforms, uParks: { value: tex }, uParkOrg: { value: new Vector2(...org) }, uParkN: { value: n } }
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return { mesh, tex };
}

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

export type LampSpot = { x: number; z: number; ax: number; az: number };
/** Lamp places on both sides of every open road around a range of blocks. The ground shader draws its pools of light at the same places. */
export function lampSpots(r: { i0: number; i1: number; j0: number; j1: number }, avenueOpen: (i: number, z: number) => boolean, streetOpen: (j: number, x: number) => boolean): LampSpot[] {
  const spots: LampSpot[] = [];
  const x0 = r.i0 * PITCH, x1 = r.i1 * PITCH, z0 = r.j0 * PITCH, z1 = r.j1 * PITCH;
  const gap = (v: number) => Math.abs((((v % PITCH) + PITCH) % PITCH) - PITCH / 2) < WALK + 0.5; // inside a crossing
  for (let i = r.i0 - 1; i <= r.i1; i++) {
    const c = roadCentre(i);
    for (let z = Math.floor(z0 / LAMP_GAP) * LAMP_GAP; z < z1; z += LAMP_GAP) {
      const zz = z + LAMP_GAP / 2;
      if (gap(zz) || !avenueOpen(i, zz)) continue;
      for (const sgn of [-1, 1]) spots.push({ x: c + sgn * (LAMP_OFF + 0.5), z: zz, ax: -sgn, az: 0 });
    }
  }
  for (let j = r.j0 - 1; j <= r.j1; j++) {
    const c = roadCentre(j);
    for (let x = Math.floor(x0 / LAMP_GAP) * LAMP_GAP; x < x1; x += LAMP_GAP) {
      const xx = x + LAMP_GAP / 2;
      if (gap(xx) || !streetOpen(j, xx)) continue;
      for (const sgn of [-1, 1]) spots.push({ x: xx, z: c + sgn * (LAMP_OFF + 0.5), ax: 0, az: -sgn });
    }
  }
  return spots;
}

