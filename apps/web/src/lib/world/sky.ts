/**
 * The sky: stars that twinkle and dim near the horizon, and a moon with seas and craters made from
 * 3D noise on a sphere (no seam, no image file). In day mode the moon fades out and the page draws the sun as glare.
 */
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DoubleSide, Mesh, PMREMGenerator, Points, Scene, ShaderMaterial, SphereGeometry, Vector3, type WebGLRenderTarget, type WebGLRenderer } from 'three';
import { GLSL_SKY, type Uniforms } from './units';

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aBright;
  attribute float aPhase;
  attribute vec3 aTint;
  uniform float uTime;
  uniform float uMotion;
  uniform float uDpr;
  uniform float uDay;
  uniform float uStars;
  varying float vA;
  varying float vBig;
  varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.75 + 0.25 * sin(uTime * (0.8 + aPhase * 0.5) * uMotion + aPhase * 30.0);
    float horizon = smoothstep(0.02, 0.22, normalize(position).y); // thick air at the horizon dims a star
    vA = aBright * tw * horizon * pow(1.0 - uDay, 3.0) * uStars;
    vBig = step(2.4, aSize);
    vTint = aTint;
    gl_PointSize = aSize * uDpr * (vBig > 0.5 ? 4.0 : 1.0);
  }
`;
const STAR_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  varying float vBig;
  varying vec3 vTint;
  void main() {
    if (vA < 0.004) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    float core = pow(max(1.0 - d, 0.0), vBig > 0.5 ? 6.0 : 1.6);
    float spike = vBig > 0.5 ? pow(max(1.0 - abs(p.x) * 9.0, 0.0), 2.0) * max(1.0 - abs(p.y) * 2.0, 0.0) + pow(max(1.0 - abs(p.y) * 9.0, 0.0), 2.0) * max(1.0 - abs(p.x) * 2.0, 0.0) : 0.0;
    gl_FragColor = vec4(vTint, (core + spike * 0.55) * vA);
  }
`;

export function makeStars(rand: () => number, count: number, uniforms: Uniforms & { uStars: { value: number } }) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const bright = new Float32Array(count);
  const phase = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  const R = 900;
  for (let i = 0; i < count; i++) {
    const az = rand() * Math.PI * 2; // the whole sky: the camera can turn
    const el = Math.asin(rand() * 0.96);
    pos.set([Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, -Math.cos(az) * Math.cos(el) * R], i * 3);
    const q = rand();
    size[i] = q > 0.988 ? 2.6 : 1.0 + q * q * 1.9;
    bright[i] = 0.35 + 0.65 * rand() ** 1.7;
    phase[i] = rand() * 6.28;
    const t = rand(); // blue-white to warm
    tint.set([0.78 + 0.22 * t, 0.86 + 0.1 * t, 1 - 0.28 * t], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  g.setAttribute('aBright', new BufferAttribute(bright, 1));
  g.setAttribute('aPhase', new BufferAttribute(phase, 1));
  g.setAttribute('aTint', new BufferAttribute(tint, 3));
  const pts = new Points(g, new ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  pts.frustumCulled = false;
  pts.renderOrder = -2;
  return pts;
}

const MOON_VERT = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vP;
  varying vec3 vW;
  varying vec3 vV;
  varying vec3 vL;
  void main() {
    vP = position;
    vL = normalize(transpose(mat3(modelMatrix)) * uSun); // the light, in the moon's own frame
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = normalize(mat3(modelMatrix) * position);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const MOON_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uSun;
  uniform float uDay;
  varying vec3 vP;
  varying vec3 vW;
  varying vec3 vV;
  varying vec3 vL;

  float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 17.3), h31(p + 41.7)); }
  float vnoise3(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * vnoise3(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }

  // A point on the near side, from selenographic longitude and latitude in degrees.
  // East is to the right as we see it from the northern hemisphere.
  vec3 sel(float lon, float lat) {
    float lo = radians(lon), la = radians(lat);
    return vec3(cos(la) * sin(lo), sin(la), cos(la) * cos(lo));
  }
  float ang(vec3 p, vec3 c) { return acos(clamp(dot(p, c), -1.0, 1.0)); }

  // One dark plain: its centre (selenographic degrees), angular radius in radians, and how ragged its edge is.
  float mare(vec3 p, float lon, float lat, float r, float k) {
    float d = ang(p, sel(lon, lat)) + (fbm(p * 5.0 + k) - 0.5) * 0.3 * r * 4.0 + (fbm(p * 14.0 + k) - 0.5) * 0.04;
    return 1.0 - d / r;
  }
  // The dark plains, at their real places and sizes. Edges are ragged, and the small ones merge into the large.
  float maria(vec3 p) {
    float m = mare(p, -16.0, 33.0, 0.36, 1.0);   // Imbrium
    m = max(m, mare(p, 18.0, 28.0, 0.21, 2.0));  // Serenitatis
    m = max(m, mare(p, 31.0, 8.5, 0.25, 3.0));   // Tranquillitatis
    m = max(m, mare(p, 51.0, -4.0, 0.21, 4.0));  // Fecunditatis
    m = max(m, mare(p, 59.0, 17.0, 0.115, 5.0)); // Crisium
    m = max(m, mare(p, 34.0, -15.0, 0.11, 6.0)); // Nectaris
    m = max(m, mare(p, -17.0, -21.0, 0.19, 7.0));// Nubium
    m = max(m, mare(p, -39.0, -24.0, 0.1, 8.0)); // Humorum
    m = max(m, mare(p, 3.0, 13.0, 0.1, 9.0));    // Vaporum
    m = max(m, mare(p, -3.0, 62.0, 0.14, 10.0)); // Frigoris
    m = max(m, mare(p, -58.0, 12.0, 0.5, 11.0)); // Procellarum
    m = max(m, mare(p, -52.0, 28.0, 0.3, 12.0));
    return m;
  }

  // Craters at one scale: x = bowl, y = rim.
  vec2 craters(vec3 p, float scale, float seed, float density) {
    vec3 q = p * scale + seed;
    vec3 c = floor(q);
    float bowl = 0.0, rim = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 cell = c + vec3(float(x), float(y), float(z));
      if (h31(cell + 9.7) > density) continue;
      float r = 0.12 + 0.34 * pow(h31(cell + 5.1), 2.0);
      float d = length(q - (cell + h33(cell))) / r;
      float depth = 0.45 + 0.55 * h31(cell + 2.2);
      bowl = max(bowl, (1.0 - smoothstep(0.0, 0.92, d)) * depth);
      rim = max(rim, smoothstep(0.74, 0.97, d) * (1.0 - smoothstep(0.97, 1.35, d)));
    }
    return vec2(bowl, rim);
  }

  // A young bright crater with rays, at a named place. Returns the extra brightness.
  float young(vec3 p, vec3 c, float size, float rays) {
    float d = ang(p, c);
    float core = (1.0 - smoothstep(size * 0.7, size, d)) * 0.5;
    vec3 e1 = normalize(cross(c, vec3(0.0, 1.0, 0.0)));
    vec3 e2 = cross(c, e1);
    float a = atan(dot(p, e2), dot(p, e1));
    float ray = pow(max(cos(a * 7.0 + fbm(p * 9.0) * 5.0), 0.0), 5.0) * exp(-d * 5.0) * smoothstep(size, size * 2.0, d);
    return core + ray * rays;
  }

  float height(vec3 p) {
    vec2 a = craters(p, 3.0, 1.0, 0.3);
    vec2 b = craters(p, 9.0, 4.0, 0.4);
    return fbm(p * 13.0) * 0.5 - a.x * 0.6 + a.y * 0.3 - b.x * 0.3 + b.y * 0.2;
  }

  void main() {
    vec3 p = normalize(vP);
    float facing = max(dot(normalize(vW), vV), 0.0);

    // By day there is no disc: the moon fades out and the page draws the sun as glare (see the halo in the home page).
    float alpha = 1.0 - smoothstep(0.1, 0.55, uDay);
    if (alpha < 0.004) discard;

    // Albedo. Highlands are bright and pitted; the seas are darker, bluer, and smoother.
        float sea = smoothstep(0.0, 0.1, maria(p)) * (0.8 + 0.2 * fbm(p * 20.0));
    float albedo = mix(0.74, 0.44, sea);
    albedo *= 0.85 + 0.3 * fbm(p * 3.0 + 40.0); // broad mottling
    vec2 c1 = craters(p, 3.0, 1.0, 0.3);
    vec2 c2 = craters(p, 9.0, 4.0, 0.4);
    vec2 c3 = craters(p, 24.0, 9.0, 0.5);
    vec2 c4 = craters(p, 64.0, 17.0, 0.5);
    vec2 c5 = craters(p, 150.0, 23.0, 0.5);
    float bowl = c1.x * 0.04 + c2.x * 0.05 + c3.x * 0.06 + c4.x * 0.06 + c5.x * 0.05;
    float rim = c1.y * 0.05 + c2.y * 0.06 + c3.y * 0.07 + c4.y * 0.06 + c5.y * 0.04;
    albedo = albedo * (1.0 - bowl * (1.0 - sea * 0.4)) + rim * (1.0 - sea * 0.5);
    albedo += young(p, sel(-11.0, -43.0), 0.03, 0.34);   // Tycho and its rays
    albedo += young(p, sel(-20.0, 9.7), 0.022, 0.1);     // Copernicus
    albedo += young(p, sel(-38.0, 8.1), 0.014, 0.06);    // Kepler
    albedo += young(p, sel(-47.4, 23.7), 0.012, 0.05);   // Aristarchus
    albedo -= (1.0 - smoothstep(0.0, 0.045, ang(p, sel(-9.0, 51.6)))) * 0.2; // Plato, a dark floor
    albedo += (fbm(p * 90.0) - 0.5) * 0.1;               // grain
    albedo = clamp(albedo, 0.04, 1.0);

    // Relief, so craters near the terminator catch the light and cast a hint of shadow.
    float e = 0.012;
    vec3 t1 = normalize(cross(p, vec3(0.0, 1.0, 0.01)));
    vec3 t2 = cross(p, t1);
    float h0 = height(p);
    vec3 grad = (t1 * (height(normalize(p + t1 * e)) - h0) + t2 * (height(normalize(p + t2 * e)) - h0)) / e;
    vec3 N = normalize(p - grad * 0.05);

    float ndl = dot(N, vL);
    // Rough dust: it stays bright almost to the terminator, then falls off fast. Full-moon surge is not needed here.
    float lit = smoothstep(-0.02, 0.16, ndl) * (0.7 + 0.3 * pow(max(ndl, 0.0), 0.6));
    vec3 moon = vec3(1.0, 0.975, 0.93) * albedo * lit * 1.35;
    moon += vec3(0.22, 0.32, 0.5) * albedo * 0.07 * (1.0 - lit); // earthshine
    moon *= mix(0.8, 1.0, pow(facing, 0.2)); // faint limb darkening
    gl_FragColor = vec4(moon, alpha);
  }
`;

export function makeMoon(radius: number, uniforms: Uniforms) {
  const mat = new ShaderMaterial({
    vertexShader: MOON_VERT,
    fragmentShader: MOON_FRAG,
    transparent: true,
    uniforms: { uSun: { value: new Vector3(0.62, 0.22, 0.75) }, uDay: uniforms.uDay }
  });
  const moon = new Mesh(new SphereGeometry(radius, 96, 64), mat);
  moon.frustumCulled = false;
  moon.renderOrder = -1;
  return { moon, sunDir: mat.uniforms.uSun.value as Vector3 };
}

/** Low hills at the edge of the world. They take most of their colour from the haze, as far hills do. */
export function makeHills(uniforms: Uniforms, radius: number) {
  const N = 220;
  const pos: number[] = [];
  const high: number[] = [];
  const at = (i: number) => (i / N) * Math.PI * 2;
  const rise = (a: number, k: number) => 0.5 + 0.28 * Math.sin(a * 3 + k) + 0.2 * Math.sin(a * 7 + k * 2.3) + 0.12 * Math.sin(a * 17 + k * 5.1) + 0.05 * Math.sin(a * 41 + k);
  // Two rows of hills, one behind the other.
  for (const [k, r, h] of [[1, 1.12, 0.085], [4, 1, 0.05]] as const)
    for (let i = 0; i < N; i++) {
      const [a, b] = [at(i), at(i + 1)];
      const R = radius * r;
      const [ha, hb] = [R * h * rise(a, k), R * h * rise(b, k)];
      const p = (t: number, y: number) => [Math.cos(t) * R, y, Math.sin(t) * R];
      pos.push(...p(a, -4), ...p(b, -4), ...p(b, hb), ...p(a, -4), ...p(b, hb), ...p(a, ha));
      high.push(0, 0, 1, 0, 1, 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('high', new BufferAttribute(new Float32Array(high), 1));
  const hills = new Mesh(g, new ShaderMaterial({
    side: DoubleSide,
    uniforms,
    vertexShader: 'attribute float high;\nvarying float vH;\nvarying vec3 vW;\nvoid main() { vH = high; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float;\n${GLSL_SKY}\nuniform float uSnow;\nvarying float vH;\nvarying vec3 vW;\nvoid main() { vec3 haze = skyHaze(normalize(vW - cameraPosition)); vec3 land = mix(vec3(0.05, 0.07, 0.1), mix(vec3(0.33, 0.42, 0.36), vec3(0.8, 0.84, 0.9), uSnow), uDay) * (0.85 + 0.3 * fbm(vW.xz * 0.02 + vW.y * 0.05)); gl_FragColor = vec4(mix(haze, land, 0.34 * smoothstep(0.0, 0.5, vH)), 1.0); }`
  }));
  hills.frustumCulled = false;
  hills.renderOrder = -1;
  return hills;
}

// ── The sky itself: a dome whose horizon is the fog colour, so the far end of the city dissolves into it ──

const DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const DOME_FRAG = /* glsl */ `
  precision highp float;
  ${GLSL_SKY}
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    #ifdef LIGHT_ONLY
      // The version that lights the city: linear light, a soft sun, and the ground below the horizon.
      vec3 c = d.y > 0.0 ? min(skyColor(d), vec3(1.6)) : mix(uFogColor, mix(vec3(0.1, 0.11, 0.13), vec3(0.42, 0.43, 0.38), uDay), smoothstep(0.0, 0.25, -d.y));
      c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.42 * uDay); // white balance: shade is cool, not blue
      gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
    #else
      vec3 col = skyColor(d) + (hash(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    #endif
  }
`;

export function makeSkyDome(uniforms: Uniforms, lightOnly = false) {
  const material = new ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, uniforms, side: BackSide, depthWrite: false, depthTest: false, defines: lightOnly ? { LIGHT_ONLY: 1 } : {} });
  const dome = new Mesh(new SphereGeometry(lightOnly ? 50 : 1800, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -3;
  return dome;
}

/** The light of the sky for every surface: reflections in glass, water, and metal, and soft light in the shade. */
export function makeSkyLight(renderer: WebGLRenderer, uniforms: Uniforms, size = 256) {
  const scene = new Scene();
  scene.add(makeSkyDome(uniforms, true));
  let target: WebGLRenderTarget | undefined;
  return {
    /** Make the light again after the time of day changed. */
    update() {
      const pmrem = new PMREMGenerator(renderer);
      const next = pmrem.fromScene(scene, 0, 0.1, 100, { size });
      pmrem.dispose();
      target?.dispose();
      target = next;
      return next.texture;
    },
    dispose() {
      target?.dispose();
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          const dome = o as Mesh<BufferGeometry, ShaderMaterial>;
          dome.geometry.dispose();
          dome.material.dispose();
        }
      });
    }
  };
}
