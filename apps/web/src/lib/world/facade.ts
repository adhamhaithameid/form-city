/**
 * Facades: one instanced mesh for every body, with windows drawn by the shader. One row of windows is one floor.
 * Styles: 0 glass office, 1 flats, 2 stone, 3 plain, 4 round tank (needs the cylinder mesh).
 */
import { BoxGeometry, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import { FLOOR, GLSL_COMMON, type RGB, type Uniforms } from './units';

const VERT = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  attribute float aSeed;
  attribute float aKind;
  attribute float aBase;
  attribute vec3 aTint;
  attribute float aLit;
  attribute float aFade;
  flat varying float vLit;
  flat varying float vFade;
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
    vLit = aLit;
    vFade = aFade;
    vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = worldPosition.xyz;
    vec4 mvPosition = viewMatrix * worldPosition;
    vec3 transformedNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * mvPosition;
    #include <shadowmap_vertex>
  }
`;

const FRAG = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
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
  flat varying float vLit; // the share of windows that are lit at night, or below 0 for the usual few
  flat varying float vFade; // 1 for a building that is not in focus: it keeps its shape and loses its colour
  ${GLSL_COMMON}
  vec3 seen(vec3 c) {
    vec3 pale = mix(vec3(0.1, 0.12, 0.17), vec3(0.72, 0.74, 0.77), uDay) * (0.75 + 0.5 * dot(c, vec3(0.3, 0.59, 0.11)));
    return fogged(mix(c, pale, vFade * 0.8), vWorld, uFogColor, uFogNear, uFogFar);
  }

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
    float sun = getShadowMask();
    float lit = max(dot(N, uLightDir), 0.0) * sun;
    float sky = 0.72 + 0.28 * sun; // what the sky alone gives to a place in shadow

    // Walls. Night: dark, rimmed by the moon. Day: the material colour in sun and shade.
    vec3 nightWall = vTint * NIGHT_TINT + vec3(0.022, 0.032, 0.056) + vec3(0.5, 0.62, 0.92) * lit * 0.08;
    vec3 dayWall = vTint * (0.5 + 0.75 * lit) * (abs(N.x) > 0.5 ? 0.86 : 1.0) + vec3(0.02, 0.03, 0.05);
    vec3 col = mix(nightWall, dayWall, day) * mix(1.0, sky, 0.4 + 0.6 * day);
    // Walls are a little darker near the ground, where less sky reaches them.
    if (N.y < 0.5) col *= 0.82 + 0.18 * smoothstep(0.0, 5.0, vWorld.y);

    // Roof: gravel, and a lighter parapet lip at the edge.
    if (N.y > 0.5) {
      vec2 edge = (0.5 - abs(vLocal.xz)) * vSize.xz;
      float lip = 1.0 - smoothstep(0.18, 0.26, min(edge.x, edge.y));
      float grit = vnoise(vWorld.xz * 7.0) * 0.08;
      col *= 0.8 + grit + lip * 0.45;
      gl_FragColor = vec4(seen(col), 1.0);
      return;
    }
    if (vKind > 2.5) { // plant and antennas: plain
      gl_FragColor = vec4(seen(col), 1.0);
      return;
    }

    if (vKind > 3.5) {
      // A round tank: one ring for each floor, plates with seams, and a round window in each plate.
      float a = atan(vLocal.z, vLocal.x) / 6.28318 + 0.5;
      vec2 cs4 = vec2(1.0 / 12.0, GROUND_H);
      vec2 g4 = vec2(a, vCell.y) / cs4;
      vec2 id4 = floor(g4);
      vec2 f4 = fract(g4);
      float w4 = fwidth(g4.y);
      float ringLine = 1.0 - smoothstep(0.05, 0.05 + max(w4, 0.02), min(f4.y, 1.0 - f4.y));
      float seam = 1.0 - smoothstep(0.02, 0.06, min(f4.x, 1.0 - f4.x));
      col *= 1.0 + 0.12 * hash(id4 + vSeed) - 0.06;
      col = mix(col, col * 0.62, max(ringLine, seam * 0.4) * (1.0 - smoothstep(0.4, 1.0, w4)));
      float port = 1.0 - smoothstep(0.16, 0.2, length((f4 - 0.5) * vec2(1.0, 0.9)));
      float on4 = step(hash(id4 * 1.3 + vSeed), vLit) * (1.0 - day);
      vec3 glass4 = mix(vec3(0.03, 0.04, 0.07), vec3(0.3, 0.4, 0.5), day);
      col = mix(col, mix(glass4, vec3(1.0, 0.78, 0.46) * 1.2, on4), port * (1.0 - smoothstep(0.5, 1.2, w4)));
      gl_FragColor = vec4(seen(col), 1.0);
      return;
    }

    bool unf = vBase > 1.5; // a building still going up: no glass, no lights
    float gf = vBase > 0.5 ? GROUND_H : 0.0;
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
      gl_FragColor = vec4(seen(col), 1.0);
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
    float rest = vLit >= 0.0 ? step(r, vLit) * (1.0 - day) : mix(step(hash(vec2(r * 91.7, floor(cyc))), pOn), step(hash(vec2(r * 91.7, floor(cyc) + 1.0)), pOn), fr);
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
    // Depth: the frame shades the top and one side of the glass, and the sky shows in the upper part by day.
    float inset = max(1.0 - smoothstep(0.0, 0.16, 1.0 - e.y - f.y), 1.0 - smoothstep(0.0, 0.1, f.x - e.x));
    pane *= 1.0 - 0.38 * inset * (1.0 - far) * (1.0 - on * (1.0 - day));
    pane += vec3(0.16, 0.19, 0.22) * day * smoothstep(0.35, 1.0, f.y + 0.25 * sin(vWorld.x * 0.35 + vWorld.z * 0.4)) * (vKind < 0.5 ? 1.0 : 0.45);
    pane *= mix(1.0, sky, day);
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

    col = seen(col);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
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
  /** 1 = out of focus. */
  fade: number;
  /** Still going up: no glass and no lights. */
  unfinished?: boolean;
}

/** `round` makes cylinders, for tanks. `fill` can run at any time, up to `capacity` bodies. */
export function makeFacades(uniforms: Uniforms, capacity: number, round = false) {
  const geo = round ? new CylinderGeometry(0.5, 0.5, 1, 28) : new BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const material = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: true, // the renderer then fills in the sun's shadow map
    uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...uniforms },
    defines: { GROUND_H: FLOOR.toFixed(2), NIGHT_TINT: '0.30' }
  });
  const mesh = new InstancedMesh(geo, material, capacity);
  const attr = (size: number) => new InstancedBufferAttribute(new Float32Array(capacity * size), size);
  const A = { aSeed: attr(1), aKind: attr(1), aBase: attr(1), aTint: attr(3), aLit: attr(1), aFade: attr(1) };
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
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null; // the pointer test uses it, and it must follow the bodies
      for (const a of Object.values(A)) a.needsUpdate = true;
    }
  };
}
