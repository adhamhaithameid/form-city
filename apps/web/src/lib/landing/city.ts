/**
 * The buildings: a seeded city on the street grid, drawn as one instanced mesh with a facade shader.
 * Facades have three styles (glass office, flats with balconies, stone with sills), shops and doors
 * on the ground floor, a parapet on the roof, and rooftop plant. Windows near the pointer light up.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  ShaderMaterial
} from 'three';
import { mulberry32 } from '@form-city/city';
import { BLOCKS, FLOOR, GLSL_COMMON, GROUND_FLOOR, PITCH, rgb, type Uniforms } from './common';

const VERT = /* glsl */ `
  attribute float aSeed;
  attribute float aDelay;
  attribute float aDur;
  attribute float aKind;
  attribute float aBase;
  attribute vec3 aTint;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying vec2 vCell;
  flat varying vec3 vN;
  flat varying vec3 vSize;
  flat varying vec3 vTint;
  flat varying float vSeed;
  flat varying float vKind;
  flat varying float vFace;
  flat varying float vBase;
  void main() {
    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    bool sideX = abs(normal.x) > 0.5;
    // Window cells come from the full-size box, so a rising building reveals windows and never squashes them.
    vCell = vec2((sideX ? position.z : position.x) + 0.5, position.y) * vec2(sideX ? sc.z : sc.x, sc.y);
    vLocal = position;
    vSize = sc;
    vN = normal;
    vFace = sideX ? 1.0 : 0.0;
    vSeed = aSeed;
    vKind = aKind;
    vBase = aBase;
    vTint = aTint;
    float t = clamp((uTime - aDelay) / aDur, 0.0, 1.0);
    vec3 p = position;
    p.y *= 1.0 - pow(1.0 - t, 3.0);
    vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDay;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uLightDir;
  uniform vec4 uHits[3];
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying vec2 vCell;
  flat varying vec3 vN;
  flat varying vec3 vSize;
  flat varying vec3 vTint;
  flat varying float vSeed;
  flat varying float vKind;
  flat varying float vFace;
  flat varying float vBase;
  ${GLSL_COMMON}

  // A lit room seen through glass: warm or cool light, brighter at the ceiling, sometimes blinds or curtains.
  vec3 room(vec2 f, float r2, float r3) {
    vec3 warm = vec3(1.0, 0.76, 0.42);
    vec3 cool = vec3(0.8, 0.9, 1.0);
    vec3 amber = vec3(1.0, 0.58, 0.26);
    vec3 c = r2 < 0.6 ? warm : (r2 < 0.85 ? cool : amber);
    c *= 0.75 + 0.45 * f.y; // ceiling light
    if (r3 < 0.22) c *= 0.72 + 0.28 * step(0.45, fract(f.y * 9.0)); // blinds
    else if (r3 < 0.42) c *= mix(0.35, 1.0, smoothstep(0.18, 0.32, f.x) * smoothstep(0.82, 0.68, f.x)); // curtains
    else if (r3 > 0.93) c *= 1.0 - 0.6 * step(abs(f.x - 0.6), 0.08) * step(f.y, 0.62); // someone at the window
    return c;
  }

  void main() {
    vec3 N = vN;
    float day = uDay;
    float lit = max(dot(N, uLightDir), 0.0);

    // Walls. Night: dark, rimmed by the moon. Day: the material colour in sun and shade.
    vec3 nightWall = vTint * 0.10 + vec3(0.022, 0.032, 0.056) + vec3(0.5, 0.62, 0.92) * lit * 0.08;
    vec3 dayWall = vTint * (0.5 + 0.75 * lit) * (abs(N.x) > 0.5 ? 0.86 : 1.0) + vec3(0.02, 0.03, 0.05);
    vec3 col = mix(nightWall, dayWall, day);

    // Roof: gravel, and a lighter parapet lip at the edge.
    if (N.y > 0.5) {
      vec2 edge = (0.5 - abs(vLocal.xz)) * vSize.xz;
      float lip = 1.0 - smoothstep(0.18, 0.26, min(edge.x, edge.y));
      float grit = vnoise(vWorld.xz * 7.0) * 0.08;
      col *= 0.8 + grit + lip * 0.45;
      gl_FragColor = vec4(fogged(col, vWorld, uFogColor, uFogNear, uFogFar), 1.0);
      return;
    }
    if (vKind > 2.5) { // plant and antennas: plain
      gl_FragColor = vec4(fogged(col, vWorld, uFogColor, uFogNear, uFogFar), 1.0);
      return;
    }

    float gf = vBase > 0.5 ? ${GROUND_FLOOR.toFixed(2)} : 0.0;
    float y = vCell.y - gf;
    float salt = vSeed * 1.37 + vFace * 7.1 + (N.x + N.z) * 3.3;
    vec3 emit = vec3(0.0);

    if (y < 0.0) {
      // Ground floor: shop fronts with a sign band, and a door in the middle of each face.
      float faceW = vFace > 0.5 ? vSize.z : vSize.x;
      float segs = max(1.0, floor(faceW / 1.7));
      vec2 g = vec2(vCell.x / faceW * segs, vCell.y / gf);
      float id = floor(g.x);
      vec2 f = vec2(fract(g.x), g.y);
      float r = hash(vec2(id, salt));
      bool door = id == floor(segs * 0.5);
      float glass = step(0.05, f.x) * step(f.x, 0.95) * step(0.04, f.y) * step(f.y, 0.78);
      float sign = step(0.83, f.y) * step(f.y, 0.96);
      vec3 shopLight = mix(vec3(1.0, 0.82, 0.55), vec3(0.85, 0.93, 1.0), step(0.7, r));
      float open = step(0.3, r);
      vec3 inside = mix(vec3(0.04, 0.05, 0.07), shopLight * (0.55 + 0.35 * f.y), open * (1.0 - day * 0.8));
      vec3 dayGlass = mix(vec3(0.16, 0.2, 0.26), vec3(0.45, 0.55, 0.65), f.y);
      vec3 g3 = mix(inside, dayGlass, day * 0.85);
      if (door) {
        float leaf = step(0.32, f.x) * step(f.x, 0.68) * step(f.y, 0.7);
        float frame = leaf * (1.0 - step(0.35, f.x) * step(f.x, 0.65) * step(f.y, 0.67));
        g3 = mix(g3, vec3(0.05, 0.06, 0.08), leaf * 0.8);
        emit += vec3(1.0, 0.85, 0.6) * frame * (1.0 - day) * 0.9;
      }
      col = mix(col * 0.8, g3, glass);
      vec3 hue = 0.5 + 0.5 * cos(6.2831 * (r * 3.1 + vec3(0.0, 0.33, 0.67)));
      emit += hue * sign * step(0.55, r) * (1.0 - day) * 0.9;
      col += emit;
      gl_FragColor = vec4(fogged(col, vWorld, uFogColor, uFogNear, uFogFar), 1.0);
      return;
    }

    // Upper floors: a window grid. Each style has its own cell and margins.
    vec2 cs = vKind < 0.5 ? vec2(0.82, ${FLOOR.toFixed(2)}) : (vKind < 1.5 ? vec2(1.45, ${FLOOR.toFixed(2)}) : vec2(1.0, ${FLOOR.toFixed(2)}));
    vec2 e = vKind < 0.5 ? vec2(0.06, 0.1) : (vKind < 1.5 ? vec2(0.14, 0.24) : vec2(0.26, 0.22));
    vec2 g = vec2(vCell.x, y) / cs;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float fw = max(fwidth(g.x), fwidth(g.y));
    float soft = clamp(fw, 0.02, 0.5);
    float far = smoothstep(0.3, 0.75, fw); // far away: an average, not a moire
    vec2 w = smoothstep(e, e + soft, f) * (1.0 - smoothstep(1.0 - e - soft, 1.0 - e, f));
    float mask = mix(w.x * w.y, 0.45, far);
    float r = hash(id + salt);
    float r2 = hash(id * 1.7 + salt + 3.3);
    float r3 = hash(id * 2.3 + salt + 9.1);

    // Details on the wall: balcony slabs on flats, stone sills, glass mullions.
    if (vKind > 0.5 && vKind < 1.5) col += vec3(0.07, 0.07, 0.075) * (1.0 - day * 0.4) * step(f.y, 0.09) * (1.0 - far);
    if (vKind > 1.5) col += vec3(0.08, 0.07, 0.06) * step(abs(f.y - e.y + 0.04), 0.035) * step(e.x - 0.06, f.x) * step(f.x, 1.0 - e.x + 0.06) * (1.0 - far);

    // Which windows are on. At night about one in nine. Near the pointer, the one or two closest.
    float rest = step(0.89 + day * 0.1, r) * (0.82 + 0.18 * sin(uTime * (0.3 + r2) * uMotion + r3 * 40.0));
    vec2 off = (0.5 - f) * cs;
    vec3 centre = vWorld + (vFace > 0.5 ? vec3(0.0, off.y, off.x) : vec3(off.x, off.y, 0.0));
    float hover = 0.0;
    for (int k = 0; k < 3; k++) hover = max(hover, (1.0 - smoothstep(0.5, 0.75, distance(centre, uHits[k].xyz))) * uHits[k].w);
    float on = max(rest, hover);

    vec3 glassNight = mix(vec3(0.02, 0.03, 0.05), vec3(0.06, 0.08, 0.13), f.y) * (vKind < 0.5 ? 1.5 : 1.0);
    vec3 glassDay = mix(vec3(0.2, 0.27, 0.36), vec3(0.62, 0.74, 0.86), f.y * 0.7 + r * 0.3) * (vKind < 0.5 ? 1.0 : 0.6);
    vec3 pane = mix(glassNight, glassDay, day);
    vec3 light = room(f, r2, r3) * (0.75 + 0.5 * r3);
    pane = mix(pane, light * mix(1.6, 0.8, day), on * (1.0 - far * 0.5));
    col = mix(col, pane, mask);
    col += light * on * far * 0.35 * (1.0 - day); // far windows still glow
    // A soft halo on the wall around a lit window.
    vec2 c = abs(f * 2.0 - 1.0);
    col += light * on * pow(max(1.0 - c.x, 0.0) * max(1.0 - c.y, 0.0), 1.6) * 0.18 * (1.0 - far) * (1.0 - day);

    col = fogged(col, vWorld, uFogColor, uFogNear, uFogFar);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export type Part = {
  x: number; z: number; w: number; d: number; h: number; y: number;
  delay: number; dur: number; kind: number; base: boolean; seed: number; tint: [number, number, number];
};

export type Site = { index: number; x: number; z: number; w: number; d: number; h: number; block: { x: number; z: number } };

/** The site block, where the crane works: one tower that grows a floor at a time. */
const SITE_BLOCK = { i: 1, j: 1 };

const TINTS: [number, number, number][] = [
  [0.55, 0.58, 0.64], // concrete
  [0.62, 0.52, 0.42], // sandstone
  [0.5, 0.36, 0.3], // brick
  [0.42, 0.48, 0.56], // blue-grey glass frame
  [0.7, 0.68, 0.62], // limestone
  [0.36, 0.4, 0.46] // dark steel
];

export function planCity() {
  const rand = mulberry32(0xf0c17);
  const between = (a: number, b: number) => a + (b - a) * rand();
  const parts: Part[] = [];
  const plant: { x: number; z: number; y: number; s: number; tank: boolean; delay: number }[] = [];
  const beacons: { x: number; y: number; z: number }[] = [];
  let site: Site | null = null;
  const downtown = { x: 40, z: -170 };
  const inner = PITCH - 2 * 4.6 - 1.2; // a block, minus sidewalks and a margin

  for (let j = BLOCKS.j[1]; j >= BLOCKS.j[0]; j--) {
    for (let i = BLOCKS.i[0]; i <= BLOCKS.i[1]; i++) {
      const bx = i * PITCH;
      const bz = j * PITCH;
      const dd = Math.hypot(bx - downtown.x, (bz - downtown.z) * 0.8);
      const tall = 0.12 + 0.88 * Math.exp(-(dd * dd) / (2 * 105 * 105));
      const near = Math.min(1, Math.max(0, (bz + 60) / 100)); // blocks near the camera stay low
      const isSite = i === SITE_BLOCK.i && j === SITE_BLOCK.j;
      if (!isSite && rand() < 0.06) continue; // an open square now and then
      // Split the block into lots: one tower, two slabs, or four.
      const split = isSite ? 1 : tall > 0.6 && rand() < 0.5 ? 1 : rand() < 0.45 ? 2 : 4;
      const lots: { x: number; z: number; w: number; d: number }[] = [];
      if (split === 1) lots.push({ x: bx, z: bz, w: inner, d: inner });
      else if (split === 2) {
        const alongX = rand() < 0.5;
        for (const s of [-1, 1]) lots.push(alongX ? { x: bx + (s * inner) / 4, z: bz, w: inner / 2, d: inner } : { x: bx, z: bz + (s * inner) / 4, w: inner, d: inner / 2 });
      } else for (const sx of [-1, 1]) for (const sz of [-1, 1]) lots.push({ x: bx + (sx * inner) / 4, z: bz + (sz * inner) / 4, w: inner / 2, d: inner / 2 });

      for (const lot of lots) {
        const m = 0.6;
        let w = lot.w - m * 2 - (split === 1 ? between(0, 6) : between(0, 2));
        let d = lot.d - m * 2 - (split === 1 ? between(0, 6) : between(0, 2));
        let x = lot.x;
        let z = lot.z;
        let h = (6 + between(0, 16) + tall * between(10, 50)) * (1 - near * 0.72);
        if (rand() < 0.07) h *= 1.4;
        h = Math.max(3, GROUND_FLOOR + Math.round((h - GROUND_FLOOR) / FLOOR) * FLOOR);
        if (isSite) {
          w = 11;
          d = 11;
          x = bx - 3;
          z = bz + 2;
          h = GROUND_FLOOR + 10 * FLOOR;
        }
        const kind = h > 40 ? (rand() < 0.75 ? 0 : 2) : h > 18 ? Math.floor(rand() * 3) : rand() < 0.6 ? 1 : 2;
        const tint = kind === 0 ? TINTS[rand() < 0.5 ? 3 : 5] : TINTS[Math.floor(rand() * TINTS.length)];
        const dist = Math.hypot(x - 10, z + 60);
        const delay = 0.25 + dist / 160 + rand() * 0.25;
        const dur = 0.9 + h / 60;
        if (isSite) site = { index: parts.length, x, z, w, d, h, block: { x: bx, z: bz } };
        parts.push({ x, z, w, d, h, y: 0, delay, dur, kind, base: true, seed: rand() * 100, tint });
        if (isSite) continue;

        // Crowns: a set-back top on towers, then rooftop plant and the odd antenna.
        let top = h;
        if (h > 26 && rand() < 0.65) {
          const ch = Math.round((h * between(0.08, 0.18)) / FLOOR) * FLOOR + FLOOR;
          parts.push({ x, z, w: w * 0.7, d: d * 0.7, h: ch, y: h, delay: delay + dur * 0.85, dur: 0.5, kind, base: false, seed: rand() * 100, tint });
          top = h + ch;
          w *= 0.7;
          d *= 0.7;
        }
        const units = 1 + Math.floor(rand() * 3);
        for (let u = 0; u < units; u++) {
          plant.push({ x: x + between(-0.3, 0.3) * w, z: z + between(-0.3, 0.3) * d, y: top, s: between(0.7, 1.5), tank: kind !== 0 && rand() < 0.35, delay: delay + dur + 0.2 });
        }
        if (top > 50 && rand() < 0.55) {
          const ah = between(3, 9);
          parts.push({ x, z, w: 0.3, d: 0.3, h: ah, y: top, delay: delay + dur + 0.3, dur: 0.5, kind: 3, base: false, seed: 0, tint: [0.4, 0.42, 0.46] });
          beacons.push({ x, y: top + ah + 0.2, z });
        } else if (top > 34 && rand() < 0.5) beacons.push({ x: x + w * 0.45, y: top + 0.4, z: z + d * 0.45 });
      }
    }
  }
  return { parts, plant, beacons, site: site as Site | null };
}

export function makeBuildings(uniforms: Uniforms, parts: Part[]) {
  const geo = new BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const n = parts.length;
  const mesh = new InstancedMesh(geo, new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }), n);
  const attr = (k: number) => new Float32Array(n * k);
  const seed = attr(1), delay = attr(1), dur = attr(1), kind = attr(1), base = attr(1), tint = attr(3);
  const m = new Matrix4();
  parts.forEach((p, i) => {
    m.makeScale(p.w, p.h, p.d).setPosition(p.x, p.y, p.z);
    mesh.setMatrixAt(i, m);
    seed[i] = p.seed;
    delay[i] = p.delay;
    dur[i] = p.dur;
    kind[i] = p.kind;
    base[i] = p.base ? 1 : 0;
    tint.set(p.tint, i * 3);
  });
  geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
  geo.setAttribute('aDelay', new InstancedBufferAttribute(delay, 1));
  geo.setAttribute('aDur', new InstancedBufferAttribute(dur, 1));
  geo.setAttribute('aKind', new InstancedBufferAttribute(kind, 1));
  geo.setAttribute('aBase', new InstancedBufferAttribute(base, 1));
  geo.setAttribute('aTint', new InstancedBufferAttribute(tint, 3));
  mesh.frustumCulled = false;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Rooftop plant: air units and water tanks. They appear when their building is up. */
export function makePlant(plant: ReturnType<typeof planCity>['plant']) {
  const boxes = plant.filter((p) => !p.tank);
  const tanks = plant.filter((p) => p.tank);
  const box = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshLambertMaterial({ color: rgb(0.55, 0.57, 0.6) }), boxes.length);
  const tank = new InstancedMesh(new CylinderGeometry(0.7, 0.7, 1.4, 12).translate(0, 1.4, 0), new MeshLambertMaterial({ color: rgb(0.45, 0.36, 0.28) }), tanks.length);
  const m = new Matrix4();
  boxes.forEach((p, i) => box.setMatrixAt(i, m.makeScale(p.s * 1.6, p.s * 0.8, p.s).setPosition(p.x, p.y, p.z)));
  tanks.forEach((p, i) => tank.setMatrixAt(i, m.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y, p.z)));
  for (const mesh of [box, tank]) mesh.frustumCulled = false;
  const latest = Math.max(0, ...plant.map((p) => p.delay));
  return { box, tank, appearAt: latest };
}
