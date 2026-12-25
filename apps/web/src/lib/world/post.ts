/**
 * What makes the picture look like a game: soft shade in corners (ambient occlusion), light rays, reflections, a glow round
 * lamps, and a last touch on the colours. A browser gives no access to the ray tracing part of a graphics card, so the rays
 * here are marched: through the shadow map for the light in the air, and through the picture itself for reflections.
 *
 * The materials write colours that are ready for the screen, and the alpha channel says how much of a mirror a pixel is:
 * 1 is no mirror. `uPost` in the shared uniforms switches that on, so without these passes alpha stays 1.
 */
import {
  DepthTexture, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, SRGBColorSpace, UnsignedByteType,
  UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type DirectionalLight, type IUniform, type PerspectiveCamera, type Texture, type WebGLRenderer
} from 'three';
import type { Uniforms } from './units';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const VIEW = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 uProj;
  uniform mat4 uUnproj;
  uniform vec2 uSize;
  vec3 viewAt(vec2 uv) {
    vec4 p = uUnproj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  // The side of each pixel that is nearer in depth gives a clean normal at the edge of a wall.
  vec3 normalAt(vec2 uv, vec3 p) {
    vec2 e = 1.0 / uSize;
    vec3 r = viewAt(uv + vec2(e.x, 0.0)) - p, l = p - viewAt(uv - vec2(e.x, 0.0));
    vec3 u = viewAt(uv + vec2(0.0, e.y)) - p, d = p - viewAt(uv - vec2(0.0, e.y));
    return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  }
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/** Red: how open a place is. Green: how much light the air in front of it catches. Half the size of the picture. */
const SHADE = /* glsl */ `
  ${VIEW}
  uniform highp sampler2DShadow tSun;
  uniform mat4 uSunMatrix;
  uniform mat4 uCamera;
  uniform float uRays;
  uniform vec3 uToSun;
  // Look round a point on a spiral: what stands above its surface takes light away.
  float closed(vec3 p, vec3 n, float radius, float turn, float most) {
    float pixels = radius * uProj[1][1] * 0.5 * uSize.y / -p.z;
    if (pixels < 1.5) return 0.0;
    pixels = min(pixels, most);
    float reach = pixels * -p.z / (uProj[1][1] * 0.5 * uSize.y), sum = 0.0, r2 = reach * reach;
    for (int i = 0; i < 9; i++) {
      float a = float(i) * 2.39996 + turn * 6.28318;
      float r = (float(i) + 0.5 + turn * 0.5) / 9.5;
      vec3 v = viewAt(vUv + vec2(cos(a), sin(a)) * r * pixels / uSize) - p;
      float vv = dot(v, v), f = max(r2 - vv, 0.0) / r2;
      sum += f * f * max(dot(v, n) - 0.02 - 0.0018 * -p.z, 0.0) / (sqrt(vv) + 0.05);
    }
    return sum / 9.0;
  }
  void main() {
    float depth = texture2D(tDepth, vUv).r;
    vec3 p = viewAt(vUv);
    float turn = grain(gl_FragCoord.xy), open = 1.0, air = 0.0;
    if (depth < 1.0) {
      vec3 n = normalAt(vUv, p);
      float near = closed(p, n, 0.9, turn, 70.0), wide = closed(p, n, 6.0, turn, 110.0);
      open = clamp(1.0 - 2.1 * near - 2.7 * wide, 0.0, 1.0);
      open = mix(open, 1.0, smoothstep(300.0, 700.0, -p.z));
    }
    if (uRays > 0.0) {
      vec3 eye = uCamera[3].xyz;
      vec3 ray = mat3(uCamera) * p;
      float len = length(ray), far = min(len, 130.0);
      ray /= len;
      for (int i = 0; i < 10; i++) {
        vec4 s = uSunMatrix * vec4(eye + ray * far * (float(i) + turn) / 10.0, 1.0);
        vec3 c = s.xyz / s.w;
        air += c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0 ? 1.0 : texture(tSun, c);
      }
      // Air scatters most light forward: rays show when you look towards the sun.
      float to = max(dot(ray, uToSun), 0.0);
      air = air / 10.0 * (1.0 - exp(-far * 0.012)) * (0.22 + 0.78 * pow(to, 3.0));
    }
    gl_FragColor = vec4(open, air, 0.0, 1.0);
  }
`;
/** Takes the grain away. It does not mix a near wall with what is behind it. */
const SOFTEN = /* glsl */ `
  ${VIEW}
  uniform sampler2D tFrom;
  void main() {
    float z = viewAt(vUv).z, w = 0.0;
    vec2 sum = vec2(0.0);
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec2 uv = vUv + (vec2(x, y) + 0.5) / uSize;
      float k = exp(-abs(viewAt(uv).z - z) * 6.0 / (1.0 + 0.04 * -z)) + 1e-4;
      sum += texture2D(tFrom, uv).rg * k; w += k;
    }
    gl_FragColor = vec4(sum / w, 0.0, 1.0);
  }
`;
/** The bright parts of the picture, small and smooth. */
const BRIGHT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tFrom;
  uniform vec2 uStep;
  uniform float uFloor;
  void main() {
    vec3 c = vec3(0.0);
    for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) {
      vec3 s = texture2D(tFrom, vUv + (vec2(x, y) * 2.0 - 1.0) * uStep).rgb;
      float top = max(s.r, max(s.g, s.b));
      c += s * smoothstep(uFloor, 1.0, top);
    }
    gl_FragColor = vec4(c * 0.25, 1.0);
  }
`;
const BLUR = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tFrom;
  uniform vec2 uStep;
  void main() {
    vec3 c = texture2D(tFrom, vUv).rgb * 0.227;
    c += (texture2D(tFrom, vUv + uStep * 1.385).rgb + texture2D(tFrom, vUv - uStep * 1.385).rgb) * 0.316;
    c += (texture2D(tFrom, vUv + uStep * 3.231).rgb + texture2D(tFrom, vUv - uStep * 3.231).rgb) * 0.0703;
    gl_FragColor = vec4(c, 1.0);
  }
`;
/** The picture has fewer points than the screen, so its edges get a little more contrast, as many games do. */
const SHARP = /* glsl */ `
  vec4 sharp(vec2 uv) {
    vec2 e = 1.0 / uSize;
    vec4 c = texture2D(tColor, uv);
    vec3 a = texture2D(tColor, uv + vec2(e.x, 0.0)).rgb, b = texture2D(tColor, uv - vec2(e.x, 0.0)).rgb;
    vec3 d = texture2D(tColor, uv + vec2(0.0, e.y)).rgb, f = texture2D(tColor, uv - vec2(0.0, e.y)).rgb;
    vec3 lo = min(c.rgb, min(min(a, b), min(d, f))), hi = max(c.rgb, max(max(a, b), max(d, f)));
    // Never brighter or darker than what is there: so there is no white line along an edge.
    return vec4(clamp(c.rgb + (c.rgb * 4.0 - a - b - d - f) * 0.16, lo, hi), c.a);
  }
`;
const FINAL = /* glsl */ `
  ${VIEW}
  uniform sampler2D tColor;
  ${SHARP}
  uniform sampler2D tShade;
  uniform sampler2D tGlow;
  uniform mat4 uCamera;
  uniform float uDay;
  uniform float uTime;
  uniform float uCloud;
  uniform float uGrade;
  /** Follow a reflected ray through the picture. Gives the colour that it meets, and how sure that is. */
  vec4 reflected(vec3 p, vec3 dir) {
    float step_ = 0.06 + 0.012 * -p.z, far = 0.0;
    vec3 at = p + dir * step_ * (0.3 + grain(gl_FragCoord.xy));
    for (int i = 0; i < 34; i++) {
      vec4 s = uProj * vec4(at, 1.0);
      vec2 uv = s.xy / s.w * 0.5 + 0.5;
      if (s.w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
      float gap = viewAt(uv).z - at.z;
      if (gap > 0.0 && gap < step_ * 2.2 + 0.1) {
        // Halve the last step a few times, to meet the surface itself.
        vec3 a = at - dir * step_, b = at;
        for (int k = 0; k < 4; k++) {
          vec3 m = (a + b) * 0.5;
          s = uProj * vec4(m, 1.0);
          uv = s.xy / s.w * 0.5 + 0.5;
          if (viewAt(uv).z > m.z) b = m; else a = m;
        }
        vec2 edge = smoothstep(vec2(0.0), vec2(0.12), uv) * (1.0 - smoothstep(vec2(0.88), vec2(1.0), uv));
        return vec4(texture2D(tColor, uv).rgb, edge.x * edge.y * (1.0 - float(i) / 34.0 * 0.6));
      }
      step_ *= 1.13;
      at += dir * step_;
    }
    return vec4(0.0);
  }
  void main() {
    vec4 c = sharp(vUv);
    vec3 col = c.rgb;
    float depth = texture2D(tDepth, vUv).r;
    vec2 shade = texture2D(tShade, vUv).rg;
    // Corners lose the light of the sky, which is blue, so they turn a little warm and never black.
    float glowing = smoothstep(0.75, 1.0, max(col.r, col.g)) * (1.0 - uDay);
    col *= mix(vec3(1.0), mix(vec3(0.34, 0.31, 0.32), vec3(1.0), shade.r), 1.0 - glowing);
    float mirror = 1.0 - c.a;
    if (mirror > 0.02 && depth < 1.0) {
      vec3 p = viewAt(vUv), n = normalAt(vUv, p);
      vec3 up = mat3(uCamera) * n;
      if (up.y > 0.8) {
        // Water and wet streets are never quite flat.
        vec3 w = (uCamera * vec4(p, 1.0)).xyz;
        vec2 wave = vec2(sin(w.x * 2.3 + uTime * 1.1) + sin(w.z * 3.7 - uTime * 0.8), sin(w.z * 2.9 + uTime) + sin(w.x * 4.1 + uTime * 0.7)) * 0.011;
        n = normalize(n + transpose(mat3(uCamera)) * vec3(wave.x, 0.0, wave.y));
      }
      vec3 look = normalize(p);
      vec4 hit = reflected(p, reflect(look, n));
      float glance = 0.25 + 0.75 * pow(1.0 - max(dot(-look, n), 0.0), 3.0);
      col = mix(col, hit.rgb, hit.a * mirror * glance);
    }
    vec3 sun = mix(vec3(0.42, 0.55, 0.85) * 0.18, vec3(1.0, 0.87, 0.64) * 0.34, uDay) * (1.0 - uCloud * 0.85);
    col += sun * shade.g * (1.0 - col * 0.55);
    vec3 glow = texture2D(tGlow, vUv).rgb;
    col = 1.0 - (1.0 - min(col, 1.0)) * (1.0 - glow * mix(0.62, 0.16, uDay));
    // The last touch: a soft curve, a little more colour, warm light and cool shade, and darker corners.
    float grey = dot(col, vec3(0.3, 0.59, 0.11));
    vec3 graded = mix(vec3(grey), col, 1.1);
    graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.24 * uDay);
    // The eye gets used to the dark: at night the dim parts come up, and the lamps stay as they are.
    graded = mix(graded, pow(graded, vec3(0.74)) * 1.06, (1.0 - uDay) * (1.0 - smoothstep(0.25, 0.8, grey)));
    graded *= mix(vec3(0.985, 1.0, 1.03), vec3(1.025, 1.005, 0.97), smoothstep(0.15, 0.75, grey));
    vec2 v = vUv - 0.5;
    graded *= 1.0 - 0.3 * dot(v, v);
    col = mix(col, graded, uGrade);
    gl_FragColor = vec4(col + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }
`;

export type Post = ReturnType<typeof makePost>;

export function makePost(renderer: WebGLRenderer) {
  const camera = new OrthographicCamera();
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const screen = new Scene().add(quad);
  const size = new Vector2();
  const plain = { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false } as const;
  const picture = new WebGLRenderTarget(4, 4, { samples: 4, type: UnsignedByteType, format: RGBAFormat, generateMipmaps: false, depthTexture: new DepthTexture(4, 4, UnsignedIntType) });
  picture.depthTexture!.minFilter = picture.depthTexture!.magFilter = NearestFilter;
  picture.texture.colorSpace = SRGBColorSpace;
  picture.texture.internalFormat = 'RGBA8'; // the passes read the values as they are, with no change of colour space
  // The materials must write the same colours as to the screen: tone mapped, and in the space of the screen. This is the switch
  // that three.js uses for the picture of a headset.
  Object.assign(picture, { isXRRenderTarget: true });
  const shadeA = new WebGLRenderTarget(4, 4, plain), shadeB = new WebGLRenderTarget(4, 4, plain);
  const glowA = new WebGLRenderTarget(4, 4, plain), glowB = new WebGLRenderTarget(4, 4, plain);

  const depth = { value: picture.depthTexture }, proj = { value: new Matrix4() }, unproj = { value: new Matrix4() }, world = { value: new Matrix4() };
  const sunMatrix = { value: new Matrix4() }, toSun = { value: new Vector3() }, brightStep = { value: new Vector2() }, blurStep = { value: new Vector2() };
  const sunMap: IUniform<Texture | null> = { value: null }, blurFrom: IUniform<Texture | null> = { value: null };
  const rays = { value: 0 }, floor = { value: 0.9 }, day = { value: 1 }, time = { value: 0 }, cloud = { value: 0 };
  const half = { value: new Vector2() }, full = { value: new Vector2() };
  const pass = (fragmentShader: string, uniforms: Record<string, IUniform>) => new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false });
  const view = { tDepth: depth, uProj: proj, uUnproj: unproj };
  const shade = pass(SHADE, { ...view, uSize: half, uCamera: world, tSun: sunMap, uSunMatrix: sunMatrix, uRays: rays, uToSun: toSun });
  const soften = pass(SOFTEN, { ...view, uSize: half, tFrom: { value: shadeA.texture } });
  const bright = pass(BRIGHT, { tFrom: { value: picture.texture }, uStep: brightStep, uFloor: floor });
  const blur = pass(BLUR, { tFrom: blurFrom, uStep: blurStep });
  const final = pass(FINAL, { ...view, uSize: full, uCamera: world, tColor: { value: picture.texture }, tShade: { value: shadeB.texture }, tGlow: { value: glowA.texture }, uDay: day, uTime: time, uCloud: cloud, uGrade: { value: 1 } });

  const copy = pass(`precision highp float; varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uSize; ${SHARP} void main() { gl_FragColor = vec4(sharp(vUv).rgb, 1.0); }`, { tColor: { value: picture.texture }, uSize: full });

  const run = (material: ShaderMaterial, to: WebGLRenderTarget | null) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, camera);
  };
  const resize = () => {
    renderer.getDrawingBufferSize(size);
    if (picture.width === size.x && picture.height === size.y) return;
    // With more pixels than the points of the screen, two samples give the same smooth edges as four.
    picture.samples = renderer.getPixelRatio() > 1.3 ? 2 : 4;
    picture.setSize(size.x, size.y);
    full.value.copy(size);
    half.value.set(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    for (const t of [shadeA, shadeB]) t.setSize(half.value.x, half.value.y);
    for (const t of [glowA, glowB]) t.setSize(Math.ceil(size.x / 5), Math.ceil(size.y / 5));
  };

  return {
    /**
     * Draw one picture. `sun` gives the shadow map for the light rays; without one there are none, as in a room.
     * `simple` has only the smooth edges: for a computer that is too slow for the rest, and for paper.
     */
    render(scene: Scene, eye: PerspectiveCamera, u: Uniforms, sun: DirectionalLight | null, simple = false) {
      resize();
      const { info } = renderer;
      const [frame, reset, shadows] = [info.render.frame, info.autoReset, renderer.shadowMap.autoUpdate];
      u.uPost.value = simple ? 0 : 1;
      renderer.setRenderTarget(picture);
      renderer.render(scene, eye);
      u.uPost.value = 0;
      info.autoReset = false; // the count of draw calls is the count of the city
      const { calls, triangles } = info.render;
      const finish = () => {
        Object.assign(info.render, { calls, triangles, frame: frame + 1 });
        info.autoReset = reset;
        renderer.shadowMap.autoUpdate = shadows;
      };
      if (simple) {
        run(copy, null);
        return finish();
      }
      proj.value.copy(eye.projectionMatrix);
      unproj.value.copy(eye.projectionMatrixInverse);
      world.value.copy(eye.matrixWorld);
      const map = sun?.castShadow ? sun.shadow.map?.depthTexture : undefined;
      rays.value = map ? 1 : 0;
      if (sun && map) {
        sunMap.value = map;
        sunMatrix.value.copy(sun.shadow.matrix);
        toSun.value.copy(u.uLightDir.value).normalize();
      }
      run(shade, shadeA);
      run(soften, shadeB);
      brightStep.value.set(1 / size.x, 1 / size.y).multiplyScalar(1.25);
      floor.value = 0.5 + 0.42 * u.uDay.value;
      run(bright, glowA);
      for (const wide of [1, 2.2]) {
        blurFrom.value = glowA.texture;
        blurStep.value.set(wide / glowA.width, 0);
        run(blur, glowB);
        blurFrom.value = glowB.texture;
        blurStep.value.set(0, wide / glowA.height);
        run(blur, glowA);
      }
      day.value = u.uDay.value;
      time.value = u.uTime.value;
      cloud.value = u.uCloud.value;
      run(final, null);
      finish();
    },
    /** Build every shader of the scene without a stop of the page. */
    async warm(scene: Scene, eye: PerspectiveCamera, u: Uniforms) {
      resize();
      u.uPost.value = 1;
      renderer.setRenderTarget(picture); // a shader belongs to the kind of picture that it writes
      const built = renderer.compileAsync(scene, eye);
      renderer.setRenderTarget(null);
      await built;
    },
    dispose() {
      for (const t of [picture, shadeA, shadeB, glowA, glowB]) t.dispose();
      picture.depthTexture?.dispose();
      for (const m of [shade, soften, bright, blur, final, copy]) m.dispose();
      quad.geometry.dispose();
    }
  };
}
