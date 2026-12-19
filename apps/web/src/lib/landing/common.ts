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
export const WINDOW = 22;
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
/** How built-up a block is, 0 to 1: districts of towers, low rise, and open parks. Smooth, so it reads as terrain. */
export function density(i: number, j: number) {
  return vnoise(i / 8.5, j / 8.5, 11) * 0.7 + vnoise(i / 3.2, j / 3.2, 23) * 0.3;
}
export const isPark = (i: number, j: number) => density(i, j) < 0.3 || (h2(i, j, 5) < 0.05 && density(i, j) < 0.6);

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
    uFogNear: { value: 90 },
    uFogFar: { value: 330 },
    uLightDir: { value: new Vector3(0.4, 0.5, -0.75).normalize() }, // towards the moon or the sun
    uHits: { value: [new Vector4(0, -999, 0, 0), new Vector4(0, -999, 0, 0), new Vector4(0, -999, 0, 0)] } // hovered windows: xyz, strength
  };
}

/** Shared GLSL: hash, fog, and the night-to-day mix. */
export const GLSL_COMMON = /* glsl */ `
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 x) {
    vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 fogged(vec3 col, vec3 world, vec3 fogColor, float near, float far) {
    float haze = smoothstep(near, far, length(world - cameraPosition));
    return mix(col, fogColor, haze);
  }
`;
