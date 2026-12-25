/**
 * The units, colours, and shared shader code of the 3D library. One world unit is about 2.5 m (ADR-0008).
 * A floor is 1.22 units, a car is 1.9 units long, and a person is 0.7 units tall.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat, RepeatWrapping, Vector2, Vector3, Vector4 } from 'three';

export const FLOOR = 1.22;
/** Block centre to block centre. Roads run between blocks, at (i + 0.5) * PITCH. */
export const PITCH = 32;
/** Half the asphalt width, and where the sidewalk ends, from the centre line of a road. */
export const ROAD = 3.2;
export const WALK = 4.6;
/** The centre of a lane, from the centre line. Traffic keeps to the right. */
export const LANE = 1.6;
export const roadCentre = (i: number) => (i + 0.5) * PITCH;

/** A repeatable number in [0, 1) from two whole numbers and a salt. */
export function h2(i: number, j: number, salt = 0) {
  let h = (Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(salt | 0, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export type RGB = [number, number, number];
/** A colour written in display space: the renderer outputs it unchanged. */
export const hexToRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;

/** Side of the noise picture. Red is smooth noise with 256 cells, and green is four octaves of it over `CLOUDY` cells. */
const NOISE = 1024;
const CLOUDY = 32;
/** Smooth noise on the whole picture that repeats after `cells`. It adds `k` times the noise to `out`. */
function addNoise(out: Float32Array, cells: number, k: number, salt: number) {
  const points = new Float32Array(cells * cells);
  for (let i = 0; i < points.length; i++) points[i] = h2(i % cells, Math.floor(i / cells), salt) * k;
  const step = NOISE / cells;
  const at = Array.from({ length: NOISE }, (_, i) => { const c = Math.floor(i / step), t = i / step - c; return [c, (c + 1) % cells, t * t * (3 - 2 * t)] as const; });
  for (let y = 0; y < NOISE; y++) {
    const [j, jj, w] = at[y];
    for (let x = 0; x < NOISE; x++) {
      const [i, ii, u] = at[x];
      const top = points[j * cells + i] * (1 - u) + points[j * cells + ii] * u;
      const low = points[jj * cells + i] * (1 - u) + points[jj * cells + ii] * u;
      out[y * NOISE + x] += top * (1 - w) + low * w;
    }
  }
}
let noise: DataTexture | undefined;
/** One picture for all cities. Its small copies (mipmaps) are the mean of the noise, so far things do not sparkle. */
function noiseMap() {
  if (noise) return noise;
  const [fine, wide] = [new Float32Array(NOISE * NOISE), new Float32Array(NOISE * NOISE).fill(0.03125)];
  addNoise(fine, 256, 1, 77);
  for (let f = 1, k = 0.5; f <= 8; f *= 2, k /= 2) addNoise(wide, CLOUDY * f, k, 80 + f);
  const data = new Uint8Array(NOISE * NOISE * 2);
  for (let i = 0; i < fine.length; i++) {
    data[i * 2] = fine[i] * 255;
    data[i * 2 + 1] = Math.min(1, wide[i]) * 255;
  }
  noise = new DataTexture(data, NOISE, NOISE, RGFormat);
  Object.assign(noise, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
  return noise;
}

export type Uniforms = ReturnType<typeof makeUniforms>;

export function makeUniforms(motion: number) {
  return {
    uNoise: { value: noiseMap() },
    uTime: { value: 0 },
    uMotion: { value: motion },
    uDay: { value: 0 }, // 0 night, 1 day; animates between
    uDpr: { value: 1 },
    uStars: { value: 1 },
    uFogColor: { value: new Vector3(0.1, 0.17, 0.31) },
    uSkyTop: { value: new Vector3(0.015, 0.03, 0.07) }, // the sky overhead; the fog is the sky at the horizon
    uFogNear: { value: 650 },
    uFogFar: { value: 1000 },
    uCloud: { value: 0 }, // 0 fair weather, 1 a closed grey sky
    uWet: { value: 0 }, // 1 after rain: dark, shiny ground with puddles
    uSnow: { value: 0 }, // 1 snow on everything that looks up
    uPrint: { value: 0 }, // 1 the look for paper
    uPick: { value: new Vector2(-1, 0) }, // the building that you point at: its number (`seed` in facade.ts), and how strong it shines
    uPost: { value: 0 }, // 1 when alpha tells the passes of post.ts how much of a mirror a pixel is
    uLightDir: { value: new Vector3(0.4, 0.5, -0.75).normalize() }, // towards the moon or the sun
    uHits: { value: [new Vector4(0, -999, 0, 0), new Vector4(0, -999, 0, 0), new Vector4(0, -999, 0, 0)] } // hovered windows: xyz, strength
  };
}

/**
 * The sky for one view direction: deep blue overhead, bright haze at the horizon, the sun with its glow, and clouds.
 * The dome draws exactly this, and the haze that fades far things uses the same colours, so the two meet without a seam.
 */
export const GLSL_SKY = /* glsl */ `
  uniform vec3 uFogColor;
  uniform vec3 uSkyTop;
  uniform vec3 uLightDir;
  uniform float uDay;
  uniform float uCloud;
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  uniform sampler2D uNoise;
  // Noise is ready made, so each kind costs one look. Detail that is smaller than a pixel becomes its mean value.
  float vnoise(vec2 x) { return texture2D(uNoise, x / 256.0).r; }
  // Four octaves. It repeats after 32 units of p.
  float fbm(vec2 p) { return texture2D(uNoise, p / 32.0).g; }
  vec3 skyHaze(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 col = mix(uFogColor, uSkyTop, 1.0 - exp(-h * 4.2));
    float toLight = max(dot(d, normalize(uLightDir)), 0.0);
    return col + uDay * (1.0 - uCloud) * vec3(1.0, 0.86, 0.62) * 0.16 * pow(toLight, 5.0) * (1.0 - h * 0.5);
  }
  vec3 skyColor(vec3 d) {
    vec3 col = skyHaze(d);
    float toLight = max(dot(d, normalize(uLightDir)), 0.0);
    col += uDay * (1.0 - uCloud) * (vec3(1.0, 0.92, 0.74) * 0.35 * pow(toLight, 90.0) + vec3(1.0, 0.97, 0.88) * 3.0 * smoothstep(0.9994, 0.99975, toLight));
    if (d.y > 0.015) {
      // Fair-weather clouds on a flat layer: thick parts are grey underneath, thin edges are bright.
      vec2 p = d.xz / (d.y + 0.09) * 1.15;
      float n = fbm(p + 4.0);
      float body = smoothstep(0.5 - 0.5 * uCloud, 0.74 - 0.3 * uCloud, n);
      float lit = clamp((n - fbm(p + 4.0 + normalize(uLightDir).xz * 0.12)) * 3.4 + 0.62, 0.0, 1.0);
      vec3 cloud = mix(mix(vec3(0.05, 0.065, 0.1), vec3(0.62, 0.67, 0.75), uDay), mix(vec3(0.13, 0.16, 0.23), vec3(1.0, 0.985, 0.96), uDay), lit);
      cloud = mix(cloud, mix(vec3(0.07, 0.08, 0.1), vec3(0.6, 0.63, 0.67), uDay) * (0.8 + 0.35 * n), uCloud * 0.8);
      col = mix(col, cloud, body * smoothstep(0.015, 0.16, d.y) * 0.92);
    }
    return col;
  }
`;

/** Shared GLSL: the sky and the haze. */
export const GLSL_COMMON = /* glsl */ `
  ${GLSL_SKY}
  // Far things fade into the sky that is behind them, so the world has no visible edge, only distance.
  vec3 fogged(vec3 col, vec3 world, vec3 fogColor, float near, float far) {
    vec3 ray = world - cameraPosition;
    float dist = length(ray);
    return mix(col, skyHaze(ray / max(dist, 0.001)), smoothstep(near, far, dist));
  }
`;
