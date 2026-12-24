/** GLSL for the grain of each kind of surface, and to press a pattern into a normal. Shared by props, facades, and ground. */
export const GLSL_SURFACE = /* glsl */ `
  // Turn a height into a tilt of the normal, from how it changes between pixels. \`p\` is the place in view space.
  vec3 pressed(vec3 n, vec3 p, float height) {
    vec3 dx = dFdx(p), dy = dFdy(p);
    vec3 r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    // Where a pattern changes its direction, the height jumps. That is no slope, and as one it would draw a bright line.
    vec2 h = vec2(dFdx(height), dFdy(height)), most = 0.9 * vec2(length(dx), length(dy));
    h *= step(abs(h), most);
    vec3 g = sign(det) * (h.x * r1 + h.y * r2);
    return normalize(abs(det) * n - g + n * 1e-9);
  }
  /** A thin crack where \`n\` is near 0.5. From far away it is thinner than a pixel, so it fades and never breaks into dots. */
  float crackAt(float n) {
    float d = abs(n - 0.5), w = fwidth(n);
    return (1.0 - smoothstep(0.002 + 0.5 * w, 0.006 + 1.5 * w, d)) * min(1.0, 0.006 / (w + 0.001)) * step(w, 0.05);
  }
  // Pick the two axes that lie in the surface.
  vec2 flatOn(vec3 p, vec3 n) {
    vec3 a = abs(n);
    return a.y > a.x && a.y > a.z ? p.xz : (a.x > a.z ? p.zy : p.xy);
  }
  /** Bricks in running bond: x = 1 in the mortar, y = a number for each brick. */
  vec2 bricks(vec2 p, vec2 size, float joint) {
    vec2 g = p / size;
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 f = (0.5 - abs(fract(g) - 0.5)) * size;
    float aa = max(fwidth(p.x), fwidth(p.y));
    // Far away the joints are thinner than a pixel: they fade out, and so do the single bricks.
    float seen_ = 1.0 - smoothstep(size.y * 0.16, size.y * 0.6, aa);
    return vec2((1.0 - smoothstep(joint, joint + max(aa, 0.004), min(f.x, f.y))) * seen_, mix(0.5, hash(floor(g)), seen_));
  }
`;

/** Changes albedo, rough, and bump for a prop. \`kind\` is KIND in geo.ts, \`p\` is in the space of the model. */
export const GLSL_PROP = /* glsl */ `
  void grain(int kind, vec3 p, vec3 n, float near, inout vec3 albedo, inout float rough, inout float bump) {
    vec2 q = flatOn(p, n);
    if (kind == 1) { // planks: long fibres
      vec2 w = q.x > q.y ? q : q;
      float ring = vnoise(vec2(w.x * 3.0, w.y * 46.0) + vnoise(w * 5.0) * 2.0);
      float fine = vnoise(vec2(w.x * 14.0, w.y * 190.0));
      albedo *= 0.7 + 0.42 * ring + 0.16 * fine;
      rough += 0.12 * ring;
      bump += (ring * 0.004 + fine * 0.0015) * near;
    } else if (kind == 2) { // cast concrete, plaster, soil
      float n1 = fbm(q * 3.0), n2 = vnoise(q * 60.0);
      albedo *= 0.88 + 0.18 * n1 + 0.07 * n2;
      bump += (n1 * 0.006 + n2 * 0.0022) * near;
    } else if (kind == 3) { // bricks and tiles
      vec2 b = bricks(q, vec2(0.17, 0.058), 0.005);
      albedo = mix(albedo * (0.74 + 0.5 * b.y), vec3(0.62, 0.59, 0.54) * dot(albedo, vec3(0.6)) * 1.4 + 0.05, b.x * 0.75);
      bump += ((1.0 - b.x) * 0.006 + vnoise(q * 90.0) * 0.0015) * near;
    } else if (kind == 5) { // bark: deep cracks along the trunk
      float a = atan(p.z, p.x) * 5.0;
      float c = vnoise(vec2(a * 1.6 + vnoise(vec2(a, p.y * 3.0)), p.y * 4.5)) * 0.65 + vnoise(vec2(a * 5.0, p.y * 16.0)) * 0.35;
      albedo *= 0.52 + 0.8 * c;
      bump += c * 0.016 * near;
    } else if (kind == 6) { // cloth
      vec2 t = q * 1300.0;
      float weave = 0.5 + 0.25 * sin(t.x) * sin(t.y) * (1.0 - smoothstep(0.6, 2.2, max(fwidth(t.x), fwidth(t.y))));
      float folds = vnoise(q * vec2(26.0, 9.0));
      albedo *= mix(1.0, 0.86 + 0.28 * weave, near) * (0.92 + 0.14 * folds);
      bump += (weave * 0.0006 + folds * 0.0045) * near;
    } else if (kind == 7) { // brushed or cast metal with a little dirt
      float dirt = fbm(q * 5.0);
      rough += 0.22 * (dirt - 0.4) + 0.05 * vnoise(vec2(q.x * 9.0, q.y * 260.0)) * near;
      albedo *= 0.86 + 0.24 * dirt;
    } else if (kind == 8) { // skin
      albedo *= 0.96 + 0.08 * vnoise(q * 40.0);
      bump += vnoise(q * 260.0) * 0.0004 * near;
    } else if (kind == 9) { // car paint: tiny flakes under a gloss coat, and road dust near the ground
      albedo *= 1.0 + 0.1 * (hash(floor(q * 700.0)) - 0.5) * near;
      float dust = (1.0 - smoothstep(0.12, 0.42, p.y)) * (0.3 + 0.7 * fbm(q * 6.0));
      albedo = mix(albedo, vec3(0.34, 0.32, 0.29), dust * 0.35);
      rough += dust * 0.4;
    } else if (kind == 10) { // cut stone
      float n1 = fbm(q * 4.0), n2 = vnoise(q * 38.0);
      albedo *= 0.76 + 0.36 * n1 + 0.12 * n2;
      rough += 0.1 * (n2 - 0.5);
      bump += (n1 * 0.008 + n2 * 0.003) * near;
    } else if (kind == 11) { // clay roof tiles: rows across the slope, each tile a little round, the lower edge in shadow
      vec2 t = vec2((abs(n.x) > abs(n.z) ? p.z : p.x) / 0.15, p.y / 0.13);
      t.x += 0.5 * mod(floor(t.y), 2.0);
      vec2 f = fract(t);
      float seen_ = 1.0 - smoothstep(0.25, 0.8, max(fwidth(t.x), fwidth(t.y)));
      float bow = sin(f.x * 3.14159);
      float lip = smoothstep(0.0, 0.2, f.y);
      albedo *= mix(0.86, (0.62 + 0.3 * bow) * (0.55 + 0.45 * lip) + 0.24 * hash(floor(t)), seen_);
      albedo *= 0.86 + 0.28 * fbm(q * 1.6);
      bump += (bow * 0.02 + (1.0 - f.y) * 0.014) * near * seen_;
    } else if (kind == 12) { // water: what lies flat has rings that go out, and what falls has streaks that go down
      float flat_ = step(0.7, abs(n.y));
      float rings = sin(length(p.xz) * 14.0 - uTime * 5.0 + 4.0 * vnoise(p.xz * 3.0 + uTime * 0.4));
      float fall = vnoise(vec2((p.x + p.z) * 16.0, p.y * 5.0 + uTime * 7.0));
      float light = mix(fall, 0.5 + 0.5 * rings, flat_);
      albedo = mix(albedo * 0.85, vec3(0.88, 0.95, 0.97), (0.12 + 0.5 * light * light) * mix(1.0, 0.55, flat_));
      bump += light * 0.02 * near;
    } else if (kind == 4) { // leaves: a vein and a waxy sheen
      albedo *= 0.92 + 0.16 * vnoise(q * 55.0);
    }
  }
`;
