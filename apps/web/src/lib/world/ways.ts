/**
 * The ground of the suburbs: roads, lanes, drives, yards, and lawns. All are flat strips in one mesh, just over the grass.
 * They are drawn from the lawn up to the main road, and all gravel edges come before all asphalt, so where two roads meet
 * there is one surface.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { FINISH, shared } from './material';
import { GLSL_SURFACE } from './surface';
import { GLSL_COMMON, type Uniforms } from './units';

export interface Strip {
  /** 'wood' is the floor of a forest, and 'meadow' is wild grass. */
  kind: 'wood' | 'meadow' | 'lawn' | 'yard' | 'drive' | 'lane' | 'road';
  a: readonly [number, number];
  b: readonly [number, number];
  half: number;
}
const KIND = { lawn: 0, yard: 1, drive: 2, shoulder: 3, lane: 4, road: 5, wood: 6, meadow: 7 } as const;
const ORDER = ['wood', 'meadow', 'lawn', 'yard', 'drive', 'shoulder', 'lane', 'road'] as const;
const SOFT = 0.5; // the strip is this much wider than its surface, for an uneven edge
const SHOULDER = 1.5;

const PARS = /* glsl */ `
  uniform float uTime;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uWet;
  uniform float uSnow;
  uniform float uPrint;
  varying vec3 vWorldP;
  varying vec3 vWay; // across from the middle, along from the start, kind
  varying vec2 vSizeW; // half width, length
  const float vFade = 0.0;
  ${GLSL_COMMON}
  ${GLSL_SURFACE}
  float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
  void wayAt(inout vec3 col, inout float rough, inout float bump, out float cover) {
    vec2 p = vWorldP.xz;
    float ad = abs(vWay.x), s = vWay.y, half_ = vSizeW.x;
    int kind = int(vWay.z + 0.5);
    float dist = length(cameraPosition - vWorldP);
    float near = 1.0 - smoothstep(10.0, 45.0, dist);
    float stones = near > 0.0 ? vnoise(p * 62.0) * 0.6 + vnoise(p * 150.0) * 0.4 : 0.5;
    float wob = (vnoise(p * 1.3) - 0.5) * 0.16;
    float aa = max(fwidth(ad), 0.02);
    float ends = min(s, vSizeW.y - s);
    cover = 1.0 - smoothstep(half_ - aa, half_ + aa, ad + wob);
    if (kind == 0) {
      // A mown lawn: even, fresh, with stripes, and a soft edge.
      float blades = near > 0.0 ? vnoise(p * vec2(70.0, 26.0)) * 0.55 + vnoise(p * vec2(31.0, 88.0)) * 0.45 : 0.5;
      col = vec3(0.3, 0.42, 0.17) * (0.8 + 0.34 * fbm(p * 1.9)) * mix(1.0, 0.6 + 0.8 * blades, near) * (0.95 + 0.1 * step(0.5, fract(vWay.x * 0.8)));
      rough = 0.96; bump = blades * 0.02 * near;
      cover = (1.0 - smoothstep(half_ - 0.45, half_ + 0.1, ad + wob)) * smoothstep(-0.1, 0.45, ends + wob) * 0.85;
    } else if (kind > 5) {
      // Natural ground, with a wide edge that no ruler made.
      float tuft = fbm(p * 1.9, 4), spots = cloudy(p * 0.05 + 3.0);
      float blades = near > 0.0 ? vnoise(p * vec2(70.0, 26.0)) * 0.55 + vnoise(p * vec2(31.0, 88.0)) * 0.45 : 0.5;
      col = kind == 6 ? mix(vec3(0.17, 0.24, 0.1), vec3(0.31, 0.25, 0.15), smoothstep(0.45, 0.7, cloudy(p * 0.13))) : mix(vec3(0.3, 0.4, 0.17), vec3(0.46, 0.46, 0.24), smoothstep(0.4, 0.7, spots));
      col *= (0.74 + 0.5 * tuft) * mix(1.0, 0.6 + 0.8 * blades, near);
      rough = 0.96; bump = (blades * 0.02 + tuft * 0.03) * near;
      float uneven = (cloudy(p * 0.09) - 0.5) * 16.0;
      cover = (1.0 - smoothstep(half_ - 9.0, half_ - 1.0, ad + uneven)) * smoothstep(1.0, 9.0, ends + uneven);
    } else if (kind == 1) {
      vec2 slab = abs(fract(p / 3.0) - 0.5) * 3.0;
      float joint = 1.0 - smoothstep(0.02, 0.05, 1.5 - max(slab.x, slab.y));
      col = vec3(0.55, 0.54, 0.52) * (0.82 + 0.3 * cloudy(p * 0.7)) * (1.0 - 0.3 * joint) * mix(1.0, 0.8 + 0.4 * stones, near);
      rough = 0.9; bump = -joint * 0.008 * near;
    } else if (kind == 2) {
      vec2 b = bricks(vec2(s, vWay.x), vec2(0.42, 0.21), 0.006);
      vec3 paving = vec3(0.62, 0.57, 0.5) * (0.84 + 0.26 * b.y) * (1.0 - 0.35 * b.x);
      vec3 tar = vec3(0.4, 0.4, 0.405) * (0.8 + 0.34 * cloudy(p * 0.5)) * mix(1.0, 0.72 + 0.56 * stones, near);
      col = half_ > 1.0 ? tar : paving;
      rough = 0.9; bump = (half_ > 1.0 ? stones * 0.0055 : (1.0 - b.x) * 0.006) * near;
    } else if (kind == 3) {
      col = vec3(0.52, 0.48, 0.41) * (0.75 + 0.45 * stones);
      rough = 0.95; bump = stones * 0.006 * near;
      cover = 1.0 - smoothstep(half_ - 0.75, half_ - 0.1, ad + 0.4 * vnoise(p * 4.0));
    } else {
      col = vec3(0.37, 0.37, 0.375) * (0.8 + 0.34 * cloudy(p * 0.5)) * mix(1.0, 0.72 + 0.56 * stones, near);
      float mid = 1.0 - smoothstep(60.0, 260.0, dist);
      if (kind == 5) {
        float oil = line(ad - 1.6, 0.16) * (0.4 + 0.6 * vnoise(p * 1.7));
        col *= 1.0 - (0.1 * line(abs(ad - 1.6) - 0.36, 0.16) + 0.16 * oil) * mid;
        // Paint stops before the crossing at each end.
        float worn = smoothstep(0.24, 0.6, fbm(p * 2.6) + 0.15) * step(4.2, ends);
        float paint = max(line(ad - 2.95, 0.05), line(ad, 0.05) * step(0.42, fract(s / 3.4)));
        float stop_ = step(abs(ends - 3.9), 0.13) * step(0.2, ad) * step(ad, 2.8);
        col = mix(col, vec3(0.86, 0.86, 0.82), max(paint * worn, stop_ * 0.85) * 0.92);
      }
      float crack = near <= 0.0 ? 0.0 : crackAt(fbm(p * 0.9 + 9.0)) * smoothstep(0.62, 0.75, vnoise(p * 0.12 + 3.0)) * near;
      col = mix(col, vec3(0.13), crack * 0.8);
      rough = 0.92; bump = (stones * 0.0055 - crack * 0.006) * near;
    }
    if (uSnow > 0.0) {
      float lies = uSnow * (kind == 0 ? 0.92 : 0.3 * smoothstep(0.35, 0.65, fbm(p * 0.9)));
      col = mix(col, vec3(0.92, 0.94, 0.98), lies); rough = mix(rough, 0.8, lies);
    }
    col *= 1.0 - 0.34 * uWet;
    if (kind != 0) rough = mix(rough, 0.35, uWet);
    if (uPrint > 0.5) { col = vec3(kind == 0 ? 0.97 : 0.82); rough = 1.0; bump = 0.0; }
  }
`;

/** The strips as triangles, in the order in which they lie on each other. */
export function wayGeometry(strips: readonly Strip[]): BufferGeometry {
  const pos: number[] = [];
  const way: number[] = [];
  const size: number[] = [];
  const add = (s: Strip, kind: keyof typeof KIND, half: number) => {
    const [dx, dz] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const len = Math.hypot(dx, dz);
    const [ux, uz] = [dx / len, dz / len];
    const w = half + SOFT;
    const at = (t: number, side: number) => [s.a[0] + ux * t - uz * side * w, 0.02, s.a[1] + uz * t + ux * side * w, side * w, t] as const;
    const [a, b, c, d] = [at(0, -1), at(len, -1), at(len, 1), at(0, 1)];
    for (const v of [a, c, b, a, d, c]) {
      pos.push(v[0], v[1], v[2]);
      way.push(v[3], v[4], KIND[kind]);
      size.push(half, len);
    }
  };
  for (const kind of ORDER)
    for (const s of strips) {
      if (kind === 'shoulder' ? s.kind === 'road' || s.kind === 'lane' : s.kind === kind) add(s, kind, kind === 'shoulder' ? s.half + (s.kind === 'road' ? SHOULDER : 0.9) : s.half);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aWay', new BufferAttribute(new Float32Array(way), 3));
  g.setAttribute('aSize', new BufferAttribute(new Float32Array(size), 2));
  return g;
}

export function makeWays(uniforms: Uniforms, strips: readonly Strip[]): Mesh {
  const material = new MeshStandardMaterial({ transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared(uniforms));
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aWay;\nattribute vec2 aSize;\nvarying vec3 vWorldP;\nvarying vec3 vWay;\nvarying vec2 vSizeW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldP = (modelMatrix * vec4(position, 1.0)).xyz;\nvWay = aWay;\nvSizeW = aSize;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', 'vec3 gCol = vec3(0.5); float gRough = 0.9, gBump = 0.0, gCover = 1.0;\nwayAt(gCol, gRough, gBump, gCover);\nif (gCover < 0.004) discard;\ndiffuseColor = vec4(pow(max(gCol, 0.0), vec3(2.2)), gCover);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'if (gBump != 0.0) normal = pressed(normal, -vViewPosition, gBump);')
      .replace('#include <fog_fragment>', FINISH);
  };
  material.customProgramCacheKey = () => 'ways';
  const mesh = new Mesh(wayGeometry(strips), material);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1; // before every other thing that lets light through
  return mesh;
}
