/**
 * Facades: one instanced mesh for every body. The shader builds the wall (brick, cut stone, metal panels) and the windows,
 * with a room behind each pane. One row of windows is one floor, so people can count floors.
 * Styles: 0 office, 1 flats, 2 stone, 3 paving (a site), 4 round tank, 5 round planted tower (4 and 5 need the cylinder mesh).
 * Each style has looks that follow real walls: an office can be metal panels, a glass curtain wall, or concrete with ribbon windows.
 */
import { BoxGeometry, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { FINISH, shared } from './material';
import { GLSL_SURFACE } from './surface';
import { FLOOR, GLSL_COMMON, type RGB, type Uniforms } from './units';

const PARS = /* glsl */ `
  varying vec3 vWorldP;
  varying vec3 vLocal;
  varying vec2 vCell;
  flat varying vec3 vN;
  flat varying vec3 vSize;
  flat varying vec3 vTint;
  flat varying float vSeed;
  flat varying float vKind;
  flat varying float vFace;
  flat varying float vBase;
  flat varying float vLit; // the share of windows that are lit at night
  flat varying float vFade;
  flat varying float vLook; // which wall of its style: 0, 1, or 2
`;
const VERT_PARS = /* glsl */ `
  attribute float aSeed;
  attribute float aKind;
  attribute float aBase;
  attribute vec3 aTint;
  attribute float aLit;
  attribute float aFade;
  attribute float aLook;
  ${PARS}
`;
const VERT = /* glsl */ `
  #include <begin_vertex>
  vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  bool sideX = abs(normal.x) > 0.5;
  // Window cells come from the real size of the box, so a rising building reveals windows and never squashes them.
  vCell = vec2((sideX ? position.z : position.x) + 0.5, position.y) * vec2(sideX ? sc.z : sc.x, sc.y);
  vLocal = position;
  vSize = sc;
  vN = normal;
  vFace = sideX ? 1.0 : 0.0;
  vSeed = aSeed; vKind = aKind; vBase = aBase; vTint = aTint; vLit = aLit; vFade = aFade; vLook = aLook;
  vWorldP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
`;

const FRAG_PARS = /* glsl */ `
  ${PARS}
  uniform float uTime;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uSnow;
  uniform float uPost;
  uniform float uWet;
  uniform float uPrint;
  uniform vec2 uPick;
  ${GLSL_COMMON}
  ${GLSL_SURFACE}
  struct Surface { vec3 color; float rough; float metal; vec3 emit; float bump; };

  // A lit room seen through glass: warm or cool light, brighter at the ceiling, and one of a dozen things to see in it.
  vec3 room(vec2 f, float r2, float r3) {
    vec3 warm = vec3(1.0, 0.76, 0.42);
    vec3 cool = vec3(0.8, 0.9, 1.0);
    vec3 amber = vec3(1.0, 0.58, 0.26);
    vec3 c = r2 < 0.6 ? warm : (r2 < 0.85 ? cool : amber);
    c *= 0.75 + 0.45 * f.y; // ceiling light
    float t = uTime;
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


  /**
   * Look into a room through a pane: follow the view ray to the side wall, the floor, the ceiling, or the back wall.
   * f is the place on the window (0 to 1), size is the window in world units.
   */
  vec3 behindGlass(vec2 f, vec2 size, vec3 N, float r2, float r3, float lit) {
    vec3 ray = normalize(vWorldP - cameraPosition);
    vec3 along = vFace > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 d = vec3(dot(ray, along), ray.y, max(-dot(ray, N), 0.02));
    vec2 p = (f - 0.5) * size;
    float deep = 1.15;
    vec2 half_ = size * 0.5 + vec2(0.06, 0.03);
    vec2 t2 = (sign(d.xy) * half_ - p) / (d.xy + vec2(1e-4) * sign(d.xy + 1e-6));
    float tb = deep / d.z;
    float t = min(tb, min(t2.x, t2.y));
    vec3 h = vec3(p + d.xy * t, d.z * t);
    vec3 wall = mix(vec3(0.72, 0.66, 0.56), vec3(0.6, 0.66, 0.7), step(0.6, r2)) * (0.85 + 0.3 * r3);
    vec3 c;
    if (t == tb) {
      vec2 g = clamp(h.xy / size + 0.5, 0.0, 1.0);
      c = lit > 0.5 ? room(g, r2, r3) : wall * 0.7;
      // Something stands at the back: a cupboard, a picture, a plant.
      float thing = step(abs(g.x - 0.3 - 0.4 * r2), 0.16) * step(g.y, 0.3 + 0.35 * r3);
      c *= 1.0 - 0.55 * thing;
    } else if (t == t2.y) c = d.y < 0.0 ? wall * vec3(0.62, 0.46, 0.34) : wall * 1.15;
    else c = wall * 0.82;
    float fall = 1.0 - 0.55 * h.z / deep;
    vec3 warm = r2 < 0.6 ? vec3(1.0, 0.78, 0.5) : (r2 < 0.85 ? vec3(0.86, 0.93, 1.0) : vec3(1.0, 0.64, 0.36));
    vec3 day = c * fall * 0.46;
    vec3 night = lit > 0.5 ? c * warm * fall * (1.1 + 0.5 * r3) : c * 0.022;
    return mix(night, day, uDay);
  }

  /** The wall between the windows. */
  void wallOf(vec2 p, float near, inout Surface s) {
    float grime = fbm(vWorldP.xz * 0.35 + vWorldP.y * 0.22);
    // The colour of the district lies over the colour of the real material, as paint or glaze does.
    if (vKind < 0.5 && vLook > 1.5) {
      // Pale cast concrete, with the marks of the boards.
      vec2 b = bricks(p, vec2(1.64, GROUND_H * 0.5), 0.01);
      s.color = mix(vec3(0.82, 0.8, 0.76), vTint, 0.3) * (0.92 + 0.14 * fbm(p * 2.2)) * (1.0 - 0.25 * b.x);
      s.rough = 0.88; s.metal = 0.0;
      s.bump += ((1.0 - b.x) * 0.006 + vnoise(p * vec2(4.0, 46.0)) * 0.002) * near;
    } else if (vKind < 0.5 && vLook > 0.5) {
      // Coloured glass in front of each floor slab.
      s.color = mix(vec3(0.3, 0.36, 0.4), vTint, 0.6);
      s.rough = 0.16; s.metal = 0.45;
    } else if (vKind < 0.5) {
      // Metal panels with fine joints.
      vec2 b = bricks(p + vec2(0.0, 0.0), vec2(1.64, GROUND_H), 0.012);
      s.color = mix(vec3(0.62, 0.62, 0.6), vTint, 0.72) * (1.0 + 0.1 * b.y) * (1.0 - 0.4 * b.x);
      s.rough = 0.5; s.metal = 0.12;
      s.bump += (1.0 - b.x) * 0.006 * near;
    } else if (vKind < 1.5 && vLook > 0.5) {
      // Painted render: soft trowel marks, and fine cracks.
      float coat = fbm(p * 1.4 + vSeed);
      s.color = mix(vec3(0.9, 0.86, 0.77), vTint, vLook > 1.5 ? 0.22 : 0.5) * (0.88 + 0.2 * coat);
      float crack = near <= 0.0 ? 0.0 : crackAt(fbm(p * 1.3 + 4.0)) * smoothstep(0.55, 0.7, vnoise(p * 0.4 + vSeed));
      s.color *= 1.0 - 0.3 * crack * near;
      s.rough = 0.95; s.metal = 0.0;
      if (near > 0.0) s.bump += (vnoise(p * 34.0) * 0.003 + fbm(p * 9.0) * 0.004) * near;
    } else if (vKind < 1.5) {
      vec2 b = bricks(p, vec2(0.19, 0.066), 0.006);
      vec3 clay = mix(vec3(0.6, 0.42, 0.33), vTint, 0.62) * (0.9 + 0.34 * b.y) * mix(vec3(1.0), vec3(1.08, 0.96, 0.88), step(0.6, fract(b.y * 7.0)));
      s.color = mix(clay, mix(vTint, vec3(0.8, 0.77, 0.72), 0.6), b.x * 0.65);
      s.rough = 0.9; s.metal = 0.0;
      if (near > 0.0) s.bump += ((1.0 - b.x) * 0.009 + vnoise(p * 70.0) * 0.002) * near;
    } else {
      vec2 b = bricks(p, vLook > 0.5 ? vec2(1.1, 0.61) : vec2(0.66, 0.305), 0.007);
      s.color = mix(vTint, vec3(0.85, 0.8, 0.7), vLook > 0.5 ? 0.62 : 0.4) * (0.96 + 0.16 * b.y + 0.2 * (fbm(p * 3.0) - 0.5)) * (1.0 - 0.28 * b.x);
      s.rough = 0.84; s.metal = 0.0;
      if (near > 0.0) s.bump += ((1.0 - b.x) * 0.012 + fbm(p * 14.0) * 0.006) * near;
    }
    // Rain leaves streaks, and the foot of a wall is darker.
    s.color *= 0.9 + 0.18 * grime;
    s.color *= 0.94 + 0.06 * smoothstep(0.25, 0.7, vnoise(vec2(p.x * 3.4 + vSeed, p.y * 0.18)));
    s.color *= 0.84 + 0.16 * smoothstep(0.0, 2.6, vWorldP.y);
  }

  Surface facade() {
    Surface s = Surface(vTint, 0.8, 0.0, vec3(0.0), 0.0);
    vec3 N = vN;
    float near = 1.0 - smoothstep(16.0, 70.0, length(cameraPosition - vWorldP));
    float day = uDay;

    if (vKind > 4.5) {
      // A round tower of flats: tall glass between thin frames, from slab to slab. The slabs are models.
      if (N.y > 0.5) { s.color = vec3(0.5, 0.49, 0.47); s.rough = 0.9; return s; }
      float a = atan(vLocal.z, vLocal.x) / 6.28318 + 0.5;
      vec2 g = vec2(a * 18.0, vCell.y / GROUND_H);
      vec2 id = floor(g), f = fract(g);
      float r2 = hash(id * 1.7 + vSeed), r3 = hash(id * 2.3 + vSeed + 9.1);
      float w = max(fwidth(g.x), fwidth(g.y));
      float solid = step(hash(vec2(id.x, vSeed)), 0.3); // some panels are wall
      float frame = 1.0 - smoothstep(0.03, 0.03 + max(w, 0.01), min(min(f.x, 1.0 - f.x), min(f.y - 0.02, 0.9 - f.y)));
      vec3 clad = mix(vec3(0.84, 0.8, 0.72), vTint, 0.62) * (0.9 + 0.15 * fbm(vec2(a * 60.0, vCell.y * 2.0)));
      float on = step(hash(id * 1.3 + vSeed), vLit) * (1.0 - day);
      vec3 inside = on > 0.5 ? room(f, r2, r3) : mix(vec3(0.02), vec3(0.3, 0.29, 0.27) * (0.5 + 0.5 * r3), day);
      if (r2 < 0.4) inside = mix(inside, vec3(0.84, 0.8, 0.73) * mix(on * 0.7 + 0.02, 0.4, day), step(0.62, f.x));
      float glassK = (1.0 - solid) * (1.0 - frame);
      s.color = mix(mix(clad, vec3(0.16, 0.17, 0.18), frame * (1.0 - solid)), vec3(0.36, 0.44, 0.48), glassK);
      s.rough = mix(0.8, 0.05, glassK); s.metal = 0.55 * glassK;
      s.emit = inside * glassK;
      return s;
    }
    if (vKind > 3.5) {
      // A round steel tank: painted plates with welded seams, one ring for each floor, and a round window in each plate.
      if (N.y > 0.5) { s.color = vTint * 0.7; s.rough = 0.5; s.metal = 0.4; return s; }
      float a = atan(vLocal.z, vLocal.x) / 6.28318 + 0.5;
      vec2 g = vec2(a * 12.0, vCell.y / GROUND_H);
      vec2 id = floor(g), f = fract(g);
      float w = fwidth(g.y);
      float ringK = 1.0 - smoothstep(0.045, 0.045 + max(w, 0.02), min(f.y, 1.0 - f.y));
      float seam = 1.0 - smoothstep(0.012, 0.03, min(f.x, 1.0 - f.x));
      float dirt = fbm(vec2(a * 40.0, vCell.y * 0.7));
      s.color = mix(vTint, vec3(0.66, 0.68, 0.7), 0.12) * (0.98 + 0.1 * hash(id + vSeed) + 0.24 * (dirt - 0.4));
      s.color = mix(s.color, s.color * 0.55, max(ringK * 0.7, seam * 0.45) * (1.0 - smoothstep(0.4, 1.0, w)));
      s.color = mix(s.color, vec3(0.42, 0.24, 0.13), smoothstep(0.62, 0.85, dirt) * 0.45); // rust
      s.rough = 0.42 + 0.3 * dirt; s.metal = 0.15;
      s.bump += (ringK * 0.02 + seam * 0.004) * near;
      float d = length((f - 0.5) * vec2(1.0, 0.9));
      float port = 1.0 - smoothstep(0.17, 0.19, d);
      float rim = (1.0 - smoothstep(0.21, 0.23, d)) * (1.0 - port);
      float show = 1.0 - smoothstep(0.5, 1.2, w);
      s.color = mix(s.color, vec3(0.3), rim * show);
      s.bump += rim * 0.012 * near;
      if (port * show > 0.5) {
        float on = step(hash(id * 1.3 + vSeed), vLit) * (1.0 - day);
        s.color = vec3(0.05, 0.06, 0.075); s.rough = 0.05; s.metal = 0.5;
        s.emit = vec3(1.0, 0.76, 0.44) * on * 0.9;
      }
      return s;
    }

    if (N.y > 0.5) {
      if (vKind > 2.5) {
        // The square of a site: large paving stones, a tinted band, and a stone edge.
        vec2 p = vWorldP.xz;
        vec2 b = bricks(p, vec2(0.8, 0.4), 0.008);
        float plain = smoothstep(40.0, 150.0, length(cameraPosition - vWorldP)); // from far away, one even tone
        vec3 stone = mix(vec3(0.66, 0.635, 0.59), vTint, 0.22);
        s.color = stone * (mix(0.93 + 0.12 * b.y, 0.99, plain) + 0.14 * (fbm(p * 1.3) - 0.5)) * (1.0 - 0.32 * b.x * (1.0 - plain));
        vec2 e = (0.5 - abs(vLocal.xz)) * vSize.xz;
        float edge = min(e.x, e.y);
        s.color = mix(s.color, vTint * 0.62 + 0.12, smoothstep(0.86, 0.88, edge) * (1.0 - smoothstep(1.12, 1.14, edge)) * 0.8);
        s.color = mix(vec3(0.74, 0.72, 0.68) * (0.9 + 0.1 * fbm(p * 5.0)), s.color, smoothstep(0.3, 0.32, edge));
        s.rough = 0.78 - 0.14 * b.y;
        s.bump += ((1.0 - b.x) * 0.007 + vnoise(p * 46.0) * 0.0016) * near;
      } else {
        // A flat roof: gravel on dark felt, patched here and there.
        vec2 p = vWorldP.xz;
        float stones = vnoise(p * 34.0);
        s.color = mix(vec3(0.36, 0.35, 0.34), vTint * 0.55 + 0.14, 0.35) * (0.72 + 0.4 * mix(0.5, stones, near) + 0.4 * (fbm(p * 0.8) - 0.5));
        s.rough = 0.95;
        s.bump += stones * 0.012 * near;
      }
      return s;
    }
    if (vKind > 2.5) { s.color = vec3(0.6, 0.58, 0.55); s.rough = 0.9; return s; } // the edge of a site

    float gf = vBase > 0.5 ? GROUND_H : 0.0;
    float y = vCell.y - gf;
    float faceW = vFace > 0.5 ? vSize.z : vSize.x;
    float salt = vSeed * 1.37 + vFace * 7.1 + (N.x + N.z) * 3.3;
    vec2 wallP = vec2(vCell.x, vWorldP.y);

    vec2 cs, e; // the size of a window cell, and the wall round the glass
    if (y < 0.0) { cs = vec2(max(faceW / max(1.0, floor(faceW / 1.5)), 0.5), gf); e = vec2(0.06, 0.07); }
    else if (vKind < 0.5) {
      cs = vec2(faceW / max(1.0, floor(faceW / (vLook > 0.5 && vLook < 1.5 ? 0.62 : 1.15))), GROUND_H);
      e = vLook > 1.5 ? vec2(0.012, 0.29) : (vLook > 0.5 ? vec2(0.03, 0.12) : vec2(0.09, 0.2));
    }
    else if (vKind < 1.5) { cs = vec2(faceW / max(1.0, floor(faceW / 1.3)), GROUND_H); e = vec2(0.2, 0.2); }
    else { cs = vec2(faceW / max(1.0, floor(faceW / 1.05)), GROUND_H); e = vLook > 0.5 ? vec2(0.24, 0.09) : vec2(0.27, 0.17); }
    vec2 g = vec2(vCell.x, y < 0.0 ? vCell.y : y) / cs;
    vec2 id = floor(g) + (y < 0.0 ? vec2(0.0, -9.0) : vec2(0.0));
    vec2 f = fract(g);
    float fw = max(fwidth(g.x), fwidth(g.y));
    float far = smoothstep(0.35, 0.9, fw); // far away: an average, not a moire
    float r = hash(id + salt), r2 = hash(id * 1.7 + salt + 3.3), r3 = hash(id * 2.3 + salt + 9.1), r4 = hash(id * 3.1 + salt + 5.7);
    bool shop = y < 0.0;
    bool door = shop && floor(g.x) == floor(faceW / cs.x * 0.5);
    float top = shop ? 0.74 : 1.0 - e.y * (vKind < 0.5 ? 0.5 : 0.75); // where the glass ends
    vec2 lo = vec2(e.x, shop ? (door ? 0.02 : 0.16) : e.y);
    vec2 hi = vec2(1.0 - e.x, top);
    vec2 q = (f - lo) / (hi - lo); // 0 to 1 on the opening
    vec2 inOpen = min(q, 1.0 - q) * (hi - lo) * cs; // distance to the edge of the opening, in world units
    float edge = min(inOpen.x, inOpen.y);
    float aa = max(fw * cs.y, 0.004);
    float open = smoothstep(-aa, aa, edge);
    bool unf = vBase > 1.5;

    wallOf(wallP, near, s);
    if (!shop && vKind < 0.5 && vLook > 0.5 && vLook < 1.5) {
      // The steel fins of a curtain wall stand in front of the glass, from the street to the roof.
      float fin = 1.0 - smoothstep(0.03, 0.03 + max(fw, 0.012), min(f.x, 1.0 - f.x));
      s.color = mix(s.color, vec3(0.46, 0.47, 0.49), fin); s.rough = mix(s.rough, 0.35, fin); s.metal = mix(s.metal, 0.75, fin);
      s.bump += fin * 0.03 * near;
    }
    if (!shop && vKind > 1.5 && vLook > 0.5) {
      // Limestone piers between the windows, and a carved panel under each window.
      float pier = step(min(f.x, 1.0 - f.x), 0.15);
      s.bump += pier * 0.05 * near;
      float panel = (1.0 - pier) * step(f.y, 0.09) + (1.0 - pier) * step(0.93, f.y);
      s.color *= 1.0 - 0.3 * panel;
    }
    Surface w = s;
    // A stone sill and a lintel for brick and stone walls.
    if (!shop && vKind > 0.5) {
      float sillK = step(abs(f.y - lo.y + 0.03), 0.032) * step(lo.x - 0.05, f.x) * step(f.x, hi.x + 0.05) + step(abs(f.y - hi.y - 0.035), 0.04) * step(lo.x - 0.03, f.x) * step(f.x, hi.x + 0.03);
      s.color = mix(s.color, vec3(0.74, 0.71, 0.65) * (0.9 + 0.15 * vnoise(wallP * 9.0)), sillK * (1.0 - far));
      s.bump += sillK * 0.02 * near;
    }
    if (shop) {
      // The sign over a shop.
      float sign = step(0.79, f.y) * step(f.y, 0.95) * step(0.04, f.x) * step(f.x, 0.96);
      vec3 hue = 0.42 + 0.4 * cos(6.2831 * (r * 3.1 + vec3(0.0, 0.33, 0.67)));
      vec3 board = mix(hue * 0.55, vTint * 0.5, 0.4);
      float letters = step(0.35, hash(floor(vec2(f.x * 22.0, 1.0)) + id)) * step(0.835, f.y) * step(f.y, 0.905) * step(0.2, f.x) * step(f.x, 0.8);
      if (sign > 0.5 && vKind < 0.5) {
        s.color = mix(board, vec3(0.94, 0.92, 0.86), letters);
        s.rough = 0.4; s.metal = 0.1;
        s.emit = (letters * vec3(1.0, 0.9, 0.7) + hue * 0.12) * (1.0 - day) * 0.8;
      }
    }

    // Frame, glass, and the room behind.
    float frameW = shop ? 0.035 : (vKind < 0.5 ? 0.026 : 0.045);
    float bars = vKind > 0.5 && !shop ? step(abs(q.x - 0.5) * (hi.x - lo.x) * cs.x, 0.018) + step(abs(q.y - 0.62) * (hi.y - lo.y) * cs.y, 0.014) : 0.0;
    if (door) bars = step(abs(q.x - 0.5), 0.02) + step(0.8, q.y) * step(q.y, 0.84);
    float glassK = smoothstep(frameW - aa, frameW + aa, edge) * (1.0 - min(bars, 1.0));
    Surface o;
    o.color = (vKind < 0.5 ? vec3(0.14, 0.15, 0.17) : vec3(0.86, 0.85, 0.82)) * (door ? vec3(0.5, 0.42, 0.36) : vec3(1.0));
    o.rough = 0.45; o.metal = vKind < 0.5 ? 0.5 : 0.0; o.emit = vec3(0.0); o.bump = 0.0;
    // The wall stands in front of the frame and throws a shadow on it, from above and from one side.
    float shadeK = (1.0 - smoothstep(0.0, 0.13, inOpen.y * step(0.5, q.y) + 9.0 * step(q.y, 0.5))) * 0.65 + (1.0 - smoothstep(0.0, 0.07, inOpen.x)) * 0.35;
    if (glassK > 0.5 || far > 0.0) {
      float on = unf ? 0.0 : (shop ? step(0.25, r) : step(r, vLit)) * (1.0 - day);
      vec3 inside = unf ? vec3(0.01) : behindGlass(q, (hi - lo) * cs, N, r2, r3, on);
      // Curtains and blinds just behind the glass.
      if (!shop && !unf) {
        vec3 cloth = mix(vec3(0.82, 0.79, 0.72), 0.5 + 0.35 * cos(6.2831 * (r4 + vec3(0.0, 0.33, 0.67))), 0.35);
        float light = mix(on > 0.5 ? 0.75 : 0.02, 0.42, day);
        if (r4 < 0.3 && vKind > 0.5) { float c = smoothstep(0.24, 0.26, abs(q.x - 0.5)); inside = mix(inside, cloth * light * (0.75 + 0.25 * sin(q.x * 70.0)), c); }
        else if (r4 < 0.46) { float c = step(0.35 + 0.5 * r3, q.y); inside = mix(inside, vec3(0.86, 0.84, 0.78) * light * (0.78 + 0.22 * step(0.3, fract(q.y * 16.0))), c); }
      }
      Surface p;
      p.color = vKind < 0.5 && !shop ? mix(vec3(0.5, 0.6, 0.68), vTint, 0.22) : vec3(0.34, 0.41, 0.46);
      p.rough = 0.035 + 0.02 * r; p.metal = 0.62;
      p.emit = inside * mix(1.0, 0.75, day);
      if (vKind < 0.5 && !shop && vLook > 0.5 && vLook < 1.5) { p.color = mix(vec3(0.4, 0.53, 0.63), vTint, 0.16); p.metal = 0.88; p.emit = inside * mix(1.0, 0.28, day); }
      p.bump = vnoise(vWorldP.xy * 1.7 + vWorldP.z) * 0.004 * near; // old glass is never quite flat
      if (unf) { p.color = vec3(0.03); p.rough = 0.9; p.metal = 0.0; }
      o.color = mix(o.color, p.color, glassK); o.rough = mix(o.rough, p.rough, glassK); o.metal = mix(o.metal, p.metal, glassK);
      o.emit = p.emit * glassK; o.bump = p.bump;
    }
    o.color *= 1.0 - shadeK * 0.75;
    o.emit *= 1.0 - shadeK * day * 0.8;
    s.color = mix(s.color, o.color, open); s.rough = mix(s.rough, o.rough, open); s.metal = mix(s.metal, o.metal, open);
    s.emit = mix(s.emit, o.emit, open); s.bump = mix(s.bump + 0.03 * near, o.bump, open);

    // Far away, blend to the mean of wall and glass.
    if (far > 0.0) {
      float share = (hi.x - lo.x) * (hi.y - lo.y);
      vec3 glow = vec3(1.0, 0.8, 0.52) * vLit * (1.0 - day) * 0.9;
      s.color = mix(s.color, mix(w.color, mix(vec3(0.36, 0.43, 0.49), vTint, 0.25), share), far);
      s.rough = mix(s.rough, mix(w.rough, 0.12, share), far); s.metal = mix(s.metal, mix(w.metal, 0.4, share), far);
      s.emit = mix(s.emit, glow * share, far); s.bump *= 1.0 - far;
    }
    return s;
  }
`;

export interface Body {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  style: number;
  /** Stands on the ground: its first floor has doors and shops. */
  base: boolean;
  seed: number;
  tint: RGB;
  /** Share of windows lit at night, 0 to 1. */
  lit: number;
  /** Which wall of its style: 0, 1, or 2. */
  look?: number;
  /** 1 = out of focus. */
  fade: number;
  /** Still going up: no glass and no lights. */
  unfinished?: boolean;
}

/** `round` makes cylinders, for tanks. `fill` can run at any time, up to `capacity` bodies. */
export function makeFacades(uniforms: Uniforms, capacity: number, round = false) {
  const geo = round ? new CylinderGeometry(0.5, 0.5, 1, 28) : new BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const material = new MeshStandardMaterial();
  material.defines = { ...material.defines, GROUND_H: FLOOR.toFixed(2) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared(uniforms));
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', VERT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', 'Surface S = facade();\nif (vN.y > 0.5) { float lies = uSnow * (0.8 + 0.2 * vnoise(vWorldP.xz * 2.0)); S.color = mix(S.color, vec3(0.93, 0.95, 0.98), lies * (vKind > 2.5 && vKind < 3.5 ? 0.72 : 0.94)); S.color *= 1.0 - 0.3 * uWet; S.rough = mix(S.rough, S.rough * 0.45, uWet); }\nif (uPrint > 0.5) { float pane = step(0.5, S.metal); S.color = vN.y > 0.5 ? vec3(vKind > 2.5 && vKind < 3.5 ? 0.96 : 0.86) : mix(vTint, vec3(0.16, 0.18, 0.22), pane); S.emit = vec3(0.0); S.metal = 0.0; S.rough = 1.0; S.bump = 0.0; }\ndiffuseColor.rgb = pow(max(S.color, 0.0), vec3(2.2));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(S.rough, 0.03, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = S.metal;')
      .replace('#include <normal_fragment_maps>', 'if (S.bump != 0.0) normal = pressed(normal, -vViewPosition, S.bump);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pow(max(S.emit, 0.0), vec3(2.2)) * 1.5;')
      .replace('#include <fog_fragment>', `if (uPick.y > 0.0 && vKind != 3.0 && abs(vSeed - uPick.x) < 0.004) {
        // The building that you point at: brighter walls, and light that runs along its edges.
        vec3 eyeward = normalize(cameraPosition - vWorldP);
        vec2 toEdge = vFace > 0.5 ? (0.5 - abs(vLocal.zy - vec2(0.0, 0.5))) * vSize.zy : (0.5 - abs(vLocal.xy - vec2(0.0, 0.5))) * vSize.xy;
        float edge = vKind > 3.5 ? pow(1.0 - abs(dot(normalize(vec3(vLocal.x, 0.0, vLocal.z)), eyeward)), 2.5) : exp(-toEdge.x * 4.5);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, 1.0 - (1.0 - gl_FragColor.rgb) * vec3(0.72, 0.76, 0.82), uPick.y);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.86, 0.55), uPick.y * clamp(edge, 0.0, 1.0) * 0.75);
      }
      ${FINISH}\ngl_FragColor.a = 1.0 - uPost * (1.0 - vFade) * smoothstep(0.45, 0.6, S.metal) * (1.0 - smoothstep(0.08, 0.2, S.rough)) * 0.6;\nif (vN.y > 0.5 && vKind > 2.5) gl_FragColor.a = 1.0 - uPost * uWet * 0.55;`);
  };
  material.customProgramCacheKey = () => 'facade';
  const mesh = new InstancedMesh(geo, material, capacity);
  const attr = (size: number) => new InstancedBufferAttribute(new Float32Array(capacity * size), size);
  const A = { aSeed: attr(1), aKind: attr(1), aBase: attr(1), aTint: attr(3), aLit: attr(1), aFade: attr(1), aLook: attr(1) };
  for (const [name, a] of Object.entries(A)) geo.setAttribute(name, a);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.count = 0;
  const m = new Matrix4();
  return {
    mesh,
    fill(bodies: Body[]) {
      const n = Math.min(bodies.length, capacity);
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        mesh.setMatrixAt(i, m.makeScale(b.w, Math.max(b.h, 1e-3), b.d).setPosition(b.x, b.y, b.z));
        A.aSeed.setX(i, b.seed);
        A.aKind.setX(i, b.style);
        A.aBase.setX(i, b.unfinished ? 2 : b.base ? 1 : 0);
        A.aTint.setXYZ(i, ...b.tint);
        A.aLit.setX(i, b.lit);
        A.aFade.setX(i, b.fade);
        A.aLook.setX(i, b.look ?? 0);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null; // the pointer test uses it, and it must follow the bodies
      for (const a of Object.values(A)) a.needsUpdate = true;
    }
  };
}
