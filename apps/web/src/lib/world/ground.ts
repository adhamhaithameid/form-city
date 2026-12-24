/** The ground of a city: worn roads with marks and crossings, paved sidewalks, squares, parks, and open grass. One shader on one flat disc. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, DataTexture, Mesh, MeshStandardMaterial, NearestFilter, Points, RGBAFormat, ShaderMaterial, Vector2 } from 'three';
import { FINISH, shared } from './material';
import { GLSL_SURFACE } from './surface';
import { GLSL_COMMON, PITCH, ROAD, WALK, roadCentre, type Uniforms } from './units';

const LAMP_GAP = 14;
const LAMP_OFF = 4; // lamp head, from the road centre line
/** Where the park lamps stand, from the block centre: two on each arm of the cross paths. The shader draws their light there. */
export const PARK_LAMP: [number, number][] = [[1.7, 8], [-1.7, -8], [8, -1.7], [-8, 1.7]];

const N = (v: number) => v.toFixed(2);
/** Water, road, and rails outside the city, in world units. The plan is in lib/city/outskirts.ts. */
export interface Land {
  river: { x: number; half: number };
  bend: readonly [number, number, number, number];
  roadZ: number;
  spurX: number;
  tram: { z: number; x0: number; x1: number };
  /** The south-east block of the city. */
  last: [number, number];
}
const groundPars = (land: Land) => /* glsl */ `
  uniform sampler2D uParks;
  uniform vec2 uParkOrg;
  uniform float uParkN;
  uniform float uTime;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uWet;
  uniform float uSnow;
  uniform float uPrint;
  uniform float uPost;
  varying vec3 vWorldP;
  float gMirror = 0.0;
  const float vFade = 0.0;
  ${GLSL_COMMON}
  ${GLSL_SURFACE}
  // A painted line, smooth at any distance.
  float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
  float soft(float d, float w, float a) { return 1.0 - smoothstep(w - a, w + a, abs(d)); }
  // What the map says about a block: 0 built, 2 park, 3 open land.
  float blockAt(vec2 b) {
    vec2 t = (b - uParkOrg + 0.5) / uParkN;
    if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) return 3.0;
    return floor(texture2D(uParks, t).r * 255.0 + 0.5);
  }
  bool green(float i, float j) { return blockAt(vec2(i, j)) > 1.5; }

  // The country road: worn asphalt, white lines, and a gravel edge. d is the distance from its middle, s the way along it.
  void countryRoad(float d, float s, vec2 p, float near, inout vec3 col, inout float rough, inout float bump) {
    float stones = near > 0.0 ? vnoise(p * 62.0) * 0.6 + vnoise(p * 150.0) * 0.4 : 0.5;
    float ad = abs(d);
    float edge = ${N(ROAD)} + (vnoise(p * 1.3) - 0.5) * 0.12;
    float gravel = 1.0 - smoothstep(edge + 0.5, edge + 1.1, ad + 0.3 * vnoise(p * 4.0));
    col = mix(col, vec3(0.52, 0.48, 0.41) * (0.75 + 0.45 * stones), gravel);
    float on = 1.0 - smoothstep(edge - 0.03, edge + 0.03, ad);
    vec3 tar = vec3(0.37, 0.37, 0.375) * (0.8 + 0.34 * cloudy(p * 0.5)) * mix(1.0, 0.72 + 0.56 * stones, near);
    tar *= 1.0 - 0.1 * line(abs(ad - 1.6) - 0.36, 0.16);
    float paint = max(line(ad - 2.95, 0.05), line(d, 0.05) * step(0.42, fract(s / 3.4)));
    tar = mix(tar, vec3(0.86, 0.86, 0.82), paint * smoothstep(0.24, 0.6, fbm(p * 2.6, 3) + 0.15) * 0.92);
    col = mix(col, tar, on);
    rough = mix(rough, 0.9, max(on, gravel));
    bump = mix(bump, stones * 0.0055 * near, max(on, gravel));
  }
  // Fields of a farm, far from the city: rows of a crop, with a hedge round each field.
  void fields(vec2 p, float near, inout vec3 col, inout float bump) {
    vec2 c = vec2(${N(land.last[0] * PITCH / 2)}, ${N(land.last[1] * PITCH / 2)});
    vec2 h = c + ${N(PITCH * 2.3)};
    vec2 out2 = max(abs(p - c) - h, 0.0);
    float away = smoothstep(0.0, 26.0, length(out2));
    if (away <= 0.0) return;
    vec2 q = mat2(0.966, 0.259, -0.259, 0.966) * p;
    q.x += 26.0 * floor(q.y / 44.0);
    vec2 id = floor(q / vec2(68.0, 44.0)), f = fract(q / vec2(68.0, 44.0)) * vec2(68.0, 44.0);
    float k = hash(id + 3.7);
    if (k > 0.72) return; // wild meadow
    float inset = min(min(f.x, 68.0 - f.x), min(f.y, 44.0 - f.y));
    vec3 crop = k < 0.2 ? vec3(0.68, 0.57, 0.29) : (k < 0.38 ? vec3(0.34, 0.45, 0.16) : (k < 0.52 ? vec3(0.44, 0.33, 0.22) : vec3(0.42, 0.5, 0.22)));
    float across = hash(id) < 0.5 ? f.x : f.y;
    float rows = 0.5 + 0.5 * sin(across * 5.2);
    float seen_ = 1.0 - smoothstep(0.4, 1.2, fwidth(across) * 5.2);
    crop *= (0.84 + 0.28 * cloudy(p * 0.35)) * mix(0.96, 0.8 + 0.34 * rows, seen_);
    crop *= 1.0 - 0.18 * line(abs(fract(across / 9.0) - 0.5) * 9.0 - 0.5, 0.16); // the tracks of the tractor
    float in_ = smoothstep(1.6, 2.2, inset) * away;
    col = mix(col, crop, in_ * 0.92);
    float hedge = (1.0 - smoothstep(0.7, 1.5, inset + 0.7 * vnoise(p * 0.8))) * away;
    col = mix(col, vec3(0.13, 0.2, 0.08) * (0.7 + 0.7 * vnoise(p * 2.3)), hedge * 0.85);
    bump += rows * seen_ * 0.05 * in_ * near;
  }
  /** Everything outside the city. Returns 1 on water. */
  float outside(vec2 p, float near, inout vec3 col, inout float rough, inout float bump, inout float drive) {
    fields(p, near, col, bump);
    vec2 c = vec2(${N(land.last[0] * PITCH)}, ${N(land.last[1] * PITCH)});
    // A dirt path from the first street to the foot bridge, and on into the trees.
    float pathZ = ${N(PITCH / 2 - 8)} + 1.6 * sin(p.x * 0.09);
    float path = soft(p.y - pathZ, 0.75, 0.25) * step(p.x, ${N(-PITCH / 2 - WALK)}) * smoothstep(-190.0, -150.0, p.x);
    col = mix(col, vec3(0.58, 0.49, 0.36) * (0.8 + 0.35 * vnoise(p * 6.0)), path * 0.9);
    if (abs(p.y - ${N(land.roadZ)}) < 6.0) countryRoad(p.y - ${N(land.roadZ)}, p.x, p, near, col, rough, bump);
    if (abs(p.x - ${N(land.spurX)}) < 6.0 && p.y < ${N(-PITCH / 2 - ROAD)} && p.y > ${N(land.roadZ + ROAD)}) countryRoad(p.x - ${N(land.spurX)}, p.y, p, near, col, rough, bump);
    if (abs(p.y - ${N(land.roadZ)}) < ${N(ROAD)} || (abs(p.x - ${N(land.spurX)}) < ${N(ROAD)} && p.y < ${N(-PITCH / 2)} && p.y > ${N(land.roadZ)})) drive = 1.0;
    // The river: wet mud at the edge, shallow, then deep. The water moves slowly to the south.
    float d = abs(p.x - (${N(land.river.x)} + ${N(land.bend[0])} * sin(p.y * ${land.bend[1].toFixed(4)} + 1.0) + ${N(land.bend[2])} * sin(p.y * ${land.bend[3].toFixed(4)})));
    d += (vnoise(p * 0.32) - 0.5) * 1.6;
    float half_ = ${N(land.river.half)};
    float bank = 1.0 - smoothstep(half_ + 0.4, half_ + 3.4, d);
    col = mix(col, vec3(0.5, 0.42, 0.3) * (0.7 + 0.5 * vnoise(p * 5.0)), bank * 0.85);
    float water = 1.0 - smoothstep(half_ - 0.12, half_ + 0.12, d);
    if (water > 0.0) {
      float t = uTime;
      vec2 flow = p + vec2(0.0, -t * 0.5);
      float ripple = vnoise(flow * vec2(1.1, 0.55)) + 0.5 * vnoise(flow * vec2(3.1, 1.7) + t * 0.2);
      vec3 deep = mix(vec3(0.12, 0.22, 0.24), vec3(0.2, 0.33, 0.32), ripple * 0.6);
      vec3 w = mix(deep, vec3(0.42, 0.43, 0.33), smoothstep(half_ - 2.6, half_, d) * 0.8);
      w = mix(w, vec3(0.86, 0.9, 0.9), smoothstep(half_ - 0.5, half_ - 0.05, d) * smoothstep(0.75, 1.05, ripple) * 0.4);
      col = mix(col, w, water);
      rough = mix(rough, 0.2, water);
      bump = mix(bump, ripple * 0.035, water);
    }
    return water;
  }

  void groundAt(inout vec3 col, inout float rough, inout vec3 emit, inout float bump) {
    vec2 p = vWorldP.xz;
    float P = ${N(PITCH)};
    float dist = length(cameraPosition - vWorldP);
    float near = 1.0 - smoothstep(10.0, 45.0, dist);
    float mid = 1.0 - smoothstep(60.0, 260.0, dist);
    // Distance across each road: u for roads along z (avenues), v for roads along x (streets).
    float u = mod(p.x, P) - P * 0.5;
    float v = mod(p.y, P) - P * 0.5;
    float du = abs(u), dv = abs(v);
    float i0 = floor(p.x / P), j0 = floor(p.y / P);
    float bx = floor(p.x / P + 0.5), bz = floor(p.y / P + 0.5);
    bool avenue = du < ${N(ROAD)}, street = dv < ${N(ROAD)};
    // Between two green blocks there is no road: the grass runs on.
    bool four = green(i0, j0) && green(i0 + 1.0, j0) && green(i0, j0 + 1.0) && green(i0 + 1.0, j0 + 1.0);
    float water = 0.0; // 1 on the river: rain and snow leave it alone
    float drive = 0.0; // 1 where cars keep the snow away
    bool goneA = du < ${N(WALK + 0.6)} && (dv < ${N(ROAD)} ? four : (green(i0, bz) && green(i0 + 1.0, bz)));
    bool goneS = dv < ${N(WALK + 0.6)} && (du < ${N(ROAD)} ? four : (green(bx, j0) && green(bx, j0 + 1.0)));
    if (goneA) { avenue = false; du = 99.0; }
    if (goneS) { street = false; dv = 99.0; }
    // The side road to the country road leaves the city here.
    if (!street && abs(p.x - ${N(land.spurX)}) < ${N(ROAD)} && p.y < ${N(-PITCH / 2)} && p.y > ${N(-PITCH / 2 - WALK)}) { avenue = true; du = abs(u); }

    if (avenue || street) {
      drive = 1.0;
      // Asphalt: small stones in tar, oil in the middle of a lane, polished wheel tracks, repairs, and sealed cracks.
      float stones = near > 0.0 ? vnoise(p * 62.0) * 0.6 + vnoise(p * 150.0) * 0.4 : 0.5;
      float wear = cloudy(p * 0.5);
      float lane = avenue && !street ? du : (street && !avenue ? dv : 1.6);
      float tracks = line(abs(lane - 1.6) - 0.36, 0.16);
      float oil = line(lane - 1.6, 0.16) * (0.4 + 0.6 * vnoise(p * 1.7));
      vec2 cell = floor(p / vec2(4.3, 3.1));
      vec2 pf = fract(p / vec2(4.3, 3.1));
      float repair = step(0.95, hash(cell)) * step(0.16, pf.x) * step(pf.x, 0.7) * step(0.2, pf.y) * step(pf.y, 0.75);
      col = vec3(0.38, 0.38, 0.385) * (0.8 + 0.34 * wear) * mix(1.0, 0.72 + 0.56 * stones, near);
      col *= 1.0 - 0.1 * tracks * mid - 0.22 * oil * mid;
      col = mix(col, vec3(0.2, 0.2, 0.21) * (0.85 + 0.3 * stones), repair * 0.45);
      float crackN = near > 0.0 ? abs(fbm(p * 0.9 + 9.0) - 0.5) : 1.0;
      float crack = (1.0 - smoothstep(0.002, 0.007, crackN)) * smoothstep(0.62, 0.75, vnoise(p * 0.12 + 3.0)) * near;
      col = mix(col, vec3(0.13), crack * 0.8);
      rough = 0.94 - 0.18 * tracks - 0.25 * oil;
      bump += (stones * 0.0055 - crack * 0.006) * near;
      // Paint: thick when new, worn where wheels go.
      float worn = smoothstep(0.24, 0.62, fbm(p * 2.6, 3) + 0.18 * vnoise(p * 30.0));
      vec3 yellow = vec3(0.86, 0.66, 0.2), white = vec3(0.86, 0.86, 0.83);
      float y = 0.0, w = 0.0;
      if (avenue && !street) {
        float nearA = step(dv, 11.0);
        y = line(u, 0.055) * max(step(0.45, fract(p.y / 2.4)), nearA);
        w = max(line(du - 3.0, 0.04), step(abs(dv - 5.0), 0.12) * step(0.15, u * sign(v)) * step(du, 2.8));
        w = max(w, step(0.5, fract(p.x * 1.25)) * step(${N(ROAD + 0.3)}, dv) * step(dv, ${N(WALK - 0.2)}) * step(du, 2.8));
      }
      if (street && !avenue) {
        float nearS = step(du, 11.0);
        y = line(v, 0.055) * max(step(0.45, fract(p.x / 2.4)), nearS);
        w = max(line(dv - 3.0, 0.04), step(abs(du - 5.0), 0.12) * step(0.15, -v * sign(u)) * step(dv, 2.8));
        w = max(w, step(0.5, fract(p.y * 1.25)) * step(${N(ROAD + 0.3)}, du) * step(du, ${N(WALK - 0.2)}) * step(dv, 2.8));
      }
      col = mix(col, yellow * (0.86 + 0.2 * stones), y * worn * 0.92);
      col = mix(col, white * (0.86 + 0.2 * stones), w * worn * 0.94);
      rough = mix(rough, 0.6, max(y, w) * worn);
      // A manhole now and then.
      vec2 mc = (floor(p / 16.0) + 0.5) * 16.0 + vec2(1.1, 0.7);
      float md = length(p - mc);
      float lid = 1.0 - smoothstep(0.32, 0.335, md);
      if (lid > 0.0) {
        float grid = step(0.35, fract(p.x * 13.0)) * step(0.35, fract(p.y * 13.0));
        col = mix(col, vec3(0.2, 0.19, 0.18) * (0.7 + 0.4 * grid), lid);
        rough = mix(rough, 0.45, lid);
        bump += grid * lid * 0.004 * near;
      }
    } else if (du < ${N(WALK)} || dv < ${N(WALK)}) {
      // Sidewalk: concrete slabs, each a little different, with a granite kerb.
      float curb = min(du, dv) - ${N(ROAD)};
      if (curb < 0.2) {
        float joint = line(fract((du < dv ? p.y : p.x) / 1.1) - 0.5, 0.008);
        col = vec3(0.6, 0.59, 0.57) * (0.82 + 0.3 * fbm(p * 7.0)) * (1.0 - 0.4 * joint);
        rough = 0.75;
        bump += (smoothstep(0.0, 0.07, curb) * 0.05 + vnoise(p * 80.0) * 0.0015) * near;
      } else {
        vec2 b = bricks(p, vec2(0.62, 0.62), 0.006);
        col = vec3(0.7, 0.68, 0.64) * (0.92 + 0.1 * b.y * mid + 0.16 * (cloudy(p * 1.1) - 0.5)) * (1.0 - 0.32 * b.x * mid);
        col *= 1.0 - 0.14 * step(0.93, vnoise(p * 6.0)) * near; // old chewing gum
        rough = 0.88;
        bump += ((1.0 - b.x) * 0.006 + vnoise(p * 70.0) * 0.0016) * near;
      }
    } else {
      float blk = blockAt(vec2(bx, bz));
      if (blk < 0.5) {
        vec2 b = bricks(p, vec2(0.5, 0.25), 0.006);
        col = vec3(0.52, 0.5, 0.47) * (0.8 + 0.3 * b.y) * (1.0 - 0.4 * b.x);
        rough = 0.9;
        bump += (1.0 - b.x) * 0.006 * near;
      } else {
        // Grass: blades close up, mown stripes in a park, dry and lush places in the open land.
        float blades = near > 0.0 ? vnoise(p * vec2(70.0, 26.0)) * 0.55 + vnoise(p * vec2(31.0, 88.0) + 5.0) * 0.45 : 0.5;
        float tuft = fbm(p * 1.9, 4);
        float meadow = smoothstep(0.38, 0.72, cloudy(p * 0.045 + 7.0));
        vec3 lush = vec3(0.29, 0.375, 0.185), dry = vec3(0.49, 0.47, 0.28);
        col = mix(lush, dry, meadow * (blk > 2.5 ? 0.62 : 0.12) + 0.2 * (tuft - 0.4));
        col *= 0.74 + 0.5 * tuft;
        col *= mix(1.0, 0.55 + 0.9 * blades, near);
        if (blk < 2.5) col *= 0.95 + 0.1 * step(0.5, fract(p.x * 0.22 + p.y * 0.04));
        else col = mix(col, vec3(0.4, 0.31, 0.21), smoothstep(0.66, 0.78, cloudy(p * 0.16 + 31.0)) * 0.55); // bare earth
        rough = 0.96;
        bump += (blades * 0.02 + tuft * 0.03) * near;
        if (blk > 2.5) water = outside(p, near, col, rough, bump, drive);
        // Paths of a park: packed gravel with a stone edge, and a round plaza where they meet.
        vec2 q = p - vec2(bx, bz) * P;
        if (blk < 2.5) {
          float wob = (vnoise(p * 1.7) - 0.5) * 0.12;
          float ringD = length(q) - 3.6;
          float path = max(max(soft(q.x + wob, 1.0, 0.04), soft(q.y + wob, 1.0, 0.04)), soft(ringD, 0.95, 0.04));
          float rim = max(max(soft(abs(q.x) - 1.06, 0.07, 0.01), soft(abs(q.y) - 1.06, 0.07, 0.01)) * step(4.5, length(q)), soft(abs(ringD) - 1.0, 0.07, 0.01) * step(1.1, min(abs(q.x), abs(q.y)) + step(ringD, 0.0) * 2.0));
          float gravel = near > 0.0 ? vnoise(p * 44.0) * 0.6 + vnoise(p * 110.0) * 0.4 : 0.5;
          vec3 sand = vec3(0.68, 0.6, 0.47) * (0.78 + 0.36 * mix(0.5, gravel, near) + 0.2 * (tuft - 0.5));
          col = mix(col, sand, path);
          col = mix(col, vec3(0.6, 0.58, 0.54) * (0.8 + 0.3 * gravel), rim * 0.9);
          rough = mix(rough, 0.92, path);
          bump = mix(bump, gravel * 0.007 * near, path);
          // Light under the park lamps at night.
          vec2 aq = abs(q);
          float lampD = min(length(aq - vec2(1.7, 8.0)), length(aq - vec2(8.0, 1.7)));
          emit += vec3(1.0, 0.72, 0.4) * exp(-lampD * lampD / 7.0) * 0.2;
        }
      }
      // Soil and longer grass where a lawn meets a sidewalk.
      float edge = min(du, dv) - ${N(WALK)};
      if (blk > 0.5 && edge < 0.5) col *= 0.72 + 0.28 * smoothstep(0.0, 0.5, edge);
    }

    if (uSnow > 0.0) {
      float lies = uSnow * (1.0 - water) * mix(0.9 + 0.1 * vnoise(p * 1.7), 0.3 * smoothstep(0.35, 0.65, fbm(p * 0.9)), drive);
      col = mix(col, vec3(0.92, 0.94, 0.98) * (0.95 + 0.08 * fbm(p * 1.4)), lies);
      rough = mix(rough, 0.8, lies);
      bump = mix(bump, fbm(p * 2.2) * 0.03 * near, lies);
    }
    if (uWet > 0.0) {
      float puddle = smoothstep(0.52, 0.62, cloudy(p * 0.33 + 17.0)) * max(drive * (1.0 - smoothstep(120.0, 320.0, dist)), 0.35 * mid) * (1.0 - water);
      col *= 1.0 - 0.34 * uWet * (1.0 - water);
      rough = mix(rough, mix(rough * 0.62, 0.05, puddle), uWet);
      bump *= 1.0 - uWet * puddle * 0.9;
      gMirror = uWet * max(puddle * 0.9, 0.22 * drive);
      // Rings where drops fall.
      vec2 cell = floor(p * 1.6), pf = fract(p * 1.6) - 0.5;
      float age = fract(uTime * 0.9 + hash(cell));
      bump += uWet * puddle * near * 0.01 * (1.0 - age) * (1.0 - smoothstep(0.02, 0.07, abs(length(pf - (hash(cell + 7.0) - 0.5) * 0.4) - age * 0.4)));
    }
    gMirror = max(gMirror, water * 0.8);
    if (uPrint > 0.5) { col = vec3(drive > 0.5 ? 0.8 : (water > 0.5 ? 0.88 : 0.97)); rough = 1.0; bump = 0.0; }
    // Lamp light on the ground at night: pools along both sides of every road that is there.
    float along = abs(mod(p.y, ${N(LAMP_GAP)}) - ${N(LAMP_GAP / 2)}), across = abs(abs(u) - ${N(LAMP_OFF)});
    float along2 = abs(mod(p.x, ${N(LAMP_GAP)}) - ${N(LAMP_GAP / 2)}), across2 = abs(abs(v) - ${N(LAMP_OFF)});
    float noA = green(i0, bz) && green(i0 + 1.0, bz) ? 0.0 : 1.0, noS = green(bx, j0) && green(bx, j0 + 1.0) ? 0.0 : 1.0;
    float pool = exp(-(along * along + across * across) / 11.0) * noA + exp(-(along2 * along2 + across2 * across2) / 11.0) * noS;
    emit += vec3(1.0, 0.72, 0.42) * min(pool, 1.3) * 0.44;
  }
`;

/**
 * `kinds` is a square map, `n` blocks on each side, whose first block is `org`: 0 built, 2 park, 3 open land.
 * Everything outside the map is open land, so the city has no square edge.
 */
export function makeGround(uniforms: Uniforms, kinds: Uint8Array, n: number, org: [number, number], size: number, land: Land) {
  const data = new Uint8Array(n * n * 4);
  kinds.forEach((k, i) => (data[i * 4] = k));
  const tex = new DataTexture(data, n, n, RGBAFormat);
  tex.magFilter = tex.minFilter = NearestFilter;
  tex.needsUpdate = true;
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared(uniforms), { uParks: { value: tex }, uParkOrg: { value: new Vector2(...org) }, uParkN: { value: n } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldP = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${groundPars(land)}`)
      .replace('#include <color_fragment>', 'vec3 gCol = vec3(0.5), gEmit = vec3(0.0); float gRough = 0.9, gBump = 0.0;\ngroundAt(gCol, gRough, gEmit, gBump);\ndiffuseColor.rgb = pow(max(gCol, 0.0), vec3(2.2));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'if (gBump != 0.0) normal = pressed(normal, -vViewPosition, gBump);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * gEmit * (1.0 - uDay) * 3.4;')
      .replace('#include <fog_fragment>', `${FINISH}\ngl_FragColor.a = 1.0 - uPost * gMirror;`);
  };
  material.customProgramCacheKey = () => `ground:${JSON.stringify(land)}`;
  const mesh = new Mesh(new CircleGeometry(size, 96), material);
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

