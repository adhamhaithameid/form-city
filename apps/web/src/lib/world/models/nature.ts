/**
 * Trees and plants, grown from a seed: a trunk that bends, branches that split, and real folded leaves.
 * Tint colours the leaves. Each tree has a `.mid` and a `.far` version with fewer, larger leaves. A dark heart fills the
 * crown, so no version looks like a few leaves in the air. The `.low` version is for a tree that is a few pixels tall: there
 * are more than a thousand of them in one picture.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { P, ball, block, cone, cyl, leaves, lump, merge, painted, tube, type Paint } from '../geo';

type V = [number, number, number];
const random = (seed: number) => {
  let s = seed * 7919 + 17;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

interface Grow {
  seed: number;
  height: number;
  /** Height where the branches start, and the radius of the trunk. */
  clear: number;
  trunk: number;
  /** Half width of the crown, and its stretch upward. */
  spread: number;
  tall: number;
  branches: number;
  leaf: number;
  size: number;
  slim?: number;
  bark?: Paint;
  /** 0 is a full round crown. 1 is loose, with gaps. */
  loose?: number;
}

/** How near you can go to a tree: all its leaves, a third of them, or a tenth. */
type Range = 'near' | 'mid' | 'far';
const LEAVES = { near: [1.3, 0.92], mid: [0.4, 1.6], far: [0.12, 2.7] } as const; // their number, and their size

function grow(o: Grow, range: Range): BufferGeometry {
  const far = range !== 'near';
  const rand = random(o.seed);
  const parts: BufferGeometry[] = [];
  const bark = o.bark ?? P.bark;
  const top = o.clear + (o.height - o.clear) * 0.72;
  const lean = (rand() - 0.5) * 0.3;
  const spine: V[] = [0, 0.3, 0.6, 1].map((t) => [lean * t * t + Math.sin(t * 5 + o.seed) * 0.05, t * top, (rand() - 0.5) * 0.1 * t]);
  // The foot of the trunk opens into roots.
  if (!far) parts.push(cyl(o.trunk * 1.02, o.trunk * 1.75, 0.16, 0, -0.02, 0, bark, 9));
  parts.push(tube(spine, o.trunk, o.trunk * 0.3, bark, far ? 5 : 9));
  // Clusters of leaves sit at the ends of the branches.
  const centre = new Vector3(lean * 0.6, o.clear + (o.height - o.clear) * 0.52, 0);
  const tips: { p: Vector3; r: number }[] = [];
  for (let i = 0; i < o.branches; i++) {
    const t = (i + 0.5) / o.branches;
    const a = i * 2.39996 + rand() * 0.6;
    const y0 = o.clear + (top - o.clear) * (0.05 + 0.85 * t);
    const up = -0.35 + 1.5 * t;
    const reach = o.spread * Math.sqrt(Math.max(0.08, 1 - (up / 1.35) ** 2)) * (0.78 + rand() * 0.34);
    const end = new Vector3(centre.x + Math.cos(a) * reach, centre.y + up * o.spread * o.tall * 0.72, centre.z + Math.sin(a) * reach);
    const base = new Vector3(lean * (y0 / top) ** 2, y0, 0);
    const mid = base.clone().lerp(end, 0.5).add(new Vector3(0, -0.06 * reach + rand() * 0.1, 0));
    if (!far || i % 2 === 0) parts.push(tube([base.toArray(), mid.toArray(), end.toArray()] as V[], o.trunk * 0.36, o.trunk * 0.07, bark, far ? 3 : 5));
    tips.push({ p: end, r: o.spread * (0.42 + rand() * 0.16) });
    if (!far)
      for (let k = 0; k < 2; k++) {
        // A twig from the middle of the branch.
        const twig = mid.clone().add(new Vector3((rand() - 0.5) * reach, 0.1 + rand() * 0.5 * o.tall * o.spread, (rand() - 0.5) * reach));
        parts.push(tube([mid.toArray(), twig.toArray()] as V[], o.trunk * 0.16, o.trunk * 0.04, bark, 4));
        tips.push({ p: twig, r: o.spread * 0.34 });
      }
  }
  tips.push({ p: centre.clone().add(new Vector3(0, o.spread * o.tall * 0.5, 0)), r: o.spread * 0.5 });
  const [many, large] = LEAVES[range];
  const [n, size] = [Math.round(o.leaf * many), o.size * large];
  // The heart: the shade inside the crown. A loose tree has a small one, and light still comes through it.
  const heart: Paint = { c: [0.86, 0.9, 0.8], tint: true, sway: 1, rough: 0.9, kind: 'leaf' };
  for (const tip of range === 'far' ? tips.filter((_, i) => i % 3 === 0) : tips.filter((_, i) => i % 3 !== 1)) parts.push(lump(tip.r * (o.loose ? 0.34 : 0.46), tip.p.x, tip.p.y, tip.p.z, heart, 0.8, range === 'near' ? 1 : 0, 0.5));
  parts.push(
    leaves(n, size, P.leafTint, (i, r) => {
      const tip = tips[i % tips.length];
      const a = r() * 6.283;
      const z = r() * 2 - 1;
      const s = Math.sqrt(1 - z * z);
      const k = tip.r * (0.45 + 0.55 * Math.cbrt(r())) * (1 - (o.loose ?? 0) * 0.25);
      const off = new Vector3(Math.cos(a) * s, z * 0.8, Math.sin(a) * s);
      const p = tip.p.clone().addScaledVector(off, k);
      const out = p.clone().sub(centre).multiply(new Vector3(1, 1 / o.tall, 1)).divideScalar(o.spread * 1.25);
      // Leaves hang a little and point away from the crown.
      const dir = off.clone().add(new Vector3((r() - 0.5) * 1.2, -0.35 - r() * 0.4, (r() - 0.5) * 1.2)).normalize();
      return { p, dir, out };
    }, o.seed, o.slim ?? 0.62)
  );
  return merge(parts);
}

/** A needle tree: whorls of drooping branches, each with rows of needles. */
function needles(seed: number, far: boolean, height: number, base: number, whorls: number, droop: number): BufferGeometry {
  const rand = random(seed);
  const parts: BufferGeometry[] = [cyl(0.02, 0.11, height, 0, 0, 0, P.bark, far ? 5 : 8)];
  const rows = far ? Math.ceil(whorls * 0.6) : whorls;
  const paint: Paint = { ...P.leafTint, sway: 0.4 };
  for (let w = 0; w < rows; w++) {
    const t = w / (rows - 1);
    const y = height * (0.12 + 0.86 * t);
    const r = base * (1 - t) ** 0.82 * (0.9 + rand() * 0.2) + 0.05;
    const n = far ? 9 : Math.max(5, Math.round(10 - 4 * t));
    for (let b = 0; b < n; b++) {
      const a = (b / n) * 6.283 + w * 1.1 + rand() * 0.25;
      const len = r * (0.82 + rand() * 0.3);
      const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
      const at = (s: number) => new Vector3(dir.x * len * s, y - droop * len * s * s * 0.62 + (s > 0.8 ? 0.04 * len : 0), dir.z * len * s);
      if (!far) parts.push(tube([at(0).toArray(), at(0.5).toArray(), at(1).toArray()] as V[], 0.016, 0.004, P.bark, 3));
      const count = far ? 3 : Math.max(5, Math.round(26 * len));
      parts.push(
        leaves(count, far ? 0.55 * Math.max(0.4, len) : 0.21, paint, (i, q) => {
          const s = 0.12 + 0.9 * ((i + q()) / count);
          const side = i % 2 ? 1 : -1;
          const p = at(Math.min(1, s));
          const d = dir.clone().multiplyScalar(0.75).add(new Vector3(-dir.z * side, -0.22 - q() * 0.2, dir.x * side).multiplyScalar(1 - s * 0.6)).normalize();
          return { p, dir: d, out: new Vector3(dir.x * (0.35 + s * 0.75), 0.55, dir.z * (0.35 + s * 0.75)) };
        }, seed + w * 31 + b, far ? 0.5 : 0.3)
      );
    }
  }
  return merge(parts);
}

function cypress(far: boolean) {
  const rand = random(5);
  const paint: Paint = { ...P.leafTint, sway: 0.4 };
  const n = far ? 110 : 900;
  return merge([
    cyl(0.03, 0.09, 1.2, 0, 0, 0, P.bark, 6),
    leaves(n, far ? 0.5 : 0.2, paint, (i) => {
      const t = Math.sqrt((i + 0.5) / n);
      const y = 0.18 + 3.4 * (1 - t);
      const r = 0.44 * Math.sin(Math.min(1, (3.75 - y) / 1.6) * 1.57) * Math.min(1, y / 0.5) * (0.9 + rand() * 0.2);
      const a = i * 2.39996;
      const d = new Vector3(Math.cos(a), 0, Math.sin(a));
      return { p: d.clone().multiplyScalar(r * (0.7 + 0.3 * rand())).setY(y), dir: d.clone().multiplyScalar(0.28).setY(1).normalize(), out: d.clone().setY(0.2) };
    }, 9, 0.36)
  ]);
}

function palm(far: boolean) {
  const rand = random(3);
  const parts: BufferGeometry[] = [];
  const top = new Vector3(0.3, 3.1, 0);
  const spine = (t: number): V => [0.3 * t * t, 3.1 * t, 0.05 * Math.sin(t * 4)];
  parts.push(tube([0, 0.25, 0.5, 0.75, 1].map(spine), 0.13, 0.085, P.bark, far ? 6 : 10));
  if (!far)
    // The rings that old fronds leave on the trunk.
    for (let i = 0; i < 22; i++) {
      const p = spine(i / 22);
      parts.push(cone(0.135 - 0.0016 * i, 0.1, 0, -0.05, 0, P.woodDark, 9).rotateX(Math.PI).translate(p[0], p[1] + 0.06, p[2]));
    }
  const fronds = far ? 11 : 19;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * 6.283 * 2.62;
    const rise = 0.85 - (f / fronds) * 1.15; // young fronds stand up, old ones hang
    const len = 1.55 + rand() * 0.3;
    const d = new Vector3(Math.cos(a), 0, Math.sin(a));
    const at = (s: number) => new Vector3(top.x + d.x * len * s * (1 - 0.12 * s), top.y + len * (rise * s - (0.75 + rise * 0.25) * s * s), top.z + d.z * len * s * (1 - 0.12 * s));
    parts.push(tube([0, 0.35, 0.7, 1].map((s) => at(s).toArray()), 0.022, 0.004, P.reed, 4));
    const n = far ? 14 : 54;
    parts.push(
      leaves(n, far ? 0.62 : 0.44, P.leafTint, (i, q) => {
        const s = 0.14 + 0.86 * ((i + 0.5) / n);
        const side = i % 2 ? 1 : -1;
        const dir = new Vector3(-d.z * side, -0.42 - 0.3 * s, d.x * side).addScaledVector(d, 0.55 + 0.6 * s).normalize();
        return { p: at(s), dir, out: new Vector3(d.x * 0.4 + (q() - 0.5) * 0.2, 0.9, d.z * 0.4) };
      }, 40 + f, far ? 0.3 : 0.12)
    );
  }
  for (let i = 0; i < (far ? 0 : 9); i++) parts.push(ball(0.05, top.x + Math.cos(i * 2.4) * 0.14, top.y - 0.14 - (i % 3) * 0.06, Math.sin(i * 2.4) * 0.14, P.orange, 1.2, 7));
  return merge(parts);
}

/** A tree from far away: its trunk, and a few solid lumps with the colours of the crown. */
function growLow(o: Grow): BufferGeometry {
  const crown: Paint = { ...P.leafTint, c: [0.88, 0.92, 0.8], sway: 0 };
  const y = o.clear + (o.height - o.clear) * 0.52;
  const r = o.spread * (o.loose ? 0.66 : 0.74);
  const high = o.spread * o.tall;
  return merge([
    tube([[0, 0, 0], [0, y, 0]], o.trunk * 1.2, o.trunk * 0.6, o.bark ?? P.bark, 3),
    ...[0, 2.1, 4.2].map((a) => lump(r, Math.cos(a + o.seed) * o.spread * 0.42, y - high * 0.16, Math.sin(a + o.seed) * o.spread * 0.42, crown, 0.72 * Math.max(1, o.tall), 0, 0.7)),
    lump(r * 0.94, 0, y + high * 0.42, 0, crown, 0.78 * Math.max(1, o.tall), 0, 0.7)
  ]);
}
const pineLow = () => merge([tube([[0, 0, 0], [0, 1, 0]], 0.1, 0.07, P.bark, 3), ...[0, 1, 2, 3].map((i) => cone(0.98 - i * 0.24, 1.25, 0, 0.42 + i * 0.68, 0, { ...P.leafTint, c: [0.8 + i * 0.05, 0.84 + i * 0.05, 0.74 + i * 0.05], sway: 0 }, 6))]);

/** A low plant: leaves over a mound. */
const mound = (n: number, size: number, r: number, h: number, seed: number, paint: Paint = P.leafTint, slim = 0.55) =>
  leaves(n, size, paint, (i, q) => {
    const a = i * 2.39996;
    const t = Math.sqrt((i + 0.5) / n);
    const d = new Vector3(Math.cos(a) * t, Math.sqrt(1 - t * t), Math.sin(a) * t);
    const k = 0.62 + 0.38 * q();
    return { p: new Vector3(d.x * r * k, 0.04 + d.y * h * k, d.z * r * k), dir: d.clone().add(new Vector3((q() - 0.5) * 0.9, 0.25, (q() - 0.5) * 0.9)).normalize(), out: d };
  }, seed, slim);

const flower = (x: number, z: number, h: number, p: Paint, seed: number) =>
  merge([
    tube([[x, 0, z], [x + Math.sin(seed) * 0.03, h * 0.6, z + Math.cos(seed) * 0.02], [x + Math.sin(seed) * 0.05, h, z]], 0.006, 0.004, P.leaf, 3),
    leaves(9, 0.075, { ...p, sway: 1 }, (i) => ({ p: new Vector3(x + Math.sin(seed) * 0.05, h, z), dir: new Vector3(Math.cos(i * 0.698), 0.42, Math.sin(i * 0.698)).normalize(), out: new Vector3(0, 1, 0) }), seed + 3, 0.6),
    ball(0.018, x + Math.sin(seed) * 0.05, h + 0.012, z, P.petalYellow, 0.7, 6)
  ]);

const TREES: Record<'broadleaf' | 'round' | 'oak' | 'birch', Grow> = {
  broadleaf: { seed: 11, height: 3.1, clear: 0.95, trunk: 0.105, spread: 1.02, tall: 1.15, branches: 9, leaf: 1700, size: 0.2 },
  round: { seed: 23, height: 2.75, clear: 0.95, trunk: 0.08, spread: 0.82, tall: 1.05, branches: 8, leaf: 1300, size: 0.17 },
  oak: { seed: 37, height: 3.4, clear: 0.85, trunk: 0.18, spread: 1.55, tall: 0.78, branches: 12, leaf: 2500, size: 0.215, loose: 0.5 },
  birch: { seed: 41, height: 3.5, clear: 1.1, trunk: 0.062, spread: 0.66, tall: 1.85, branches: 10, leaf: 1200, size: 0.145, bark: P.barkPale, loose: 0.8 }
};

export const nature = {
  'tree.broadleaf': () => grow(TREES.broadleaf, 'near'),
  'tree.broadleaf.mid': () => grow(TREES.broadleaf, 'mid'),
  'tree.broadleaf.far': () => grow(TREES.broadleaf, 'far'),
  'tree.broadleaf.low': () => growLow(TREES.broadleaf),
  'tree.round': () => grow(TREES.round, 'near'),
  'tree.round.mid': () => grow(TREES.round, 'mid'),
  'tree.round.far': () => grow(TREES.round, 'far'),
  'tree.round.low': () => growLow(TREES.round),
  'tree.oak': () => grow(TREES.oak, 'near'),
  'tree.oak.mid': () => grow(TREES.oak, 'mid'),
  'tree.oak.far': () => grow(TREES.oak, 'far'),
  'tree.oak.low': () => growLow(TREES.oak),
  'tree.birch': () => grow(TREES.birch, 'near'),
  'tree.birch.mid': () => grow(TREES.birch, 'mid'),
  'tree.birch.far': () => grow(TREES.birch, 'far'),
  'tree.birch.low': () => growLow(TREES.birch),
  'tree.pine': () => needles(7, false, 3.7, 1.05, 15, 0.72),
  'tree.pine.far': () => needles(7, true, 3.7, 1.05, 15, 0.72),
  'tree.pine.low': pineLow,
  'tree.cypress': () => cypress(false),
  'tree.cypress.far': () => cypress(true),
  'tree.cypress.low': () => merge([lump(0.42, 0, 1.75, 0, { ...P.leafTint, c: [0.82, 0.86, 0.76], sway: 0 }, 4, 0, 0.7)]),
  'tree.palm': () => palm(false),
  'tree.palm.far': () => palm(true),
  bush: () => merge([lump(0.36, 0, 0.28, 0, { ...P.leafDark, sway: 0.4 }, 0.85, 2, 0.4), mound(520, 0.13, 0.52, 0.56, 3), ...[0, 2.1, 4.2].map((a) => tube([[0, 0, 0], [Math.cos(a) * 0.2, 0.25, Math.sin(a) * 0.2]], 0.02, 0.008, P.bark, 4))]),
  'bush.far': () => mound(60, 0.32, 0.5, 0.5, 3),
  'bush.low': () => merge([lump(0.5, 0, 0.24, 0, { ...P.leafTint, c: [0.84, 0.88, 0.78], sway: 0 }, 0.8, 0, 0.7)]),
  hedge: () =>
    // A dense dark inside, so nobody sees through a clipped hedge.
    merge([block(1.86, 0.54, 0.34, 0, 0.03, 0, { ...P.leafDark, sway: 0, kind: 'concrete' }), leaves(1300, 0.1, P.leafTint, (i, q) => {
      // Clipped: leaves on five flat sides.
      const f = i % 5;
      const [u, v] = [q() - 0.5, q() - 0.5];
      const [p, n] =
        f < 2 ? [new Vector3(u * 2, 0.33 + v * 0.62, f ? 0.21 : -0.21), new Vector3(0, 0.2, f ? 1 : -1)]
        : f === 2 ? [new Vector3(u * 2, 0.64, v * 0.42), new Vector3(0, 1, 0)]
        : f === 3 && i % 10 === 3 ? [new Vector3(1, 0.33 + u * 0.62, v * 0.42), new Vector3(1, 0.2, 0)]
        : i % 10 === 4 ? [new Vector3(-1, 0.33 + u * 0.62, v * 0.42), new Vector3(-1, 0.2, 0)]
        : [new Vector3(u * 1.96, 0.62, v * 0.4), new Vector3(0, 1, 0)];
      return { p, dir: n.clone().multiplyScalar(0.4).add(new Vector3(q() - 0.5, q() * 0.7, q() - 0.5)).normalize(), out: n };
    }, 5, 0.6)]),
  flowerbed: () =>
    merge([
      ...[-1, 1].flatMap((s) => [block(1.96, 0.16, 0.08, 0, 0, s * 0.33, P.stone), block(0.08, 0.16, 0.6, s * 0.94, 0, 0, P.stone)]),
      block(1.8, 0.11, 0.6, 0, 0, 0, P.soil),
      ...Array.from({ length: 7 }, (_, i) => mound(16, 0.13, 0.13, 0.13, 60 + i, P.leaf).translate(-0.78 + i * 0.26, 0.1, i % 2 ? 0.1 : -0.1)),
      ...Array.from({ length: 24 }, (_, i) => flower(-0.84 + (i % 12) * 0.152, i < 12 ? -0.14 + (i % 3) * 0.05 : 0.12 + (i % 2) * 0.07, 0.24 + ((i * 7) % 5) * 0.025, [P.petalRed, P.petalYellow, P.pink, P.petalWhite][Math.floor(i / 3) % 4], i + 1))
    ]),
  flowers: () => merge([mound(20, 0.17, 0.12, 0.1, 80, P.grass, 0.18), ...Array.from({ length: 6 }, (_, i) => flower(Math.sin(i * 2.4) * 0.16, Math.cos(i * 2.4) * 0.16, 0.2 + (i % 3) * 0.05, [P.petalWhite, P.petalYellow][i % 2], i + 40))]),
  grass: () =>
    merge(Array.from({ length: 26 }, (_, i) => {
      const a = i * 2.39996;
      const r = 0.2 * Math.sqrt(i / 26);
      const h = 0.24 + ((i * 7) % 9) * 0.022;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      return leaves(1, h, { ...P.grass, sway: 1.6 }, () => ({ p: new Vector3(x, 0, z), dir: new Vector3(Math.cos(a) * 0.34, 1, Math.sin(a) * 0.34).normalize(), out: new Vector3(0, 1, 0) }), i + 1, 0.09);
    })),
  /** A mountain, one unit wide to each side: green at the foot, bare rock higher up, and snow on the top. */
  mountain: () => {
    const RINGS = 22;
    const ROUND = 56;
    // Ridges run down from the top and split on their way, and small rocks break the lines.
    const high = (x: number, z: number) => {
      const far = Math.min(1, Math.hypot(x, z));
      const a = Math.atan2(z, x);
      const ridge = Math.abs(Math.sin(a * 2.5 + 1 + far * 1.4)) * 0.5 + Math.abs(Math.sin(a * 6.5 + far * 3)) * 0.22 + Math.abs(Math.sin(a * 14 + far * 9)) * 0.1;
      const rough = 0.03 * Math.sin(x * 21 + z * 13) * Math.sin(z * 19 - x * 11);
      return (1 - far) ** 1.2 * (0.72 + ridge * Math.min(1, far * 2.4)) + rough * far * (1 - far) * 3;
    };
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const point = (r: number, k: number) => {
      const far = (r / RINGS) ** 0.85 * (1 + 0.08 * Math.sin((k / ROUND) * 6.283 * 3) * (r / RINGS));
      const a = ((k % ROUND) / ROUND) * 6.283185;
      const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
      const y = r === RINGS ? -0.03 : high(x, z);
      const e = 0.02;
      const n = new Vector3(high(x - e, z) - high(x + e, z), 2 * e, high(x, z - e) - high(x, z + e)).normalize();
      pos.push(x, y, z);
      nor.push(n.x, n.y, n.z);
      // Snow and grass lie where it is not steep.
      const wave = y + 0.05 * Math.sin(x * 23 + z * 17) + 0.16 * (n.y - 0.6);
      const mix = (p: number[], q: number[], t: number) => p.map((v, i) => v + (q[i] - v) * Math.min(1, Math.max(0, t)));
      const rock = mix([0.4, 0.38, 0.35], [0.56, 0.54, 0.51], n.y);
      col.push(...(wave > 0.4 ? mix(rock, [0.93, 0.95, 0.98], (wave - 0.46) * 9) : mix([0.27, 0.36, 0.17], rock, (wave - 0.16) * 7)));
    };
    for (let r = 0; r < RINGS; r++) for (let k = 0; k < ROUND; k++) for (const [i, j] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) point(r + i, k + j);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    const done = painted(g, { ...P.stone, rough: 0.95, kind: 'stone' });
    done.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    return done;
  },
  rock: () => merge([lump(0.5, 0, 0.16, 0, P.stone, 0.62, 3, 0.5), lump(0.24, 0.46, 0.07, 0.18, P.stoneDark, 0.6, 2, 0.5)]),
  reeds: () =>
    merge(Array.from({ length: 13 }, (_, i) => {
      const [x, z, h] = [Math.sin(i * 2.4) * 0.2, Math.cos(i * 2.4) * 0.2, 0.62 + (i % 4) * 0.11];
      const lean = Math.sin(i * 1.7) * 0.1;
      const stem = tube([[x, 0, z], [x + lean * 0.4, h * 0.6, z], [x + lean, h, z]], 0.011, 0.006, P.reed, 4);
      return i % 3 ? merge([stem, leaves(3, 0.42, { ...P.reed, sway: 1.4 }, (k) => ({ p: new Vector3(x, 0.1 + k * 0.1, z), dir: new Vector3(Math.sin(k * 2 + i) * 0.4, 1, Math.cos(k * 2 + i) * 0.4).normalize(), out: new Vector3(0, 1, 0) }), i + 9, 0.08)]) : merge([stem, cyl(0.024, 0.024, 0.15, x + lean, h - 0.04, z, P.woodDark, 7)]);
    }))
};
