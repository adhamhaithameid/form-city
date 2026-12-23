/**
 * Small tools to build a model from simple solids. Every model is one geometry with the same attributes, so models can
 * share one draw call:
 * - `color`: the colour of the part.
 * - `mat`: x = how much it glows at night, y = 1 when the tint of the instance colours it, z = how much the wind moves it.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, SphereGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RGB } from './units';

export interface Paint {
  c: RGB;
  glow?: number;
  tint?: boolean;
  sway?: number;
}
const paint = (c: number, g: number, b: number, more: Omit<Paint, 'c'> = {}): Paint => ({ c: [c, g, b], ...more });

/** The materials of the library. A model uses these names, so the whole city shares one palette. */
export const P = {
  tint: paint(1, 1, 1, { tint: true }),
  tintDark: paint(0.72, 0.72, 0.74, { tint: true }),
  white: paint(0.92, 0.92, 0.9),
  plaster: paint(0.86, 0.83, 0.77),
  stone: paint(0.72, 0.69, 0.63),
  stoneDark: paint(0.5, 0.48, 0.45),
  concrete: paint(0.6, 0.6, 0.6),
  steel: paint(0.55, 0.58, 0.62),
  steelDark: paint(0.24, 0.26, 0.3),
  chrome: paint(0.76, 0.78, 0.82),
  black: paint(0.07, 0.07, 0.08),
  glass: paint(0.3, 0.42, 0.52),
  glassDark: paint(0.06, 0.08, 0.12),
  glassLit: paint(0.62, 0.72, 0.78, { glow: 0.55 }),
  wood: paint(0.55, 0.37, 0.22),
  woodDark: paint(0.36, 0.24, 0.15),
  leaf: paint(0.3, 0.5, 0.22, { sway: 1 }),
  leafDark: paint(0.16, 0.34, 0.18, { sway: 0.6 }),
  leafTint: paint(1, 1, 1, { tint: true, sway: 1 }),
  grass: paint(0.42, 0.56, 0.3, { sway: 1 }),
  soil: paint(0.36, 0.26, 0.17),
  brick: paint(0.62, 0.34, 0.26),
  red: paint(0.78, 0.2, 0.16),
  orange: paint(0.9, 0.45, 0.1),
  yellow: paint(0.94, 0.72, 0.14),
  green: paint(0.2, 0.5, 0.32),
  blue: paint(0.16, 0.36, 0.62),
  pink: paint(0.86, 0.45, 0.58),
  water: paint(0.35, 0.62, 0.72, { glow: 0.15 }),
  lamp: paint(1, 0.86, 0.6, { glow: 1.4 }),
  lampCool: paint(0.92, 0.96, 1, { glow: 1.2 }),
  headlight: paint(1, 0.95, 0.82, { glow: 1.3 }),
  taillight: paint(0.85, 0.08, 0.06, { glow: 1 }),
  beacon: paint(1, 0.15, 0.1, { glow: 1.6 }),
  screen: paint(0.3, 0.55, 0.85, { glow: 0.9 }),
  rubber: paint(0.05, 0.05, 0.055)
} satisfies Record<string, Paint>;

/** Paint a plain geometry. Afterwards it has only the attributes that every model has. */
export function painted(g: BufferGeometry, p: Paint): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  const n = out.attributes.position.count;
  const color = new Float32Array(n * 3);
  const mat = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    color.set(p.c, i * 3);
    mat.set([p.glow ?? 0, p.tint ? 1 : 0, p.sway ?? 0], i * 3);
  }
  out.setAttribute('color', new BufferAttribute(color, 3));
  out.setAttribute('mat', new BufferAttribute(mat, 3));
  return out;
}

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, p: Paint, rx = 0, ry = 0, rz = 0) => {
  const g = new BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  return painted(g.translate(x, y, z), p);
};
/** A box that stands on height y. */
export const block = (w: number, h: number, d: number, x: number, y: number, z: number, p: Paint, ry = 0) => box(w, h, d, x, y + h / 2, z, p, 0, ry);
/** An upright cylinder that stands on height y. */
export const cyl = (rTop: number, rBottom: number, h: number, x: number, y: number, z: number, p: Paint, seg = 10) =>
  painted(new CylinderGeometry(rTop, rBottom, h, seg).translate(x, y + h / 2, z), p);
/** A cylinder that lies along an axis, with its centre at (x, y, z). */
export const rod = (r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'z', p: Paint, seg = 10) => {
  const g = new CylinderGeometry(r, r, len, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  else g.rotateX(Math.PI / 2);
  return painted(g.translate(x, y, z), p);
};
export const cone = (r: number, h: number, x: number, y: number, z: number, p: Paint, seg = 9) => painted(new ConeGeometry(r, h, seg).translate(x, y + h / 2, z), p);
export const ball = (r: number, x: number, y: number, z: number, p: Paint, sy = 1, seg = 10) => painted(new SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7))).scale(1, sy, 1).translate(x, y, z), p);
export const dome = (r: number, x: number, y: number, z: number, p: Paint, sy = 1, seg = 14) =>
  painted(new SphereGeometry(r, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1).translate(x, y, z), p);
export const ring = (r: number, tube: number, x: number, y: number, z: number, p: Paint, axis: 'x' | 'y' | 'z' = 'y') => {
  const g = new TorusGeometry(r, tube, 6, 18);
  if (axis === 'y') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateY(Math.PI / 2);
  return painted(g.translate(x, y, z), p);
};

/** A box that narrows toward the top and can lean back: windscreens, bonnets, roofs. */
export function prism(wb: number, db: number, wt: number, dt: number, h: number, x: number, y: number, z: number, zTop: number, p: Paint) {
  const b = [[-wb / 2, 0, -db / 2], [wb / 2, 0, -db / 2], [wb / 2, 0, db / 2], [-wb / 2, 0, db / 2]];
  const t = [[-wt / 2, h, zTop - dt / 2], [wt / 2, h, zTop - dt / 2], [wt / 2, h, zTop + dt / 2], [-wt / 2, h, zTop + dt / 2]];
  const quad = (a: number[], q: number[], c: number[], d: number[]) => [a, q, c, a, c, d];
  const tris = [...quad(b[3], b[2], t[2], t[3]), ...quad(b[1], b[0], t[0], t[1]), ...quad(b[0], b[3], t[3], t[0]), ...quad(b[2], b[1], t[1], t[2]), ...quad(t[3], t[2], t[1], t[0])];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(tris.flat()), 3));
  g.computeVertexNormals();
  return painted(g.translate(x, y, z), p);
}

/** A number in [0, 1) from a point. The same point always gives the same number, so a lump has no cracks. */
const spot = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** A rounded lump of leaves or rock: dark underneath and light on top, so it has form in any light. */
export function lump(r: number, x: number, y: number, z: number, p: Paint, squash = 0.85, detail = 1, rough = 0.24) {
  const g = new IcosahedronGeometry(r, detail);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const k = 1 + (spot(Math.round(px * 50), Math.round(py * 50), Math.round(pz * 50)) - 0.5) * rough;
    pos.setXYZ(i, px * k, py * k * squash, pz * k);
  }
  g.computeVertexNormals();
  const out = painted(g.translate(x, y, z), p);
  return shade(out, 0.62, 1.12);
}
/** Multiply the colours from `lo` at the bottom of a part to `hi` at its top. */
export function shade(g: BufferGeometry, lo: number, hi: number) {
  const pos = g.attributes.position;
  const col = g.attributes.color;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  for (let i = 0; i < pos.count; i++) {
    const k = lo + (hi - lo) * ((pos.getY(i) - min.y) / Math.max(1e-6, max.y - min.y));
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  return g;
}

export const merge = (parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts)!;
/** Move, turn, or scale a finished part. */
export const place = (g: BufferGeometry, x: number, y: number, z: number, ry = 0, s = 1) =>
  g.applyMatrix4(new Matrix4().makeRotationY(ry).multiply(new Matrix4().makeScale(s, s, s)).setPosition(x, y, z));
