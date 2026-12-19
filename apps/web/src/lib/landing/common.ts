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

/** City extent in blocks. Block (i, j) has its centre at (i * PITCH, j * PITCH). */
export const BLOCKS = { i: [-7, 7], j: [-12, 2] } as const;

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
