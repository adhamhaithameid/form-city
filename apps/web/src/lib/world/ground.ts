/** The ground of a city: worn roads with marks and crossings, paved sidewalks, squares, parks, and open grass. One shader on one flat disc. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, DataTexture, Mesh, MeshStandardMaterial, NearestFilter, Points, RGBAFormat, ShaderMaterial, Vector2, Vector3 } from 'three';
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
  /** The road to the south, and the rectangle that the net of country roads goes round, with the width of the net. */
  southZ: number;
  core: { x0: number; x1: number; z0: number; z1: number };
  net: number;
}
/** Lakes near the camera: x, z, and radius. The ground draws them. */
const MOST_LAKES = 8;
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
  uniform vec3 uLakes[${MOST_LAKES}];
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
    bump += rows * seen_ * 0.025 * in_ * near;
  }
  // From here to the nearest road of the net, across it.
  float netRoad(float v, float lo, float hi) {
    if (v > lo && v < hi) return v - lo < hi - v ? v - lo : v - hi;
    float w = v >= hi ? v - hi : v - lo;
    return w - floor(w / ${N(land.net)} + 0.5) * ${N(land.net)};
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
    // The net of country roads. Where two meet, there is a crossing with no lines.
    float nx = netRoad(p.x, ${N(land.core.x0)}, ${N(land.core.x1)}), nz = netRoad(p.y, ${N(land.core.z0)}, ${N(land.core.z1)});
    bool inner = p.x > ${N(land.core.x0 + 6)} && p.x < ${N(land.core.x1 - 6)} && p.y > ${N(land.core.z0 + 6)} && p.y < ${N(land.core.z1 - 6)};
    if (!inner) {
      if (abs(nz) < 6.0) countryRoad(nz, p.x, p, near, col, rough, bump);
      if (abs(nx) < 6.0) countryRoad(abs(nz) < ${N(ROAD)} ? 1.0 : nx, p.y, p, near, col, rough, bump);
      if (abs(nx) < ${N(ROAD)} || abs(nz) < ${N(ROAD)}) drive = 1.0;
    }
    // The road to the south begins as a strip of its own (ways.ts), and goes on here.
    if (abs(p.x) > 638.0 && abs(p.y - ${N(land.southZ)}) < 6.0) { countryRoad(p.y - ${N(land.southZ)}, p.x, p, near, col, rough, bump); if (abs(p.y - ${N(land.southZ)}) < ${N(ROAD)}) drive = 1.0; }
    // The river: wet mud at the edge, shallow, then deep. The water moves slowly to the south.
    float d = abs(p.x - (${N(land.river.x)} + ${N(land.bend[0])} * sin(p.y * ${land.bend[1].toFixed(4)} + 1.0) + ${N(land.bend[2])} * sin(p.y * ${land.bend[3].toFixed(4)})));
    d += (vnoise(p * 0.32) - 0.5) * 1.6;
    float half_ = ${N(land.river.half)};
    float bank = 1.0 - smoothstep(half_ + 0.4, half_ + 3.4, d);
    col = mix(col, vec3(0.5, 0.42, 0.3) * (0.7 + 0.5 * vnoise(p * 5.0)), bank * 0.85);
    float water = 1.0 - smoothstep(half_ - 0.12, half_ + 0.12, d);
    float still_ = 0.0;
    for (int k = 0; k < ${MOST_LAKES}; k++) {
      vec2 q = p - uLakes[k].xy;
      float r = uLakes[k].z;
      if (r <= 0.0 || abs(q.x) > r * 1.3 || abs(q.y) > r * 1.3) continue;
      float a = atan(q.y, q.x);
      float edge = length(q) - r * (0.96 + 0.05 * sin(a * 3.0 + r) + 0.03 * sin(a * 5.0 + r * 2.0));
      col = mix(col, vec3(0.7, 0.62, 0.46) * (0.8 + 0.3 * vnoise(p * 5.0)), 1.0 - smoothstep(0.5, 3.6, edge));
      still_ = max(still_, 1.0 - smoothstep(-0.1, 0.1, edge));
      if (edge < 0.0) d = half_ + edge * 0.6; // shallow at the shore, as in the river
    }
    water = max(water, still_);
    if (water > 0.0) {
      float t = uTime;
      // Two layers of waves go down the river at their own pace, so the water never looks like a picture that slides.
      float run = mix(1.0, 0.22, still_); // a lake has waves, and no current
      vec2 flow = p + vec2(still_ * t * 0.35, -t * 1.7 * run), other = p + vec2(0.5 * sin(t * 0.3), -t * 1.05 * run);
      float ripple = 0.75 * vnoise(flow * vec2(1.1, 0.5)) + 0.45 * vnoise(other * vec2(2.3, 0.9) + 4.0) + 0.3 * vnoise(flow * vec2(5.1, 2.3) - t * 0.4);
      vec3 deep = mix(vec3(0.08, 0.2, 0.25), vec3(0.24, 0.4, 0.42), smoothstep(0.35, 1.15, ripple));
      deep += vec3(0.5, 0.58, 0.6) * smoothstep(1.02, 1.3, ripple) * 0.22; // light on the crests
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
    // Where a road only goes round one built block, it is a bend and not a crossing. "turned" has that block at + and +.
    vec2 turned = vec2(u, v);
    float built = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 side = vec2(float(k & 1), float(k >> 1));
      if (!green(i0 + side.x, j0 + side.y)) { built += 1.0; turned = vec2(u, v) * (side * 2.0 - 1.0); }
    }
    bool bend = built > 0.5 && built < 1.5 && !(abs(p.x - ${N(land.spurX)}) < ${N(WALK)} && abs(j0 + 1.0) < 0.5);
    if (bend && turned.x < 0.0 && turned.y < 0.0) {
      // The outer side is round: asphalt, then the sidewalk, then grass.
      float r = length(turned);
      avenue = street = r < ${N(ROAD)};
      du = r; dv = 99.0;
    }
    // The side road to the country road leaves the city here.
    if (!street && abs(p.x - ${N(land.spurX)}) < ${N(ROAD)} && p.y < ${N(-PITCH / 2)} && p.y > ${N(-PITCH / 2 - WALK)}) { avenue = true; du = abs(u); }

    if (avenue || street) {
      drive = 1.0;
      // Asphalt: small stones in tar, oil in the middle of a lane, polished wheel tracks, and sealed cracks.
      float stones = near > 0.0 ? vnoise(p * 62.0) * 0.6 + vnoise(p * 150.0) * 0.4 : 0.5;
      float wear = cloudy(p * 0.5);
      float lane = avenue && !street ? du : (street && !avenue ? dv : 9.0);
      float laneA = fwidth(p.x) + fwidth(p.y); // the lane jumps at a crossing, and p does not
      float tracks = soft(abs(lane - 1.6) - 0.36, 0.16, laneA);
      float oil = soft(lane - 1.6, 0.16, laneA) * (0.4 + 0.6 * vnoise(p * 1.7));
      col = vec3(0.38, 0.38, 0.385) * (0.8 + 0.34 * wear) * mix(1.0, 0.72 + 0.56 * stones, near);
      col *= 1.0 - 0.1 * tracks * mid - 0.22 * oil * mid;
      float crack = near <= 0.0 ? 0.0 : crackAt(fbm(p * 0.9 + 9.0)) * smoothstep(0.62, 0.75, vnoise(p * 0.12 + 3.0)) * near;
      col = mix(col, vec3(0.13), crack * 0.8);
      rough = 0.94 - 0.18 * tracks - 0.25 * oil;
      bump += (stones * 0.0055 - crack * 0.006) * near;
      // Paint: thick when new, worn where wheels go.
      float worn = smoothstep(0.24, 0.62, fbm(p * 2.6, 3) + 0.18 * vnoise(p * 30.0));
      vec3 yellow = vec3(0.86, 0.66, 0.2), white = vec3(0.86, 0.86, 0.83);
      float y = 0.0, w = 0.0;
      if (avenue && !street) {
        float nearA = bend ? 0.0 : step(dv, 11.0);
        y = line(u, 0.055) * max(step(0.45, fract(p.y / 2.4)), nearA);
        w = bend ? 0.0 : max(line(du - 3.0, 0.04), step(abs(dv - 5.0), 0.12) * step(0.15, u * sign(v)) * step(du, 2.8));
        if (bend) w = line(du - 3.0, 0.04);
        else w = max(w, step(0.5, fract(p.x * 1.25)) * step(${N(ROAD + 0.3)}, dv) * step(dv, ${N(WALK - 0.2)}) * step(du, 2.8));
      }
      if (street && !avenue) {
        float nearS = bend ? 0.0 : step(du, 11.0);
        y = line(v, 0.055) * max(step(0.45, fract(p.x / 2.4)), nearS);
        w = bend ? 0.0 : max(line(dv - 3.0, 0.04), step(abs(du - 5.0), 0.12) * step(0.15, -v * sign(u)) * step(dv, 2.8));
        if (bend) w = line(dv - 3.0, 0.04);
        else w = max(w, step(0.5, fract(p.y * 1.25)) * step(${N(ROAD + 0.3)}, du) * step(du, ${N(WALK - 0.2)}) * step(dv, 2.8));
      }
      if (bend && avenue && street) {
        // The middle line and the white edge go round the bend.
        vec2 c = turned - 2.2;
        y = max(c.x, c.y) < 0.0 ? line(length(c) - 2.2, 0.055) : line(c.x > c.y ? turned.y : turned.x, 0.055);
        w = min(turned.x, turned.y) > 0.0 ? 0.0 : line((max(turned.x, turned.y) < 0.0 ? length(turned) : max(-turned.x, -turned.y)) - 3.0, 0.04);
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
          // A path leads to a street or to the next park. Where open land begins, there is none.
          float toX = step(blockAt(vec2(bx + sign(q.x), bz)), 2.5), toZ = step(blockAt(vec2(bx, bz + sign(q.y))), 2.5);
          float armX = max(toX, step(abs(q.x), 3.6)), armZ = max(toZ, step(abs(q.y), 3.6));
          float path = max(max(soft(q.x + wob, 1.0, 0.04) * armZ, soft(q.y + wob, 1.0, 0.04) * armX), soft(ringD, 0.95, 0.04));
          float leaves_ = max(toX * step(abs(q.y), 1.1), toZ * step(abs(q.x), 1.1)) * step(0.0, ringD); // here a path goes through the edge
          float rim = max(max(soft(abs(q.x) - 1.06, 0.07, 0.01) * toZ, soft(abs(q.y) - 1.06, 0.07, 0.01) * toX) * step(4.5, length(q)), soft(abs(ringD) - 1.0, 0.07, 0.01) * (1.0 - leaves_));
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
  const lakes = Array.from({ length: MOST_LAKES }, () => new Vector3());
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared(uniforms), { uParks: { value: tex }, uParkOrg: { value: new Vector2(...org) }, uParkN: { value: n }, uLakes: { value: lakes } });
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
  return { mesh, tex, lakes };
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

