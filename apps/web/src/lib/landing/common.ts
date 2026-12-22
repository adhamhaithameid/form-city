/**
 * Shared pieces of the home page scene: units, the street grid, colours, and the uniforms every shader reads.
 * One world unit is about 2.5 m. A floor is 1.22 units, a car is 1.8 units long, a person is 0.7 units tall.
 */
import { Color, LinearSRGBColorSpace, Vector3, Vector4 } from 'three';

export const FLOOR = 1.22;
/** Block centre to block centre. Roads run between blocks, at (i + 0.5) * PITCH. */
export const PITCH = 32;
/** Half the asphalt width, and where the sidewalk ends, from a road's centre line. */
export const ROAD = 3.2;
export const WALK = 4.6;
/** Ground floor height on a main building body: shops and lobbies. */
export const GROUND_FLOOR = 1.9;

/** The city has no edge. Blocks are made around the camera: this many blocks each way, rebuilt every STEP blocks of travel. */
export const WINDOW = 28;
export const STEP = 4;
/** Block (i, j) has its centre at (i * PITCH, j * PITCH). The crane site is block (1, 1). */
export const SITE_BLOCK = { i: 1, j: 1 };

/** A repeatable number in [0, 1) from two block coordinates and a salt. The same block always gets the same city. */
export function h2(i: number, j: number, salt = 0) {
  let h = (Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(salt | 0, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, salt: number) {
  const i = Math.floor(x), j = Math.floor(y);
  const fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j, salt), b = h2(i + 1, j, salt), c = h2(i, j + 1, salt), d = h2(i + 1, j + 1, salt);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
/**
 * The map. It follows Manhattan: a long island between two rivers (blocks i = -11 to 11, running north along -z),
 * Midtown's towers with the Empire State and Chrysler buildings, Central Park with its reservoir north of them,
 * the Financial District with One World Trade far to the south, and lower boroughs across each river.
 * The island runs on forever to the north and south, so the city still has no edge.
 * Rivers are crossed by a bridge on every fifth street.
 */
export const BANK_I = 11; // the last land block on the island, east and west
export const RIVER_BLOCKS = [12, 17] as const; // water blocks, east side; the west side mirrors them
export const BRIDGE_EVERY = 5;
/** Where the water begins and ends, in world x, measured from the middle of the island. */
export const WATER_IN = (BANK_I + 0.5) * PITCH + WALK;
export const WATER_OUT = (RIVER_BLOCKS[1] + 0.5) * PITCH - WALK;
export const isWaterBlock = (i: number) => Math.abs(i) >= RIVER_BLOCKS[0] && Math.abs(i) <= RIVER_BLOCKS[1];
/** Does the avenue with this index exist? The ones in the rivers do not. */
export const roadExists = (i: number) => !isWaterRoad(i);
const isWaterRoad = (i: number) => {
  const x = Math.abs((i + 0.5) * PITCH);
  return x > (BANK_I + 0.6) * PITCH && x < (RIVER_BLOCKS[1] + 0.4) * PITCH;
};
export const isBridge = (j: number) => ((j % BRIDGE_EVERY) + BRIDGE_EVERY) % BRIDGE_EVERY === 0;
/** Is this ground, and not river? Bridges are ground. */
export function isLandAt(x: number, z: number) {
  const ax = Math.abs(x);
  if (ax <= WATER_IN || ax >= WATER_OUT) return true;
  const j = Math.round(z / PITCH - 0.5);
  return isBridge(j) && Math.abs(z - (j + 0.5) * PITCH) < WALK;
}
/** The reservoir in Central Park. */
export const LAKE = { x0: -74, x1: 10, z0: -554, z1: -502 };
/** How far a point is from the middle of the reservoir, in units of its own radius: below 1 is water, 1.34 is the path round it. The ground shader draws the same shape. */
export function lakeValue(x: number, z: number) {
  const qx = (x - (LAKE.x0 + LAKE.x1) / 2) / ((LAKE.x1 - LAKE.x0) / 2);
  const qz = (z - (LAKE.z0 + LAKE.z1) / 2) / ((LAKE.z1 - LAKE.z0) / 2);
  const ang = Math.atan2(qz, qx);
  return Math.hypot(qx, qz) * (1 + 0.07 * Math.sin(ang * 3 + 0.8) + 0.05 * Math.sin(ang * 5 + 2.3));
}
export const isLake = (i: number, j: number) => i >= -2 && i <= 0 && j >= -17 && j <= -16;
export const isCentralPark = (i: number, j: number) => i >= -3 && i <= 1 && j >= -22 && j <= -10;

const gauss = (x: number, c: number, s: number) => Math.exp(-((x - c) * (x - c)) / (2 * s * s));
/** How built-up a block is, 0 to 1: Midtown and the Financial District are dense; the boroughs and the far north are low. */
export function density(i: number, j: number) {
  const base = vnoise(i / 8.5, j / 8.5, 11) * 0.5 + vnoise(i / 3.2, j / 3.2, 23) * 0.5; // about 0.5 +- 0.15
  const island = Math.abs(i + 0.5) <= BANK_I + 0.5;
  const midtown = gauss(i, 0.5, 6) * gauss(j, -4, 5.5);
  const fidi = gauss(i, 0.5, 4) * gauss(j, 27, 4);
  const north = j < -24 ? 0.7 : 1; // uptown is lower
  const boroughs = island ? 1 : 0.62;
  return Math.max(0, Math.min(1, (base * 0.82 * north * boroughs + midtown * 0.75 + fidi * 0.7) * (island ? 1 : 0.9)));
}
type Rect = { i0: number; i1: number; j0: number; j1: number };
const CENTRAL: Rect = { i0: -3, i1: 1, j0: -22, j1: -10 };
/** Away from the middle, a few cells of this many blocks each way hold one park. */
const PARK_CELL = 10;
const touches = (r: Rect, i: number, j: number, margin = 0) => i >= r.i0 - margin && i <= r.i1 + margin && j >= r.j0 - margin && j <= r.j1 + margin;
/** The views and places a park must not take: the first view of the page, the crane's site, and One World Trade. */
const KEEP: Rect[] = [{ i0: -5, i1: 5, j0: -9, j1: 5 }, { i0: 1, i1: 1, j0: 27, j1: 27 }];
const meets = (a: Rect, b: Rect, margin: number) => a.i0 - margin <= b.i1 && a.i1 + margin >= b.i0 && a.j0 - margin <= b.j1 && a.j1 + margin >= b.j0;

/**
 * The park that block (i, j) belongs to, or null. A park is a whole rectangle, at least 3 blocks each way: never one
 * block alone, and never a strip. Parks do not touch each other, so two park blocks side by side are the same park.
 */
export function parkRect(i: number, j: number): Rect | null {
  if (touches(CENTRAL, i, j)) return CENTRAL;
  const ci = Math.floor(i / PARK_CELL), cj = Math.floor(j / PARK_CELL);
  if (h2(ci, cj, 5) > 0.3) return null;
  const w = 3 + Math.floor(h2(ci, cj, 6) * 2), d = 3 + Math.floor(h2(ci, cj, 7) * 2);
  const i0 = ci * PARK_CELL + 1 + Math.floor(h2(ci, cj, 8) * (PARK_CELL - 1 - w)); // one block clear of the cell's edges
  const j0 = cj * PARK_CELL + 1 + Math.floor(h2(ci, cj, 9) * (PARK_CELL - 1 - d));
  const r = { i0, i1: i0 + w - 1, j0, j1: j0 + d - 1 };
  if (!touches(r, i, j)) return null;
  // All of it is on land, clear of the river banks, or the whole park is not made.
  const nearest = r.i0 <= 0 && r.i1 >= 0 ? 0 : Math.min(Math.abs(r.i0), Math.abs(r.i1));
  const farthest = Math.max(Math.abs(r.i0), Math.abs(r.i1));
  if (!(farthest < BANK_I || nearest > RIVER_BLOCKS[1] + 1)) return null;
  if (meets(r, CENTRAL, 1) || KEEP.some((k) => meets(r, k, 0))) return null;
  return r;
}
export const isPark = (i: number, j: number) => !isLake(i, j) && parkRect(i, j) !== null;

/** What a block is: 0 built, 2 a block of a park, 3 the reservoir. The rivers are not blocks. */
export function blockKind(i: number, j: number) {
  if (isWaterBlock(i)) return 0;
  if (isLake(i, j)) return 3;
  return parkRect(i, j) ? 2 : 0;
}
/**
 * A park is one piece of lawn. The roads between its blocks are not there: no asphalt, no sidewalk, no lamps, no cars.
 * Avenue `a` (between blocks a and a + 1) is closed from the sidewalk of the park's north street to the sidewalk of its
 * south street. Street `n` is closed the same way from the west avenue to the east avenue. The roads round a park stay.
 */
export function avenueClosed(a: number, z: number) {
  const p = parkRect(a, Math.round(z / PITCH));
  return p !== null && a < p.i1 && z > (p.j0 - 0.5) * PITCH + WALK && z < (p.j1 + 0.5) * PITCH - WALK;
}
export function streetClosed(n: number, x: number) {
  const p = parkRect(Math.round(x / PITCH), n);
  return p !== null && n < p.j1 && x > (p.i0 - 0.5) * PITCH + WALK && x < (p.i1 + 0.5) * PITCH - WALK;
}

/** A colour written in display space: the renderer outputs it unchanged. */
export const rgb = (r: number, g: number, b: number) => new Color().setRGB(r, g, b, LinearSRGBColorSpace);
export const hex = (h: number) => rgb(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);

/** Road centre lines near a coordinate: the nearest one, as an offset. */
export const roadCentre = (i: number) => (i + 0.5) * PITCH;

export type Uniforms = ReturnType<typeof makeUniforms>;

export function makeUniforms(motion: number) {
  return {
    uTime: { value: 0 },
    uMotion: { value: motion },
    uDay: { value: 0 }, // 0 night, 1 day; animates between
    uDpr: { value: 1 },
    uFogColor: { value: new Vector3(0.1, 0.17, 0.31) },
    uSkyTop: { value: new Vector3(0.015, 0.03, 0.07) }, // the sky overhead; the fog is the sky at the horizon
    uFogNear: { value: 650 },
    uFogFar: { value: 1000 },
    uLightDir: { value: new Vector3(0.4, 0.5, -0.75).normalize() }, // towards the moon or the sun
    uHits: { value: [new Vector4(0, -999, 0, 0), new Vector4(0, -999, 0, 0), new Vector4(0, -999, 0, 0)] } // hovered windows: xyz, strength
  };
}

/**
 * The sky for one view direction: zenith overhead, haze at the horizon, the glow of the city at night and of the sun by day.
 * The sky dome draws exactly this. The haze that fades the far city draws it too, so the two always meet without a seam,
 * whatever shape the ground has. Below the horizon the sky keeps its horizon colour.
 */
export const GLSL_SKY = /* glsl */ `
  uniform vec3 uFogColor;
  uniform vec3 uSkyTop;
  uniform vec3 uLightDir;
  uniform float uDay;
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 col = mix(uFogColor, uSkyTop, pow(h, 0.42));
    float toLight = max(dot(d, normalize(uLightDir)), 0.0);
    col += mix(vec3(0.5, 0.32, 0.16) * 0.1 * pow(1.0 - h, 6.0), vec3(1.0, 0.85, 0.6) * 0.2 * pow(toLight, 6.0) + vec3(1.0, 0.9, 0.7) * 0.2 * pow(toLight, 40.0), uDay);
    return col;
  }
`;

/** Shared GLSL: the sky, hash, fog, and the night-to-day mix. */
export const GLSL_COMMON = /* glsl */ `
  ${GLSL_SKY}
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 x) {
    vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // Far things fade into the sky that is behind them, so the world has no visible edge, only distance.
  vec3 fogged(vec3 col, vec3 world, vec3 fogColor, float near, float far) {
    vec3 ray = world - cameraPosition;
    float dist = length(ray);
    float haze = smoothstep(near, far, dist);
    return mix(col, skyColor(ray / max(dist, 0.001)), haze);
  }
`;
