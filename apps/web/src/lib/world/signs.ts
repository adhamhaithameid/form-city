/**
 * Text in the world. All the text of a city goes on a few canvas pages, and all signs of one kind are one mesh.
 * The text comes from the survey, so it is only ever drawn as pixels.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, ShaderMaterial } from 'three';
import { GLSL_COMMON, type Uniforms } from './units';

export interface Label {
  text: string;
  /** Centre of the text, its width in the world, and how it stands. */
  x: number;
  y: number;
  z: number;
  width: number;
  /** Lean back, in radians. Ignored for a label that turns to the camera. */
  tilt?: number;
  yaw?: number;
  /** Turns round its upright axis to face the camera. */
  facing?: boolean;
  ink: string;
  paper?: string;
  /** Lines of text at most. */
  lines?: 1 | 2;
  fade?: number;
  weight?: number;
  /** Size of the letters. 1 fills the height of the sign. */
  size?: number;
  /** Where the text begins. Without it, the text is in the middle. */
  side?: 'left' | 'right';
}

const PAGE = 2048;
const FONT = '"Inter Variable", ui-sans-serif, system-ui, "Noto Sans", "Noto Sans Arabic", "Geeza Pro", sans-serif';

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const RIGHT_TO_LEFT = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/** Break text into lines that fit, and end with an ellipsis when it does not. `measure` gives a width in pixels. */
export function fitLines(text: string, width: number, lines: number, measure: (s: string) => number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  // Japanese, Chinese, and Thai have no spaces: the browser knows where a word ends.
  const spaced = !UNSPACED.test(clean);
  const words = spaced ? clean.split(' ') : Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(clean), (w) => w.segment);
  const glue = spaced ? ' ' : '';
  const cut = (s: string) => {
    if (measure(s) <= width) return s;
    const chars = Array.from(new Intl.Segmenter().segment(s), (c) => c.segment); // an emoji or an Arabic letter with marks stays whole
    while (chars.length > 1 && measure(`${chars.join('')}…`) > width) chars.pop();
    return `${chars.join('').trimEnd()}…`;
  };
  const out: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line}${glue}${words[i]}` : words[i];
    if (measure(next) <= width || !line) line = next;
    else {
      if (out.length === lines - 1) return [...out, cut([line, ...words.slice(i)].join(glue))];
      out.push(cut(line));
      line = words[i];
    }
  }
  return [...out, cut(line)].filter(Boolean);
}

const VERT = /* glsl */ `
  attribute vec3 centre;
  attribute vec2 corner;
  attribute vec3 stand; // tilt, yaw, 1 = faces the camera
  attribute float aFade;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vFade;
  void main() {
    vUv = uv;
    vFade = aFade;
    float yaw = stand.z > 0.5 ? atan(cameraPosition.x - centre.x, cameraPosition.z - centre.z) : stand.y;
    vec3 p = vec3(corner.x, corner.y * cos(stand.x), corner.y * -sin(stand.x));
    p = vec3(p.x * cos(yaw) + p.z * sin(yaw), p.y, -p.x * sin(yaw) + p.z * cos(yaw));
    vWorld = centre + p;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uPage;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vFade;
  ${GLSL_COMMON}
  void main() {
    vec4 t = texture2D(uPage, vUv);
    float a = t.a * (1.0 - vFade * 0.75);
    if (a < 0.03) discard;
    vec3 c = t.rgb / max(t.a, 0.001) * mix(0.92, 1.0, uDay);
    gl_FragColor = vec4(fogged(c, vWorld, uFogColor, uFogNear, uFogFar), a);
  }
`;

export function makeSigns(labels: Label[], uniforms: Uniforms): { meshes: Mesh[]; dispose: () => void } {
  const meshes: Mesh[] = [];
  const kept: { dispose(): void }[] = [];
  // Big texts and small numbers use cells of another size, so pages are packed well.
  const sizes = [
    { list: labels.filter((l) => l.width > 4), w: 1024, h: 192, px: 84 },
    { list: labels.filter((l) => l.width <= 4), w: 256, h: 128, px: 84 }
  ];
  for (const { list, w, h, px } of sizes) {
    const cols = PAGE / w;
    const per = cols * Math.floor(PAGE / h);
    for (let start = 0; start < list.length; start += per) {
      const page = list.slice(start, start + per);
      const canvas = document.createElement('canvas');
      canvas.width = PAGE;
      canvas.height = Math.min(PAGE, 2 ** Math.ceil(Math.log2(Math.ceil(page.length / cols) * h)));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      const n = page.length;
      const attr = (size: number) => new BufferAttribute(new Float32Array(n * 6 * size), size);
      const A = { position: attr(3), centre: attr(3), corner: attr(2), stand: attr(3), aFade: attr(1), uv: attr(2) };
      page.forEach((l, i) => {
        const [cx, cy] = [(i % cols) * w, Math.floor(i / cols) * h];
        if (l.paper) {
          ctx.fillStyle = l.paper;
          ctx.beginPath();
          ctx.roundRect(cx + 4, cy + 4, w - 8, h - 8, h * 0.16);
          ctx.fill();
        }
        ctx.fillStyle = l.ink;
        ctx.textAlign = l.side ?? 'center';
        ctx.direction = RIGHT_TO_LEFT.test(l.text) ? 'rtl' : 'ltr'; // the order of a name and its number
        ctx.textBaseline = 'middle';
        const lines = l.lines ?? 1;
        const full = px * (l.size ?? 1);
        let size = lines === 2 ? full * 0.86 : full;
        const font = () => (ctx.font = `${l.weight ?? 650} ${size}px ${FONT}`);
        font();
        const pad = w > 512 ? 56 : 24;
        const rows = fitLines(l.text, w - pad, lines, (s) => ctx.measureText(s).width);
        if (rows.length === 1 && lines === 2) {
          size = full * 1.1;
          font();
          if (ctx.measureText(rows[0]).width > w - pad) size = full * 0.86;
          font();
        }
        rows.forEach((r, k) => ctx.fillText(r, l.side === 'left' ? cx + pad / 2 : l.side === 'right' ? cx + w - pad / 2 : cx + w / 2, cy + h / 2 + (k - (rows.length - 1) / 2) * size * 1.12 + size * 0.04));
        const [hw, hh] = [l.width / 2, (l.width / 2) * (h / w)];
        const [u0, u1, v0, v1] = [cx / PAGE, (cx + w) / PAGE, 1 - (cy + h) / canvas.height, 1 - cy / canvas.height];
        const corners = [[-hw, -hh, u0, v0], [hw, -hh, u1, v0], [hw, hh, u1, v1], [-hw, -hh, u0, v0], [hw, hh, u1, v1], [-hw, hh, u0, v1]];
        corners.forEach(([x, y, uu, vv], k) => {
          const v = i * 6 + k;
          A.position.setXYZ(v, l.x + x, l.y + y, l.z); // only for the bounds
          A.centre.setXYZ(v, l.x, l.y, l.z);
          A.corner.setXY(v, x, y);
          A.stand.setXYZ(v, l.tilt ?? 0, l.yaw ?? 0, l.facing ? 1 : 0);
          A.aFade.setX(v, l.fade ?? 0);
          A.uv.setXY(v, uu, vv);
        });
      });
      const geo = new BufferGeometry();
      for (const [name, a] of Object.entries(A)) geo.setAttribute(name, a);
      const tex = new CanvasTexture(canvas);
      tex.colorSpace = NoColorSpace;
      tex.minFilter = LinearMipmapLinearFilter;
      tex.magFilter = LinearFilter;
      tex.anisotropy = 8;
      tex.premultiplyAlpha = true;
      const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uPage: { value: tex } }, transparent: true, side: DoubleSide, depthWrite: false });
      const mesh = new Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      meshes.push(mesh);
      kept.push(geo, tex, mat);
    }
  }
  return { meshes, dispose: () => kept.forEach((k) => k.dispose()) };
}
