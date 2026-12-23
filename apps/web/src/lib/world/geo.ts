/**
 * Small tools to build a model from simple solids. Every model is one geometry with the same attributes, so models can
 * share one draw call:
 * - `color`: the colour of the part.
 * - `mat`: x = how much it glows at night, y = 1 when the tint of the instance colours it, z = how much the wind moves it.
 * - `surf`: x = roughness, y = metalness, z = the kind of surface. The material draws the grain, the bark, or the weave.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RGB } from './units';

/** What a surface is made of. The shader has a texture for each. */
export const KIND = { smooth: 0, wood: 1, concrete: 2, brick: 3, leaf: 4, bark: 5, fabric: 6, metal: 7, skin: 8, paint: 9, stone: 10 } as const;

export interface Paint {
  c: RGB;
  glow?: number;
  tint?: boolean;
  sway?: number;
  rough?: number;
  metal?: number;
  kind?: keyof typeof KIND;
}
const paint = (c: number, g: number, b: number, more: Omit<Paint, 'c'> = {}): Paint => ({ c: [c, g, b], ...more });

/** The materials of the library. A model uses these names, so the whole city shares one palette. */
export const P = {
  // Tinted: the instance gives the colour.
  tint: paint(1, 1, 1, { tint: true, rough: 0.6 }),
  tintDark: paint(0.7, 0.7, 0.72, { tint: true, rough: 0.65 }),
  tintPaint: paint(1, 1, 1, { tint: true, rough: 0.24, metal: 0.35, kind: 'paint' }), // car paint
  tintCloth: paint(1, 1, 1, { tint: true, rough: 0.95, kind: 'fabric' }),
  tintTile: paint(0.95, 0.95, 0.95, { tint: true, rough: 0.8, kind: 'brick' }),
  tintMetal: paint(1, 1, 1, { tint: true, rough: 0.45, metal: 0.6, kind: 'metal' }),
  leafTint: paint(1, 1, 1, { tint: true, sway: 1, rough: 0.72, kind: 'leaf' }),
  // Fixed colours.
  white: paint(0.9, 0.9, 0.88, { rough: 0.55 }),
  cloth: paint(0.9, 0.89, 0.86, { rough: 0.95, kind: 'fabric' }),
  plaster: paint(0.84, 0.81, 0.75, { rough: 0.9, kind: 'concrete' }),
  stone: paint(0.68, 0.65, 0.59, { rough: 0.85, kind: 'stone' }),
  stoneDark: paint(0.47, 0.45, 0.42, { rough: 0.88, kind: 'stone' }),
  concrete: paint(0.6, 0.595, 0.58, { rough: 0.92, kind: 'concrete' }),
  steel: paint(0.62, 0.64, 0.67, { rough: 0.38, metal: 0.85, kind: 'metal' }),
  steelDark: paint(0.2, 0.215, 0.235, { rough: 0.5, metal: 0.6, kind: 'metal' }),
  chrome: paint(0.86, 0.87, 0.89, { rough: 0.12, metal: 1 }),
  black: paint(0.055, 0.055, 0.06, { rough: 0.5 }),
  glass: paint(0.42, 0.5, 0.54, { rough: 0.06, metal: 0.55 }),
  glassDark: paint(0.075, 0.09, 0.11, { rough: 0.05, metal: 0.45 }),
  glassLit: paint(0.5, 0.58, 0.62, { rough: 0.08, metal: 0.45, glow: 0.5 }),
  wood: paint(0.5, 0.33, 0.19, { rough: 0.7, kind: 'wood' }),
  woodDark: paint(0.3, 0.2, 0.13, { rough: 0.75, kind: 'wood' }),
  bark: paint(0.34, 0.27, 0.2, { rough: 0.95, kind: 'bark' }),
  barkPale: paint(0.86, 0.85, 0.8, { rough: 0.85, kind: 'bark' }),
  leaf: paint(0.25, 0.4, 0.14, { sway: 1, rough: 0.7, kind: 'leaf' }),
  leafDark: paint(0.14, 0.28, 0.12, { sway: 0.6, rough: 0.75, kind: 'leaf' }),
  grass: paint(0.33, 0.45, 0.17, { sway: 1, rough: 0.8, kind: 'leaf' }),
  reed: paint(0.45, 0.46, 0.24, { sway: 1, rough: 0.85, kind: 'leaf' }),
  soil: paint(0.27, 0.19, 0.125, { rough: 1, kind: 'concrete' }),
  brick: paint(0.56, 0.3, 0.22, { rough: 0.88, kind: 'brick' }),
  red: paint(0.68, 0.12, 0.09, { rough: 0.35 }),
  orange: paint(0.86, 0.38, 0.07, { rough: 0.5 }),
  yellow: paint(0.9, 0.64, 0.08, { rough: 0.42 }),
  green: paint(0.1, 0.27, 0.18, { rough: 0.45, metal: 0.2 }),
  bronze: paint(0.36, 0.44, 0.36, { rough: 0.5, metal: 0.7, kind: 'metal' }),
  blue: paint(0.1, 0.24, 0.45, { rough: 0.42 }),
  pink: paint(0.8, 0.38, 0.5, { rough: 0.7, kind: 'leaf' }),
  petalWhite: paint(0.95, 0.93, 0.86, { rough: 0.7, kind: 'leaf' }),
  petalYellow: paint(0.95, 0.72, 0.12, { rough: 0.7, kind: 'leaf' }),
  petalRed: paint(0.78, 0.12, 0.12, { rough: 0.7, kind: 'leaf' }),
  solar: paint(0.035, 0.06, 0.14, { rough: 0.12, metal: 0.6 }),
  water: paint(0.3, 0.46, 0.5, { rough: 0.05, metal: 0.3 }),
  lamp: paint(1, 0.86, 0.6, { glow: 2.2, rough: 0.4 }),
  lampCool: paint(0.92, 0.96, 1, { glow: 2, rough: 0.4 }),
  headlight: paint(0.94, 0.95, 0.96, { glow: 2.2, rough: 0.1, metal: 0.3 }),
  taillight: paint(0.55, 0.03, 0.03, { glow: 1.8, rough: 0.15 }),
  beacon: paint(0.9, 0.1, 0.07, { glow: 2.6, rough: 0.3 }),
  screen: paint(0.2, 0.42, 0.72, { glow: 1.1, rough: 0.12 }),
  rubber: paint(0.035, 0.035, 0.038, { rough: 0.88 }),
  skin: paint(0.8, 0.6, 0.48, { rough: 0.6, kind: 'skin' })
} satisfies Record<string, Paint>;

/** Paint a plain geometry. Afterwards it has only the attributes that every model has. */
export function painted(g: BufferGeometry, p: Paint): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  const n = out.attributes.position.count;
  const set = (name: string, v: [number, number, number]) => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(v, i * 3);
    out.setAttribute(name, new BufferAttribute(a, 3));
  };
  set('color', p.c);
  set('mat', [p.glow ?? 0, p.tint ? 1 : 0, p.sway ?? 0]);
  set('surf', [p.rough ?? 0.7, p.metal ?? 0, KIND[p.kind ?? 'smooth']]);
  return out;
}

/** A box with cut edges. Real things never have a perfect edge, and the cut catches the light. */
function cutBox(w: number, h: number, d: number): BufferGeometry {
  const least = Math.min(w, h, d);
  const b = Math.min(0.035, least * 0.16);
  if (least < 0.03) return new BoxGeometry(w, h, d);
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const pos: number[] = [];
  const quad = (a: number[], q: number[], c: number[], e: number[]) => pos.push(...a, ...q, ...c, ...a, ...c, ...e);
  // Faces: a rectangle on each side, smaller by the cut.
  for (const s of [1, -1]) {
    const f = (a: number[], q: number[], c: number[], e: number[]) => (s > 0 ? quad(a, q, c, e) : quad(e, c, q, a));
    f([s * x, -y + b, -z + b], [s * x, y - b, -z + b], [s * x, y - b, z - b], [s * x, -y + b, z - b]);
    f([-x + b, s * y, -z + b], [-x + b, s * y, z - b], [x - b, s * y, z - b], [x - b, s * y, -z + b]);
    f([-x + b, -y + b, s * z], [x - b, -y + b, s * z], [x - b, y - b, s * z], [-x + b, y - b, s * z]);
  }
  // Edges and corners.
  for (const s of [1, -1])
    for (const t of [1, -1]) {
      const f = (a: number[], q: number[], c: number[], e: number[], flip: boolean) => (flip ? quad(e, c, q, a) : quad(a, q, c, e));
      f([s * x, t * (y - b), -z + b], [s * (x - b), t * y, -z + b], [s * (x - b), t * y, z - b], [s * x, t * (y - b), z - b], s * t < 0);
      f([s * x, -y + b, t * (z - b)], [s * x, y - b, t * (z - b)], [s * (x - b), y - b, t * z], [s * (x - b), -y + b, t * z], s * t < 0);
      f([-x + b, s * y, t * (z - b)], [-x + b, s * (y - b), t * z], [x - b, s * (y - b), t * z], [x - b, s * y, t * (z - b)], s * t < 0);
      for (const r of [1, -1]) {
        const c = [[s * x, t * (y - b), r * (z - b)], [s * (x - b), t * y, r * (z - b)], [s * (x - b), t * (y - b), r * z]];
        pos.push(...(s * t * r > 0 ? c : c.reverse()).flat());
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, p: Paint, rx = 0, ry = 0, rz = 0) => {
  const g = cutBox(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  return painted(g.translate(x, y, z), p);
};
/** A box that stands on height y. */
export const block = (w: number, h: number, d: number, x: number, y: number, z: number, p: Paint, ry = 0) => box(w, h, d, x, y + h / 2, z, p, 0, ry);
/** An upright cylinder that stands on height y. */
export const cyl = (rTop: number, rBottom: number, h: number, x: number, y: number, z: number, p: Paint, seg = 16) =>
  painted(new CylinderGeometry(rTop, rBottom, h, seg).translate(x, y + h / 2, z), p);
/** A cylinder that lies along an axis, with its centre at (x, y, z). */
export const rod = (r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'z', p: Paint, seg = 16) => {
  const g = new CylinderGeometry(r, r, len, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  else g.rotateX(Math.PI / 2);
  return painted(g.translate(x, y, z), p);
};
export const cone = (r: number, h: number, x: number, y: number, z: number, p: Paint, seg = 14) => painted(new ConeGeometry(r, h, seg).translate(x, y + h / 2, z), p);
export const ball = (r: number, x: number, y: number, z: number, p: Paint, sy = 1, seg = 14) => painted(new SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7))).scale(1, sy, 1).translate(x, y, z), p);
export const dome = (r: number, x: number, y: number, z: number, p: Paint, sy = 1, seg = 20) =>
  painted(new SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1).translate(x, y, z), p);
export const ring = (r: number, tube: number, x: number, y: number, z: number, p: Paint, axis: 'x' | 'y' | 'z' = 'y') => {
  const g = new TorusGeometry(r, tube, 8, 28);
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

/** One cross-section of a lofted body: a rounded rectangle or an ellipse at a place along the axis. */
export interface Section {
  /** Place along the axis: z for a vehicle, y for a person. */
  at: number;
  /** Half width and the two limits of the other direction. */
  w: number;
  lo: number;
  hi: number;
  /** 2 is an ellipse. Larger is nearer to a rectangle. */
  round?: number;
  /** Width at the top, as a share of the width: under 1 leans the sides in. */
  top?: number;
}
/**
 * A smooth skin over a row of cross-sections: car bodies, planes, boats, people. `axis` is the direction of the row.
 * `seg` points go round each section. Both ends are closed.
 */
export function loft(sections: Section[], axis: 'z' | 'y', p: Paint, seg = 24): BufferGeometry {
  const rows = sections.map((s) => {
    const n = 2 / (s.round ?? 2);
    return Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * Math.PI * 2;
      const [c, sn] = [Math.cos(a), Math.sin(a)];
      const u = Math.sign(sn) * Math.abs(sn) ** n;
      const lean = 1 + ((s.top ?? 1) - 1) * ((u + 1) / 2);
      const x = Math.sign(c) * Math.abs(c) ** n * s.w * lean;
      const v = (s.lo + s.hi) / 2 + (u * (s.hi - s.lo)) / 2;
      return axis === 'z' ? [x, v, s.at] : [x, s.at, v];
    });
  });
  const pos: number[] = [];
  const index: number[] = [];
  rows.forEach((r) => r.forEach((q) => pos.push(...q)));
  const flip = axis === 'z' ? 1 : -1;
  const tri = (a: number, b: number, c: number) => (flip > 0 ? index.push(a, b, c) : index.push(a, c, b));
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < seg; i++) {
      const [a, b] = [j * seg + i, j * seg + ((i + 1) % seg)];
      tri(a, b, b + seg);
      tri(a, b + seg, a + seg);
    }
  // Ends: a fan to the middle. Its points are its own, so the edge of the end stays sharp.
  for (const [j, dir] of [[0, -1], [rows.length - 1, 1]] as const) {
    const base = pos.length / 3;
    const mid = rows[j].reduce((m, q) => [m[0] + q[0] / seg, m[1] + q[1] / seg, m[2] + q[2] / seg], [0, 0, 0]);
    pos.push(...mid);
    rows[j].forEach((q) => pos.push(...q));
    for (let i = 0; i < seg; i++) {
      const [a, b] = [base + 1 + i, base + 1 + ((i + 1) % seg)];
      if (dir > 0) tri(base, a, b);
      else tri(base, b, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return painted(g, p);
}

/** A round tube through points, thinner at the end: branches, cables, handlebars. */
export function tube(points: [number, number, number][], r0: number, r1: number, p: Paint, seg = 7): BufferGeometry {
  const v = points.map((q) => new Vector3(...q));
  const pos: number[] = [];
  const index: number[] = [];
  const side = new Vector3();
  const up = new Vector3();
  v.forEach((q, i) => {
    const dir = new Vector3().subVectors(v[Math.min(i + 1, v.length - 1)], v[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize();
    up.crossVectors(side, dir);
    const r = r0 + (r1 - r0) * (i / (v.length - 1));
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      pos.push(q.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * r, q.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * r, q.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * r);
      if (i > 0) {
        const [a0, b0] = [(i - 1) * seg + k, (i - 1) * seg + ((k + 1) % seg)];
        index.push(a0, b0, b0 + seg, a0, b0 + seg, a0 + seg);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return painted(g, p);
}

/**
 * Real leaves: many small folded blades. `at` gives the place and the direction of each one. The normals lean toward
 * `soft`, the outside of the crown, so a crown shades as one body and still shows its leaves.
 */
export function leaves(n: number, size: number, p: Paint, at: (i: number, rand: () => number) => { p: Vector3; dir: Vector3; out: Vector3 }, seed = 1, slim = 0.5): BufferGeometry {
  let s = seed * 9301 + 49297;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const [side, up, tip, fold] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < n; i++) {
    const { p: q, dir, out } = at(i, rand);
    const k = size * (0.7 + rand() * 0.6);
    side.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(dir).normalize();
    up.crossVectors(side, dir).normalize();
    tip.copy(q).addScaledVector(dir, k);
    fold.copy(q).addScaledVector(dir, k * 0.45).addScaledVector(up, -k * 0.07);
    const a = fold.clone().addScaledVector(side, k * slim * 0.5).addScaledVector(up, k * 0.12);
    const b = fold.clone().addScaledVector(side, -k * slim * 0.5).addScaledVector(up, k * 0.12);
    const normal = up.clone().multiplyScalar(0.35).addScaledVector(out, 1).normalize();
    // Older leaves inside are darker, and each leaf has its own green.
    const shade = (0.62 + 0.38 * Math.min(1, out.length())) * (0.8 + rand() * 0.4);
    const warm = 1 + (rand() - 0.5) * 0.22;
    for (const t of [q, a, tip, q, tip, b]) {
      pos.push(t.x, t.y, t.z);
      nor.push(normal.x, normal.y, normal.z);
      col.push(p.c[0] * shade * warm, p.c[1] * shade, p.c[2] * shade * (2 - warm));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  const done = painted(g, p);
  done.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return done;
}
