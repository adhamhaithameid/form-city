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
import { FLOOR, GLSL_COMMON, GROUND_FLOOR, PITCH, SITE_BLOCK, STEP, WALK, WATER_IN, WATER_OUT, WINDOW, avenueClosed, blockKind, density, h2, isWaterBlock, lakeValue, parkStyle, rgb, roadCentre, roadExists, streetClosed, type Uniforms } from './common';
import { broadleaf, pine } from './trees';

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
  uniform float uFogNear;
  uniform float uFogFar;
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

  // A lit room seen through glass: warm or cool light, brighter at the ceiling, and one of a dozen things to see in it.
  vec3 room(vec2 f, float r2, float r3) {
    vec3 warm = vec3(1.0, 0.76, 0.42);
    vec3 cool = vec3(0.8, 0.9, 1.0);
    vec3 amber = vec3(1.0, 0.58, 0.26);
    vec3 c = r2 < 0.6 ? warm : (r2 < 0.85 ? cool : amber);
    c *= 0.75 + 0.45 * f.y; // ceiling light
    float t = uTime * uMotion;
    if (r3 < 0.12) c *= 0.72 + 0.28 * step(0.45, fract(f.y * 9.0)); // venetian blinds
    else if (r3 < 0.22) c *= mix(0.35, 1.0, smoothstep(0.18, 0.32, f.x) * smoothstep(0.82, 0.68, f.x)); // curtains drawn back
    else if (r3 < 0.30) c = mix(c, vec3(0.55, 0.3, 0.22) * (0.8 + r2 * 0.5), step(0.35 + 0.35 * fract(r2 * 7.0), f.y)); // a roller blind, part way down
    else if (r3 < 0.38) c = mix(c, vec3(0.08, 0.2, 0.08), 1.0 - step(0.17, length((f - vec2(0.3, 0.3)) * vec2(1.0, 0.8)) - 0.04 * sin(f.x * 40.0))); // a plant on the sill
    else if (r3 < 0.45) { // a television in a dim room: the picture changes now and then
      float on = hash(vec2(floor(t * 2.5 + r2 * 40.0), r2));
      c = mix(vec3(0.07, 0.08, 0.14), vec3(0.3, 0.45, 0.95) * (0.5 + 0.8 * on), 1.0 - smoothstep(0.15, 0.75, distance(f, vec2(0.55, 0.3))));
    } else if (r3 < 0.52) { // shelves of books
      float shelf = step(0.82, fract(f.y * 3.2));
      float book = hash(vec2(floor(f.x * 14.0), floor(f.y * 3.2) + r2 * 9.0));
      c *= f.x < 0.45 ? 1.0 : mix(0.3 + 0.6 * book, 0.18, shelf);
    } else if (r3 < 0.60) { // someone crossing the room
      float x = 0.5 + 0.32 * sin(t * (0.12 + r2 * 0.15) + r2 * 30.0);
      float body = max(step(abs(f.x - x), 0.09) * step(f.y, 0.5), 1.0 - step(0.075, length(f - vec2(x, 0.57))));
      c *= 1.0 - 0.65 * body;
    } else if (r3 < 0.68) c *= 0.55 + 0.75 * step(0.8, f.y) * step(0.25, fract(f.x * 2.0)) + 0.2 * step(f.y, 0.35); // office ceiling tubes and desks
    else if (r3 < 0.75) c = vec3(1.0, 0.7, 0.35) * (0.25 + 1.2 * exp(-9.0 * dot(f - vec2(0.72, 0.38), f - vec2(0.72, 0.38)))); // one desk lamp
    else if (r3 < 0.80) c = mix(vec3(0.9, 0.3, 0.6), vec3(0.45, 0.35, 0.95), r2) * (0.6 + 0.5 * f.y); // coloured mood light
    else if (r3 < 0.87) c *= 1.0 - 0.6 * max(step(abs(f.x - 0.5), 0.03), step(abs(f.y - 0.55), 0.03)); // a cross of glazing bars
    else if (r3 > 0.94) c *= 1.0 - 0.6 * step(abs(f.x - 0.6), 0.08) * step(f.y, 0.62); // someone at the window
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

    bool unf = vBase > 1.5; // a building still going up: no glass, no lights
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
      if (unf) inside = vec3(0.03, 0.03, 0.035);
      vec3 dayGlass = mix(vec3(0.16, 0.2, 0.26), vec3(0.45, 0.55, 0.65), f.y);
      vec3 g3 = unf ? inside : mix(inside, dayGlass, day * 0.85);
      if (door) {
        float leaf = step(0.32, f.x) * step(f.x, 0.68) * step(f.y, 0.7);
        float frame = leaf * (1.0 - step(0.35, f.x) * step(f.x, 0.65) * step(f.y, 0.67));
        g3 = mix(g3, vec3(0.05, 0.06, 0.08), leaf * 0.8);
        emit += vec3(1.0, 0.85, 0.6) * frame * (1.0 - day) * 0.9 * (unf ? 0.0 : 1.0);
      }
      col = mix(col * 0.8, g3, glass);
      vec3 hue = 0.5 + 0.5 * cos(6.2831 * (r * 3.1 + vec3(0.0, 0.33, 0.67)));
      emit += hue * sign * step(0.55, r) * (1.0 - day) * 0.9 * (unf ? 0.0 : 1.0);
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
    // Each window opens and closes on its own clock: a new state every 6 to 40 seconds, with a short fade.
    float cyc = uTime * uMotion / (6.0 + 34.0 * r2) + r3 * 53.0;
    float fr = smoothstep(0.93, 1.0, fract(cyc));
    float pOn = 0.16 * (1.0 - day * 0.85);
    float rest = mix(step(hash(vec2(r * 91.7, floor(cyc))), pOn), step(hash(vec2(r * 91.7, floor(cyc) + 1.0)), pOn), fr);
    vec2 off = (0.5 - f) * cs;
    vec3 centre = vWorld + (vFace > 0.5 ? vec3(0.0, off.y, off.x) : vec3(off.x, off.y, 0.0));
    float hover = 0.0;
    for (int k = 0; k < 3; k++) hover = max(hover, (1.0 - smoothstep(0.5, 0.75, distance(centre, uHits[k].xyz))) * uHits[k].w);
    float on = unf ? 0.0 : max(rest, hover);

    vec3 glassNight = mix(vec3(0.02, 0.03, 0.05), vec3(0.06, 0.08, 0.13), f.y) * (vKind < 0.5 ? 1.5 : 1.0);
    vec3 glassDay = mix(vec3(0.2, 0.27, 0.36), vec3(0.62, 0.74, 0.86), f.y * 0.7 + r * 0.3) * (vKind < 0.5 ? 1.0 : 0.6);
    vec3 pane = unf ? mix(vec3(0.015, 0.015, 0.02), vec3(0.06, 0.06, 0.065), f.y) : mix(glassNight, glassDay, day); // an open window, a dark room
    vec3 light = room(f, r2, r3) * (0.75 + 0.5 * r3);
    // What a dark window shows: a drawn curtain, a blind, an open sash. Homes have more of these than offices.
    float r4 = hash(id * 3.1 + salt + 5.7);
    if (!unf && far < 1.0) {
      float home = step(0.5, vKind);
      vec3 cloth = 0.5 + 0.5 * cos(6.2831 * (hash(id + 2.2) + vec3(0.0, 0.33, 0.67)));
      float shade = mix(0.12, 0.75, day);
      if (r4 < 0.14 * home) pane = mix(pane, cloth * 0.55 * shade, step(abs(f.x - 0.5), 0.5) * step(0.27, abs(f.x - 0.5)) * (1.0 - far)); // curtains at both sides
      else if (r4 < 0.24) pane = mix(pane, vec3(0.78, 0.76, 0.7) * shade, step(0.45 + 0.3 * r3, f.y) * (0.75 + 0.25 * step(0.4, fract(f.y * 11.0))) * (1.0 - far)); // a blind, part way down
      else if (r4 < 0.31 * home + 0.24 * (1.0 - home)) pane = mix(pane, vec3(0.01, 0.012, 0.018), step(f.y, 0.45) * (1.0 - far)); // an open sash
    }
    pane = mix(pane, light * mix(1.6, 0.8, day), on * (1.0 - far * 0.5));
    col = mix(col, pane, mask);
    // Under some windows of homes: an air conditioner, or a box of plants.
    if (!unf && vKind > 0.5) {
      float r5 = hash(id * 4.7 + salt + 1.9);
      float unit = step(abs(f.x - 0.5), 0.17) * step(abs(f.y - e.y - 0.02), 0.07);
      if (r5 < 0.1) col = mix(col, vec3(0.62, 0.64, 0.66) * mix(0.16, 0.95, day) * (0.8 + 0.2 * step(0.5, fract(f.y * 30.0))), unit * (1.0 - far));
      else if (r5 < 0.16) {
        float flowers = step(abs(f.x - 0.5), 0.5 - e.x) * step(abs(f.y - e.y - 0.01), 0.04);
        vec3 bloom = mix(vec3(0.16, 0.36, 0.12), vec3(0.85, 0.25, 0.3), step(0.8, hash(floor(f * vec2(16.0, 30.0)) + id)));
        col = mix(col, bloom * mix(0.2, 1.0, day), flowers * (1.0 - far));
      }
    }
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
  delay: number; dur: number; kind: number; base: boolean; seed: number; tint: [number, number, number]; unfinished?: boolean;
};
type Plant = { x: number; z: number; y: number; s: number; tank: boolean };
type Tree = { x: number; z: number; s: number; tone: number; kind: number };
export type SiteSpot = { x: number; z: number; rot: number; seed: number };

export type Site = { x: number; z: number; w: number; d: number; h: number; block: { x: number; z: number } };

const TINTS: [number, number, number][] = [
  [0.55, 0.58, 0.64], // concrete
  [0.62, 0.52, 0.42], // sandstone
  [0.5, 0.36, 0.3], // brick
  [0.42, 0.48, 0.56], // blue-grey glass frame
  [0.7, 0.68, 0.62], // limestone
  [0.36, 0.4, 0.46] // dark steel
];
const UNFINISHED: [number, number, number] = [0.52, 0.52, 0.5]; // bare concrete
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The tower under construction. It is its own mesh, so the crane can grow it. */
export function sitePart(): { part: Part; site: Site } {
  const bx = SITE_BLOCK.i * PITCH;
  const bz = SITE_BLOCK.j * PITCH;
  const x = bx - 3, z = bz + 2, w = 11, d = 11, h = GROUND_FLOOR + 10 * FLOOR;
  return {
    part: { x, z, w, d, h, y: 0, delay: 0.6, dur: 1.5, kind: 0, base: true, seed: 7, tint: UNFINISHED, unfinished: true },
    site: { x, z, w, d, h, block: { x: bx, z: bz } }
  };
}

export type Window3 = { parts: Part[]; plant: Plant[]; trees: Tree[]; parks: { x: number; z: number; central: boolean }[]; beacons: { x: number; y: number; z: number }[]; sites: SiteSpot[] };

/** Street trees are made this many blocks around the window's centre. */
const TREE_R = 10;
const TREE_GAP = 9;


/** Landmarks, at fixed blocks. Heights are real heights over 2.5 metres to a unit. */
function landmark(i: number, j: number, bx: number, bz: number, delay: number): { parts: Part[]; beacons: { x: number; y: number; z: number }[] } | null {
  const LIME: [number, number, number] = [0.68, 0.66, 0.6];
  const SILVER: [number, number, number] = [0.8, 0.83, 0.88];
  const GLASS: [number, number, number] = [0.42, 0.5, 0.6];
  const tiers = (x: number, z: number, spec: [number, number][], kind: number, tint: [number, number, number], seed: number) => {
    const parts: Part[] = [];
    let y = 0;
    spec.forEach(([w, top], k) => {
      parts.push({ x, z, w, d: w, h: top - y, y, delay: delay + k * 0.5, dur: 1.2 + (top - y) / 90, kind, base: k === 0, seed: seed + k, tint });
      y = top;
    });
    return { parts, top: y };
  };
  if (i === 1 && j === -6) {
    // Empire State Building: a limestone base, five set-backs, a tower, a mast.
    const e = tiers(bx, bz, [[22, 62], [17, 96], [12, 124], [8, 142], [4.4, 158]], 2, LIME, 11);
    const m = tiers(bx, bz, [[1.4, 177]], 3, SILVER, 18);
    m.parts.forEach((p) => (p.y = e.top));
    m.parts[0].h = 177 - e.top;
    return { parts: [...e.parts, ...m.parts], beacons: [{ x: bx, y: 178, z: bz }] };
  }
  if (i === -2 && j === -7) {
    // Chrysler Building: a brick shaft, then a crown of silver arches that narrows to a needle.
    const c = tiers(bx, bz, [[18, 52], [14, 88], [11, 110]], 2, [0.62, 0.5, 0.42], 31);
    const k = tiers(bx, bz, [[9, 120], [7, 128], [5.2, 135], [3.6, 141], [2.2, 146], [1.0, 152]], 3, SILVER, 41);
    k.parts.forEach((p) => (p.y += 0));
    let y = c.top;
    k.parts.forEach((p, n) => {
      const top = [120, 128, 135, 141, 146, 152][n];
      p.y = y;
      p.h = top - y;
      y = top;
    });
    return { parts: [...c.parts, ...k.parts], beacons: [{ x: bx, y: 153, z: bz }] };
  }
  if (i === 1 && j === 27) {
    // One World Trade Center: a tall glass shaft with a mast.
    const t = tiers(bx, bz, [[22, 40], [20, 120], [17, 186], [13, 216]], 0, GLASS, 51);
    const m = tiers(bx, bz, [[1.6, 260]], 3, SILVER, 59);
    m.parts[0].y = t.top;
    m.parts[0].h = 260 - t.top;
    return { parts: [...t.parts, ...m.parts], beacons: [{ x: bx, y: 261, z: bz }] };
  }
  return null;
}

/**
 * The buildings of every block within WINDOW blocks of block (ci, cj). Each block is made from its own
 * coordinates, so a block looks the same every time it comes back, and the city has no edge.
 * `rise` gives the intro delays; otherwise buildings are already standing.
 */
export function planWindow(ci: number, cj: number, rise: boolean, hero: { x: number; z: number }, cam: { x: number; z: number }): Window3 {
  const out: Window3 = { parts: [], plant: [], trees: [], parks: [], beacons: [], sites: [] };
  const inner = PITCH - 2 * 4.6 - 1.2; // a block, minus sidewalks and a margin
  for (let j = cj - WINDOW; j <= cj + WINDOW; j++) {
    for (let i = ci - WINDOW; i <= ci + WINDOW; i++) {
      if (i === SITE_BLOCK.i && j === SITE_BLOCK.j) continue;
      const kind = blockKind(i, j);
      if (kind === 3 || isWaterBlock(i)) continue; // the rivers and the reservoir are drawn by the ground
      const bx = i * PITCH;
      const bz = j * PITCH;
      const rand = mulberry32((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 0x9e3779b9) >>> 0);
      const between = (a: number, b: number) => a + (b - a) * rand();
      if (kind > 0) {
        const central = kind === 2;
        out.parks.push({ x: bx, z: bz, central });
        // A park block is lawn up to its sidewalks. Where Central Park runs on over a closed road, the trees run on too.
        const reach = (n: boolean) => (n ? PITCH / 2 - 1.2 : inner / 2 - 0.8);
        const west = reach(central && blockKind(i - 1, j) === 2), east = reach(central && blockKind(i + 1, j) === 2);
        const north = reach(central && blockKind(i, j - 1) === 2), south = reach(central && blockKind(i, j + 1) === 2);
        const room = (west + east) * (north + south);
        const n = Math.round((central ? 34 + rand() * 14 : 14 + rand() * 16) * (room / (inner * inner)));
        const style = central ? 0 : parkStyle(i, j);
        for (let t = 0; t < n; t++) {
          const x = bx + between(-west, east), z = bz + between(-north, south);
          const s = between(0.7, 1.5), tone = rand(), pick = rand();
          const dx = Math.abs(x - bx), dz = Math.abs(z - bz);
          if (style === 0 && (dx < 1.6 || dz < 1.6)) continue; // not on a path
          if (style === 1 && Math.hypot(dx, dz) < 7.6) continue; // not in the pond or on its ring
          if (central && lakeValue(x, z) < 1.7) continue; // not in the reservoir, and not on the path round it
          out.trees.push({ x, z, s, tone, kind: pick < 0.65 ? 0 : 1 });
        }
        continue;
      }
      const lm = landmark(i, j, bx, bz, rise ? 0.4 + Math.hypot(bx - hero.x, bz - hero.z) / 160 : -100);
      if (lm) {
        out.parts.push(...lm.parts);
        out.beacons.push(...lm.beacons);
        continue;
      }
      const dens = density(i, j);
      const tall = smooth(0.34, 0.78, dens);
      // The camera's first view stays low, so it looks over the roofs and not into a wall.
      const clear = Math.hypot(bx - cam.x, bz - cam.z);
      const open = clear < 150 ? 0.28 + 0.72 * smooth(30, 150, clear) : 1;
      // About one block in twenty is a building site: half the block is a low building going up, half is machines.
      const building = h2(i, j, 31) < 0.02 && clear > 60;
      const rot = Math.floor(h2(i, j, 32) * 4);
      const split = building ? 1 : tall > 0.6 && rand() < 0.5 ? 1 : rand() < 0.45 ? 2 : 4;
      const lots: { x: number; z: number; w: number; d: number }[] = [];
      if (building) {
        const [lx, lz] = [[-1, 0], [0, -1], [1, 0], [0, 1]][rot];
        const half = rot % 2 ? { w: inner, d: inner / 2 } : { w: inner / 2, d: inner };
        lots.push({ x: bx + (lx * inner) / 4, z: bz + (lz * inner) / 4, ...half });
        out.sites.push({ x: bx, z: bz, rot, seed: h2(i, j, 33) });
      } else if (split === 1) lots.push({ x: bx, z: bz, w: inner, d: inner });
      else if (split === 2) {
        const alongX = rand() < 0.5;
        for (const sgn of [-1, 1]) lots.push(alongX ? { x: bx + (sgn * inner) / 4, z: bz, w: inner / 2, d: inner } : { x: bx, z: bz + (sgn * inner) / 4, w: inner, d: inner / 2 });
      } else for (const sx of [-1, 1]) for (const sz of [-1, 1]) lots.push({ x: bx + (sx * inner) / 4, z: bz + (sz * inner) / 4, w: inner / 2, d: inner / 2 });

      for (const lot of lots) {
        const m = 0.6;
        let w = lot.w - m * 2 - (split === 1 ? between(0, 6) : between(0, 2));
        let d = lot.d - m * 2 - (split === 1 ? between(0, 6) : between(0, 2));
        const x = lot.x, z = lot.z;
        if (building) {
          w = lot.w - 4;
          d = lot.d - 4;
        }
        let h = (6 + between(0, 16) + tall * between(8, 42)) * open;
        if (building) h = 8 + between(0, 14);
        if (rand() < 0.06 * (0.4 + tall)) h *= 1.4;
        h = Math.max(3, GROUND_FLOOR + Math.round((h - GROUND_FLOOR) / FLOOR) * FLOOR);
        const kind = h > 40 ? (rand() < 0.75 ? 0 : 2) : h > 18 ? Math.floor(rand() * 3) : rand() < 0.6 ? 1 : 2;
        const tint = building ? UNFINISHED : kind === 0 ? TINTS[rand() < 0.5 ? 3 : 5] : TINTS[Math.floor(rand() * TINTS.length)];
        // Draw the number always. If only the intro drew it, the intro would deal a different city from the one that follows.
        const stagger = rand() * 0.25;
        const delay = rise ? 0.25 + Math.hypot(x - hero.x, z - hero.z) / 160 + stagger : -100;
        const dur = 0.9 + h / 60;
        out.parts.push({ x, z, w, d, h, y: 0, delay, dur, kind, base: true, seed: rand() * 100, tint, unfinished: building });

        let top = h;
        if (h > 26 && rand() < 0.65) {
          const ch = Math.round((h * between(0.08, 0.18)) / FLOOR) * FLOOR + FLOOR;
          out.parts.push({ x, z, w: w * 0.7, d: d * 0.7, h: ch, y: h, delay: delay + dur * 0.85, dur: 0.5, kind, base: false, seed: rand() * 100, tint });
          top = h + ch;
          w *= 0.7;
          d *= 0.7;
        }
        if (building) continue; // no plant, antenna or lights on a building that is not finished
        const units = 1 + Math.floor(rand() * 3);
        for (let u = 0; u < units; u++) out.plant.push({ x: x + between(-0.3, 0.3) * w, z: z + between(-0.3, 0.3) * d, y: top, s: between(0.7, 1.5), tank: kind !== 0 && rand() < 0.35 });
        if (top > 50 && rand() < 0.55) {
          const ah = between(3, 9);
          out.parts.push({ x, z, w: 0.3, d: 0.3, h: ah, y: top, delay: delay + dur + 0.3, dur: 0.5, kind: 3, base: false, seed: 0, tint: [0.4, 0.42, 0.46] });
          out.beacons.push({ x, y: top + ah + 0.2, z });
        } else if (top > 34 && rand() < 0.5) out.beacons.push({ x: x + w * 0.45, y: top + 0.4, z: z + d * 0.45 });
      }
    }
  }
  // Street trees: a row on each sidewalk of every road near the centre. Each is placed from its road and index only.
  const lo = (c: number) => (c - TREE_R) * PITCH, hi = (c: number) => (c + TREE_R) * PITCH;
  const crossing = (v: number) => Math.abs((((v % PITCH) + PITCH) % PITCH) - PITCH / 2) < WALK + 1.4;
  for (const along of [true, false]) {
    const [r0, r1, c0, c1] = along ? [ci - TREE_R - 1, ci + TREE_R, lo(cj), hi(cj)] : [cj - TREE_R - 1, cj + TREE_R, lo(ci), hi(ci)];
    for (let road = r0; road <= r1; road++) {
      for (let k = Math.floor(c0 / TREE_GAP); k * TREE_GAP < c1; k++) {
        for (const side of [-1, 1]) {
          const salt = (along ? 40 : 50) + (side > 0 ? 1 : 0);
          if (h2(road, k, salt) < 0.14) continue; // a gap now and then
          const v = k * TREE_GAP + (h2(road, k, salt + 2) - 0.5) * 1.6 + (side > 0 ? 4.5 : 0);
          if (crossing(v)) continue;
          if (along ? avenueClosed(road, v) : streetClosed(road, v)) continue; // no road, no row of trees
          const off = side * (3.95 + h2(road, k, salt + 4) * 0.2);
          const x = along ? roadCentre(road) + off : v;
          const z = along ? v : roadCentre(road) + off;
          if (along ? !roadExists(road) : Math.abs(x) > WATER_IN && Math.abs(x) < WATER_OUT) continue;
          out.trees.push({ x, z, s: 0.8 + h2(road, k, salt + 6) * 0.7, tone: h2(road, k, salt + 8), kind: h2(road, k, salt + 10) < 0.72 ? 0 : 1 });
        }
      }
    }
  }
  if (rise) {
    // Every tower stands before the fly-in ends, so nothing is still growing when the camera arrives.
    for (const p of out.parts) p.delay = Math.max(0.2, Math.min(p.delay, RISE_END - p.dur));
  }
  return out;
}

/** The second by which every building of the intro has reached its full height. The fly-in lasts a little longer. */
export const RISE_END = 5.8;
export const MAX_PARTS = 22000;
export const MAX_PLANT = 9000;
export const MAX_TREES = 14000;
export const MAX_PARKS = 700;

/** One mesh for every building of the window. `fill` rewrites it when the window moves. */
export function makeBuildings(uniforms: Uniforms, capacity: number) {
  const geo = new BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mesh = new InstancedMesh(geo, new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }), capacity);
  const A = {
    seed: new InstancedBufferAttribute(new Float32Array(capacity), 1),
    delay: new InstancedBufferAttribute(new Float32Array(capacity), 1),
    dur: new InstancedBufferAttribute(new Float32Array(capacity), 1),
    kind: new InstancedBufferAttribute(new Float32Array(capacity), 1),
    base: new InstancedBufferAttribute(new Float32Array(capacity), 1),
    tint: new InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  };
  geo.setAttribute('aSeed', A.seed);
  geo.setAttribute('aDelay', A.delay);
  geo.setAttribute('aDur', A.dur);
  geo.setAttribute('aKind', A.kind);
  geo.setAttribute('aBase', A.base);
  geo.setAttribute('aTint', A.tint);
  mesh.frustumCulled = false;
  const m = new Matrix4();
  mesh.count = 0;
  return {
    mesh,
    fill(parts: Part[]) {
      const n = Math.min(parts.length, capacity);
      for (let i = 0; i < n; i++) {
        const p = parts[i];
        mesh.setMatrixAt(i, m.makeScale(p.w, p.h, p.d).setPosition(p.x, p.y, p.z));
        (A.seed.array as Float32Array)[i] = p.seed;
        (A.delay.array as Float32Array)[i] = p.delay;
        (A.dur.array as Float32Array)[i] = p.dur;
        (A.kind.array as Float32Array)[i] = p.kind;
        (A.base.array as Float32Array)[i] = p.unfinished ? 2 : p.base ? 1 : 0;
        (A.tint.array as Float32Array).set(p.tint, i * 3);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      // Raycasts test this sphere first. It must follow the instances, or the pointer stops hitting buildings once the window has moved.
      mesh.boundingSphere = null;
      mesh.boundingBox = null;
      for (const a of Object.values(A)) a.needsUpdate = true;
    }
  };
}

/** Rooftop plant (air units, water tanks), the trees, and the park benches. They share the window with the buildings. The lawn and the paths are drawn by the ground. */
export function makeDecor() {
  const box = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshLambertMaterial({ color: rgb(0.55, 0.57, 0.6) }), MAX_PLANT);
  const tank = new InstancedMesh(new CylinderGeometry(0.7, 0.7, 1.4, 12).translate(0, 1.4, 0), new MeshLambertMaterial({ color: rgb(0.45, 0.36, 0.28) }), MAX_PLANT / 3);
  const trunk = new InstancedMesh(new CylinderGeometry(0.06, 0.1, 1, 5).translate(0, 0.5, 0), new MeshLambertMaterial({ color: rgb(0.3, 0.22, 0.16) }), MAX_TREES);
  const crown = new InstancedMesh(broadleaf(), new MeshLambertMaterial({ vertexColors: true }), MAX_TREES);
  const fir = new InstancedMesh(pine(), new MeshLambertMaterial({ vertexColors: true }), MAX_TREES / 2);
  const bench = new InstancedMesh(new BoxGeometry(1.1, 0.34, 0.34).translate(0, 0.27, 0), new MeshLambertMaterial({ color: rgb(0.4, 0.27, 0.16) }), MAX_PARKS * 4);
  const all = [box, tank, trunk, crown, fir, bench];
  for (const m of all) {
    m.frustumCulled = false;
    m.count = 0;
  }
  const m = new Matrix4();
  return {
    meshes: all,
    plantMeshes: [box, tank],
    fill(w: Window3) {
      let nb = 0, nt = 0;
      for (const p of w.plant) {
        if (p.tank) {
          if (nt < MAX_PLANT / 3) tank.setMatrixAt(nt++, m.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y, p.z));
        } else if (nb < MAX_PLANT) box.setMatrixAt(nb++, m.makeScale(p.s * 1.6, p.s * 0.8, p.s).setPosition(p.x, p.y, p.z));
      }
      box.count = nb;
      tank.count = nt;
      // Benches stand beside the stone paths of the parks that have them.
      let nbench = 0;
      for (const p of w.parks) {
        if (nbench + 4 > MAX_PARKS * 4) break;
        const style = p.central ? 0 : parkStyle(Math.round(p.x / PITCH), Math.round(p.z / PITCH));
        if (style === 2) continue;
        for (const [dx, dz, r] of [[4, 2.2, 0], [-4, -2.2, 0], [2.2, -4, 1], [-2.2, 4, 1]]) {
          bench.setMatrixAt(nbench++, m.makeRotationY(r ? Math.PI / 2 : 0).setPosition(p.x + dx, 0.05, p.z + dz));
        }
      }
      bench.count = nbench;
      let n = 0, nc = 0, np = 0;
      for (const t of w.trees) {
        if (n >= MAX_TREES) break;
        // Most are green; a few turn yellow or orange.
        const autumn = t.tone > 0.9;
        const col = autumn ? rgb(0.62 + 0.25 * t.tone, 0.42 + 0.1 * t.tone, 0.08) : rgb(0.14 + 0.16 * t.tone, 0.3 + 0.22 * t.tone, 0.1 + 0.08 * t.tone);
        if (t.kind === 0) {
          const h = 0.8 + t.s * 0.5; // the trunk, and where the crown starts
          trunk.setMatrixAt(n++, m.makeScale(t.s, h, t.s).setPosition(t.x, 0.05, t.z));
          crown.setMatrixAt(nc, m.makeScale(t.s * 1.1, t.s * 1.1, t.s * 1.1).setPosition(t.x, 0.05 + h * 0.8, t.z));
          crown.setColorAt(nc++, col);
        } else if (np < MAX_TREES / 2) {
          const h = 0.35 + 0.3 * t.s;
          trunk.setMatrixAt(n++, m.makeScale(t.s, h, t.s).setPosition(t.x, 0.05, t.z));
          fir.setMatrixAt(np, m.makeScale(t.s * 0.95, t.s * 1.05, t.s * 0.95).setPosition(t.x, 0.05 + h * 0.7, t.z));
          fir.setColorAt(np++, autumn ? rgb(0.1, 0.28, 0.14) : rgb(0.06 + 0.08 * t.tone, 0.2 + 0.14 * t.tone, 0.1 + 0.06 * t.tone));
        }
      }
      trunk.count = n;
      crown.count = nc;
      fir.count = np;
      for (const k of all) {
        k.instanceMatrix.needsUpdate = true;
        if (k.instanceColor) k.instanceColor.needsUpdate = true;
      }
    }
  };
}

export const windowCell = (x: number, z: number) => ({
  ci: Math.round(x / PITCH / STEP) * STEP,
  cj: Math.round(z / PITCH / STEP) * STEP
});
export { h2 };
