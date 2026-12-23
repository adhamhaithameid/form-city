/**
 * What people really put on flat roofs. Each set fits a roof of 5 x 5 units (12.5 m) and stands on height 0, so the caller
 * scales it to the roof. None of them changes the height of a body or carries data (ADR-0008).
 * Each one follows a kind of roof that exists: the hospital helipad, the hotel pool, the New York water tanks, and so on.
 */
import { RingGeometry, Vector3, type BufferGeometry } from 'three';
import { P, ball, block, box, cone, cyl, dome, leaves, loft, lump, merge, painted, prism, ring, rod, tube, type Paint } from '../geo';

type G = BufferGeometry;
type V = [number, number, number];
const both = <T,>(f: (s: 1 | -1) => T[]): T[] => ([1, -1] as const).flatMap(f);
const many = <T,>(n: number, f: (i: number) => T | T[]): T[] => Array.from({ length: n }, (_, i) => f(i)).flat() as T[]; // flat() takes away the arrays that f may return
const TAU = Math.PI * 2;

const deckWood: Paint = { ...P.wood, c: [0.56, 0.42, 0.28] };
const felt: Paint = { ...P.concrete, c: [0.42, 0.42, 0.41] };
const galvanised: Paint = { ...P.steel, c: [0.68, 0.7, 0.71], rough: 0.5, metal: 0.65 };
const paintWhite: Paint = { ...P.white, rough: 0.7 };
const lawn: Paint = { ...P.grass, c: [0.27, 0.4, 0.15], sway: 0, kind: 'concrete' };

/** A flat ring on the roof: painted circles and tracks. */
const flat = (inner: number, outer: number, y: number, p: Paint, from = 0, sweep = TAU, seg = 48) => painted(new RingGeometry(inner, outer, seg, 1, from, sweep).rotateX(-Math.PI / 2).translate(0, y, 0), p);
/** The small house over the stairs that every flat roof has. Its door looks to +z before the turn. */
const stairs = (x: number, z: number, ry = 0, p: Paint = P.plaster): G =>
  merge([block(0.95, 0.92, 1.15, 0, 0, 0, p), box(1.05, 0.06, 1.25, 0, 0.95, 0, P.steelDark), box(0.42, 0.74, 0.03, 0.12, 0.38, 0.58, { ...P.steel, c: [0.42, 0.45, 0.48] }), ball(0.018, 0.27, 0.38, 0.61, P.chrome, 1, 8), box(0.14, 0.05, 0.08, 0.12, 0.82, 0.61, P.lamp), box(0.3, 0.2, 0.02, -0.28, 0.6, 0.58, P.steelDark)]).rotateY(ry).translate(x, 0, z);
/** A railing between two points, with posts. */
const rail = (a: V, b: V, p: Paint = P.steelDark, h = 0.42): G[] => {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(1, Math.round(len / 0.6));
  const at = (t: number, y: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + y, a[2] + (b[2] - a[2]) * t];
  return [...[h, h * 0.55].map((y) => tube([at(0, y), at(1, y)], 0.011, 0.011, p, 5)), ...many(n + 1, (i) => tube([at(i / n, 0), at(i / n, h)], 0.012, 0.012, p, 5))];
};
/** A slim edge for a terrace: steel posts, a wooden hand rail, and tight wires. */
const wireRail = (a: V, b: V): G[] => {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(1, Math.round(len / 0.78));
  const at = (t: number, y: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + y, a[2] + (b[2] - a[2]) * t];
  return [tube([at(0, 0.44), at(1, 0.44)], 0.02, 0.02, P.wood, 6), ...[0.09, 0.17, 0.25, 0.33].map((y) => tube([at(0, y), at(1, y)], 0.004, 0.004, P.steel, 3)), ...many(n + 1, (i) => tube([at(i / n, 0), at(i / n, 0.44)], 0.014, 0.014, P.steelDark, 5))];
};
/** A round shrub in a pot, or a tuft of any plant. */
const shrub = (x: number, y: number, z: number, r: number, n: number, seed: number, p: Paint = P.leaf, size = 0.09): G =>
  leaves(n, size, p, (i, q) => { const a = i * 2.4; const t = Math.sqrt((i + 0.5) / n); const d = new Vector3(Math.cos(a) * t, Math.sqrt(1 - t * t), Math.sin(a) * t); return { p: new Vector3(x + d.x * r, y + d.y * r * (0.7 + 0.3 * q()), z + d.z * r), dir: d.clone().add(new Vector3(q() - 0.5, 0.2, q() - 0.5)).normalize(), out: d }; }, seed);
const potted = (x: number, z: number, seed: number, r = 0.2): G[] => [cyl(r * 0.8, r * 0.62, 0.24, x, 0, z, P.stoneDark, 14), shrub(x, 0.24, z, r * 1.25, 90, seed)];
/** A sun bed with its back up. */
const lounger = (x: number, z: number, ry: number): G => merge([box(0.24, 0.03, 0.42, 0, 0.13, 0.1, P.cloth), box(0.24, 0.03, 0.3, 0, 0.2, -0.21, P.cloth, 0.6), ...both((s) => [box(0.02, 0.02, 0.66, s * 0.12, 0.1, 0, P.woodDark), ...[-0.25, 0.27].map((k) => box(0.02, 0.1, 0.02, s * 0.12, 0.05, k, P.woodDark))])]).rotateY(ry).translate(x, 0, z);
const parasol = (x: number, z: number, p: Paint = P.cloth): G => merge([cyl(0.014, 0.014, 0.92, 0, 0, 0, P.wood, 8), cyl(0.12, 0.13, 0.04, 0, 0, 0, P.stoneDark, 14), cone(0.5, 0.2, 0, 0.8, 0, p, 8), ball(0.02, 0, 1.01, 0, P.wood, 1, 8)]).translate(x, 0, z);
/** A cooling tower: a steel box with louvres and a big fan in a ring on top. */
const cooler = (x: number, z: number, w = 1): G => merge([block(w, 0.78, 0.9, 0, 0.14, 0, galvanised), ...both((s) => [box(0.06, 0.14, 0.9, s * (w / 2 - 0.08), 0.07, 0, P.steelDark), ...many(7, (i) => box(w * 0.86, 0.02, 0.03, 0, 0.26 + i * 0.075, s * 0.455, P.steelDark, s * 0.5))]), cyl(0.36, 0.38, 0.16, 0, 0.92, 0, P.steelDark, 24), ring(0.36, 0.014, 0, 1.08, 0, P.steel), ...many(5, (k) => box(0.3, 0.012, 0.11, 0.17, 0, 0, P.black, 0.4).rotateY((k / 5) * TAU).translate(0, 1.02, 0)), cyl(0.05, 0.05, 0.05, 0, 1.0, 0, P.steel, 10)]).translate(x, 0, z);
/** A square air duct along points, with a flange at each joint. */
const duct = (points: V[], w: number): G[] => points.slice(1).flatMap((b, i) => { const a = points[i]; const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const mid = a.map((v, k) => (v + b[k]) / 2) as V; const size: V = [Math.abs(b[0] - a[0]) || w, Math.abs(b[1] - a[1]) || w, Math.abs(b[2] - a[2]) || w]; const n = Math.max(1, Math.floor(len / 0.5)); return [box(size[0], size[1], size[2], ...mid, galvanised), ...many(n, (k) => { const t = (k + 0.5) / n; const q = a.map((v, j) => v + (b[j] - v) * t) as V; return box(size[0] > w ? 0.03 : w + 0.04, size[1] > w ? 0.03 : w + 0.04, size[2] > w ? 0.03 : w + 0.04, ...q, P.steel); })]; });
/** A mushroom vent. */
const vent = (x: number, z: number, h = 0.36): G[] => [cyl(0.06, 0.06, h, x, 0, z, galvanised, 12), cyl(0.05, 0.12, 0.07, x, h, z, galvanised, 14)];
const string = (a: V, b: V, n = 9): G[] => { const at = (t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.13, a[2] + (b[2] - a[2]) * t]; return [tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.004, 0.004, P.black, 4), ...many(n, (i) => ball(0.026, at((i + 0.5) / n)[0], at((i + 0.5) / n)[1] - 0.03, at((i + 0.5) / n)[2], P.lamp, 1.2, 6))]; };
const lattice = (x: number, z: number, h: number, w: number, top: number, paintOf: (i: number) => Paint): G[] => {
  const n = Math.round(h / 0.5);
  const half = (y: number) => (w + (top - w) * (y / h)) / 2;
  return many(n, (i) => {
    const [y0, y1] = [(i * h) / n, ((i + 1) * h) / n];
    const [a, b] = [half(y0), half(y1)];
    const p = paintOf(i);
    return many(4, (k) => {
      const c = (s: number, r: number, y: number): V => { const [ux, uz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][s % 4]; return [x + ux * r, y, z + uz * r]; };
      return [tube([c(k, a, y0), c(k, b, y1)], 0.018, 0.018, p, 5), tube([c(k, a, y0), c(k + 1, b, y1)], 0.009, 0.009, p, 4), tube([c(k, b, y1), c(k + 1, b, y1)], 0.009, 0.009, p, 4)];
    });
  });
};
const cedarTank = (x: number, z: number, s = 1): G => merge([
  ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => tube([[a * 0.42, 0, b * 0.42], [a * 0.36, 0.85, b * 0.36]], 0.03, 0.03, P.steelDark, 6)),
  ...both((k) => [tube([[-0.42, 0.05, k * 0.42], [0.37, 0.8, k * 0.37]], 0.011, 0.011, P.steelDark, 4), tube([[k * 0.42, 0.05, -0.42], [k * 0.37, 0.8, 0.37]], 0.011, 0.011, P.steelDark, 4), box(0.9, 0.05, 0.05, 0, 0.85, k * 0.3, P.steelDark)]),
  cyl(0.53, 0.53, 0.04, 0, 0.87, 0, P.woodDark, 24), ...many(26, (i) => box(0.128, 0.98, 0.03, Math.cos((i / 26) * TAU) * 0.5, 1.4, Math.sin((i / 26) * TAU) * 0.5, i % 5 ? P.wood : P.woodDark, 0, -(i / 26) * TAU + 1.571)),
  ...[1.0, 1.14, 1.3, 1.5, 1.74].map((y) => ring(0.52, 0.009, 0, y, 0, P.steelDark)), cone(0.6, 0.36, 0, 1.88, 0, P.woodDark, 24), ball(0.035, 0, 2.25, 0, P.steelDark, 1, 8),
  tube([[0, 0.87, 0], [0, 0, 0]], 0.045, 0.045, P.steel, 8), ...both((k) => [tube([[0.6, 0, k * 0.09], [0.54, 1.9, k * 0.09]], 0.008, 0.008, P.steelDark, 4)]), ...many(9, (i) => box(0.012, 0.012, 0.18, 0.6 - i * 0.007, 0.15 + i * 0.2, 0, P.steelDark))
]).scale(s, s, s).translate(x, 0, z);
const panels = (z: number, n: number): G[] => { const w = (n * 0.72) / 2; return [box(w * 2, 0.02, 0.82, 0, 0.36, z, P.steel, 0.42), ...many(n, (i) => { const x = -w + 0.36 + i * 0.72; return [box(0.69, 0.02, 0.79, x, 0.376, z + 0.006, P.solar, 0.42), ...[-0.17, 0, 0.17].map((k) => box(0.004, 0.004, 0.78, x + k, 0.388, z + 0.01, P.steel, 0.42)), ...[-0.26, 0, 0.26].map((k) => box(0.68, 0.004, 0.005, x, 0.387 - k * 0.41, z + 0.01 + k * 0.91, P.steel, 0.42))]; }), ...many(n + 1, (i) => { const x = -w + i * 0.72; return [tube([[x, 0, z - 0.3], [x, 0.5, z - 0.3]], 0.014, 0.014, P.steel, 5), tube([[x, 0, z + 0.32], [x, 0.21, z + 0.32]], 0.014, 0.014, P.steel, 5), box(0.12, 0.05, 0.9, x, 0.025, z, P.concrete)]; })]; };
/** A roof tree in a big square planter. */
const boxTree = (x: number, z: number, seed: number, r = 0.42): G[] => [block(0.5, 0.26, 0.5, x, 0, z, P.woodDark), box(0.44, 0.02, 0.44, x, 0.265, z, P.soil), tube([[x, 0.25, z], [x + 0.03, 0.6, z], [x, 0.95, z + 0.02]], 0.03, 0.018, P.bark, 7), lump(r * 0.72, x, 1.08, z, { ...P.leafDark, sway: 0 }, 0.8, 2, 0.3), shrub(x, 0.86, z, r, 420, seed, P.leaf, 0.17)];

export const rooftops = {
  /** Hospital or tower helipad: a round deck on a steel frame, the white H, a yellow ring, lights at the edge, and a safety net. */
  'top.helipad': () => {
    const y = 0.72;
    return merge([
      ...many(8, (i) => { const a = (i / 8) * TAU + 0.39; return [tube([[Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, y - 0.05, Math.sin(a) * 1.5]], 0.05, 0.05, P.steelDark, 8), tube([[Math.cos(a) * 1.5, 0.05, Math.sin(a) * 1.5], [Math.cos(a + TAU / 8) * 1.5, y - 0.06, Math.sin(a + TAU / 8) * 1.5]], 0.018, 0.018, P.steelDark, 5)]; }),
      cyl(2.0, 1.92, 0.1, 0, y - 0.1, 0, galvanised, 48), cyl(1.96, 1.96, 0.012, 0, y, 0, { ...P.concrete, c: [0.27, 0.29, 0.3] }, 48),
      flat(1.78, 1.88, y + 0.016, paintWhite), flat(1.22, 1.34, y + 0.016, { ...P.yellow, rough: 0.7 }),
      ...both((s) => [box(0.19, 0.008, 1.36, s * 0.4, y + 0.018, 0, paintWhite)]), box(0.64, 0.008, 0.19, 0, y + 0.018, 0, paintWhite),
      // The net round the edge, a little lower than the deck.
      ring(2.32, 0.02, 0, y - 0.02, 0, P.steelDark), ...many(24, (i) => { const a = (i / 24) * TAU; return tube([[Math.cos(a) * 1.96, y - 0.08, Math.sin(a) * 1.96], [Math.cos(a) * 2.32, y - 0.02, Math.sin(a) * 2.32]], 0.013, 0.013, P.steelDark, 4); }), ...[2.08, 2.2].map((r) => ring(r, 0.007, 0, y - 0.05, 0, P.steelDark)),
      ...many(16, (i) => { const a = (i / 16) * TAU; return ball(0.035, Math.cos(a) * 1.92, y + 0.012, Math.sin(a) * 1.92, i % 2 ? { ...P.lampCool, c: [0.45, 1, 0.6] } : P.lampCool, 0.8, 8); }),
      // Stairs up, the wind sock, and a foam gun.
      ...many(5, (i) => box(0.46, 0.03, 0.15, 1.95, 0.12 + i * 0.13, 1.95 - i * 0.14, P.steel)), ...both((s) => [tube([[1.95 + s * 0.23, 0.05, 2.05], [1.95 + s * 0.23, 0.7, 1.35]], 0.018, 0.018, P.steelDark, 5), tube([[1.95 + s * 0.23, 0.5, 2.05], [1.95 + s * 0.23, 1.12, 1.35]], 0.012, 0.012, P.yellow, 5)]),
      tube([[-2.1, 0, -2.1], [-2.1, 2.1, -2.1]], 0.024, 0.016, P.white, 8), ...many(5, (i) => loft([{ at: i * 0.17, w: 0.1 - i * 0.012, lo: -0.1 + i * 0.012, hi: 0.1 - i * 0.012 }, { at: (i + 1) * 0.17, w: 0.088 - i * 0.012, lo: -0.088 + i * 0.012, hi: 0.088 - i * 0.012 }], 'z', { ...(i % 2 ? P.cloth : { ...P.orange, kind: 'fabric' as const }) }, 12).rotateX(0.22).translate(-2.1, 1.98 - i * 0.004, -2.05)), ball(0.04, -2.1, 2.14, -2.1, P.beacon, 1, 8),
      block(0.3, 0.42, 0.24, -1.95, 0, 1.95, P.red), stairs(2.0, -1.8, -Math.PI / 2, P.concrete).scale(0.72, 0.72, 0.72).translate(0.45, 0, -0.45)
    ]);
  },
  /** Hotel pool: blue water to a glass edge, wooden deck, sun beds, parasols, and a shower. */
  'top.pool': () => merge([
    box(4.7, 0.1, 4.7, 0, 0.05, 0, deckWood), ...many(23, (i) => box(0.012, 0.006, 4.7, -2.25 + i * 0.205, 0.102, 0, P.woodDark)),
    block(3.1, 0.34, 1.72, -0.55, 0.08, 1.2, { ...P.stone, c: [0.82, 0.8, 0.75] }), box(2.86, 0.02, 1.5, -0.55, 0.425, 1.2, { c: [0.1, 0.52, 0.63], rough: 0.04, metal: 0.15, glow: 0.35 }), ...[-0.5, 0, 0.5].map((k) => box(2.7, 0.004, 0.035, -0.55, 0.438, 1.2 + k * 0.9, { c: [0.05, 0.32, 0.45], rough: 0.05 })),
    ...both((s) => [tube([[0.86, 0.3, 1.2 + s * 0.12], [0.86, 0.62, 1.2 + s * 0.12], [0.7, 0.64, 1.2 + s * 0.12], [0.66, 0.4, 1.2 + s * 0.12]], 0.013, 0.013, P.chrome, 7)]),
    ...[-1.75, -1.15, -0.4, 0.2].map((x) => lounger(x, -0.15, 0).translate(0, 0.1, 0)), parasol(-1.45, -0.3).translate(0, 0.1, 0), parasol(-0.1, -0.3).translate(0, 0.1, 0),
    // The bar with a palm roof, and palms in pots.
    block(1.5, 0.42, 0.4, -1.3, 0.1, -1.55, P.woodDark), box(1.6, 0.04, 0.5, -1.3, 0.54, -1.55, P.stone), ...[[-2.0, -1.9], [-0.6, -1.9], [-2.0, -1.2], [-0.6, -1.2]].map(([x, z]) => tube([[x, 0.1, z], [x, 1.1, z]], 0.026, 0.026, P.wood, 7)), prism(1.9, 1.2, 0.5, 0.1, 0.42, -1.3, 1.08, -1.55, 0, { ...P.reed, c: [0.5, 0.4, 0.22], sway: 0 }), ...many(6, (i) => cyl(0.02, 0.016, 0.11, -1.85 + i * 0.2, 0.56, -1.6, [P.glass, P.red, P.green, P.orange][i % 4], 7)),
    ...[[2.05, -0.6], [2.05, 0.7], [0.35, -2.0]].flatMap(([x, z], n) => [cyl(0.2, 0.15, 0.3, x, 0.1, z, P.stoneDark, 14), tube([[x, 0.35, z], [x + 0.05, 0.8, z], [x + 0.02, 1.25, z]], 0.035, 0.022, P.bark, 7), leaves(130, 0.42, { ...P.leaf, c: [0.24, 0.42, 0.16] }, (i, q) => { const a = i * 2.4; const d = new Vector3(Math.cos(a), 0.55 - (i % 5) * 0.28, Math.sin(a)).normalize(); return { p: new Vector3(x + 0.02 + Math.cos(a) * 0.06, 1.25 + q() * 0.06, z + Math.sin(a) * 0.06), dir: d, out: d }; }, 11 + n, 0.14)]),
    stairs(1.65, -1.65, 0, P.plaster).translate(0, 0.08, 0), ...wireRail([-2.32, 0.1, 2.32], [2.32, 0.1, 2.32]), ...wireRail([-2.32, 0.1, -2.32], [-2.32, 0.1, 2.32]), ...wireRail([2.32, 0.1, -2.32], [2.32, 0.1, 2.32]), tube([[1.45, 0.1, 2.0], [1.45, 1.0, 2.0], [1.45, 1.06, 1.85]], 0.014, 0.014, P.chrome, 7), rod(0.05, 0.02, 1.45, 1.05, 1.83, 'z', P.chrome, 10)
  ]),
  /** Roof bar: a pergola with climbing plants, tables, sofas, and strings of lamps. */
  'top.bar': () => merge([
    box(4.7, 0.08, 4.7, 0, 0.04, 0, deckWood), ...many(23, (i) => box(4.7, 0.006, 0.012, 0, 0.082, -2.25 + i * 0.205, P.woodDark)),
    ...[-2.0, -0.2].flatMap((x) => [-1.9, 0.1].map((z) => block(0.09, 1.18, 0.09, x, 0.08, z, P.woodDark))), ...[-1.9, 0.1].map((z) => box(2.1, 0.08, 0.07, -1.1, 1.28, z, P.woodDark)), ...many(9, (i) => box(0.05, 0.07, 2.4, -2.05 + i * 0.238, 1.35, -0.9, P.wood)),
    leaves(420, 0.12, P.leaf, (i, q) => ({ p: new Vector3(-2.1 + q() * 2.0, 1.39 + q() * 0.07 - (i % 9 === 0 ? q() * 0.5 : 0), -2.0 + q() * 0.9), dir: new Vector3(q() - 0.5, q() - 0.3, q() - 0.5).normalize(), out: new Vector3(0, 1, 0) }), 5),
    // Sofas round a low table under the pergola.
    block(1.5, 0.16, 0.42, -1.1, 0.08, -1.6, { ...P.cloth, c: [0.72, 0.69, 0.62] }), box(1.5, 0.24, 0.1, -1.1, 0.32, -1.78, { ...P.cloth, c: [0.66, 0.63, 0.56] }), block(0.42, 0.16, 0.95, -1.8, 0.08, -0.85, { ...P.cloth, c: [0.72, 0.69, 0.62] }), block(0.6, 0.14, 0.4, -1.0, 0.08, -0.85, P.woodDark), ...[P.red, P.tintCloth, P.petalYellow].map((p, i) => box(0.18, 0.16, 0.06, -1.55 + i * 0.42, 0.33, -1.68, { ...p, sway: 0, kind: 'fabric' }, -0.25)),
    // The counter, with stools and bottles.
    block(1.9, 0.44, 0.42, 1.15, 0.08, -1.55, { ...P.wood, c: [0.36, 0.24, 0.16] }), box(2.0, 0.04, 0.52, 1.15, 0.54, -1.55, P.stone), block(1.9, 0.9, 0.16, 1.15, 0.08, -2.15, P.woodDark), ...many(11, (i) => cyl(0.022, 0.024, 0.13, 0.35 + i * 0.16, 0.99, -2.15, [P.green, P.orange, P.glass, P.red][i % 4], 7)), ...many(4, (i) => [cyl(0.08, 0.08, 0.025, 0.5 + i * 0.44, 0.38, -1.12, P.wood, 12), tube([[0.5 + i * 0.44, 0.08, -1.12], [0.5 + i * 0.44, 0.38, -1.12]], 0.014, 0.014, P.steelDark, 6), cyl(0.07, 0.08, 0.02, 0.5 + i * 0.44, 0.08, -1.12, P.steelDark, 10)]),
    ...[[0.75, 0.45], [1.75, 0.75], [0.85, 1.6], [-0.7, 1.55], [-1.75, 1.3]].flatMap(([x, z], n) => [cyl(0.22, 0.22, 0.02, x, 0.38, z, P.wood, 16), cyl(0.018, 0.018, 0.3, x, 0.08, z, P.steelDark, 8), cyl(0.11, 0.12, 0.02, x, 0.08, z, P.steelDark, 12), ball(0.03, x, 0.42, z, P.lamp, 1.2, 8), ...[0, 2.09, 4.19].map((a) => [block(0.15, 0.02, 0.15, x + Math.cos(a + n) * 0.36, 0.25, z + Math.sin(a + n) * 0.36, P.steelDark), tube([[x + Math.cos(a + n) * 0.36, 0.08, z + Math.sin(a + n) * 0.36], [x + Math.cos(a + n) * 0.36, 0.25, z + Math.sin(a + n) * 0.36]], 0.012, 0.012, P.steelDark, 5)]).flat()]),
    ...[[-2.2, 2.2], [2.2, 2.2], [2.2, -0.6]].map(([x, z]) => tube([[x, 0.08, z], [x, 1.45, z]], 0.02, 0.016, P.steelDark, 7)), ...string([-2.0, 1.4, 0.1], [-2.2, 1.45, 2.2]), ...string([-0.2, 1.4, 0.1], [2.2, 1.45, 2.2]), ...string([-2.2, 1.45, 2.2], [2.2, 1.45, 2.2], 13), ...string([-0.2, 1.4, 0.1], [2.2, 1.45, -0.6]),
    ...potted(2.1, 1.6, 31), ...potted(-2.15, 0.6, 32), ...potted(0.1, 2.1, 33), ...wireRail([-2.32, 0.08, 2.32], [2.32, 0.08, 2.32]), ...wireRail([2.32, 0.08, -2.3], [2.32, 0.08, 2.32])
  ]),
  /** City farm: rows of vegetables in raised beds and a greenhouse, as on the roofs of Brooklyn. */
  'top.farm': () => merge([
    ...many(5, (i) => { const x = -2.0 + i * 0.62; const crop = [P.leaf, { ...P.leaf, c: [0.38, 0.5, 0.2] as V }, P.leafDark, { ...P.leaf, c: [0.42, 0.16, 0.22] as V }, P.leaf][i]; return [block(0.44, 0.17, 4.2, x, 0, 0, P.wood), box(0.38, 0.02, 4.12, x, 0.175, 0, P.soil), leaves(330, 0.12, crop, (k, q) => { const row = Math.floor(k / 11); const a = k * 2.4; const d = new Vector3(Math.cos(a) * 0.8, 0.75, Math.sin(a) * 0.8).normalize(); return { p: new Vector3(x + (row % 2 ? 0.09 : -0.09), 0.18, -1.98 + row * 0.136 + q() * 0.02), dir: d, out: d }; }, 20 + i, 0.4)]; }),
    ...many(9, (i) => ball(0.035, -2.0 + (i % 2) * 0.05, 0.27, -1.8 + i * 0.44, [P.red, P.orange][i % 2], 1, 7)),
    // The greenhouse.
    block(1.3, 0.1, 2.3, 1.6, 0, -0.95, P.concrete), ...both((s) => [box(0.015, 0.75, 2.2, 1.6 + s * 0.6, 0.48, -0.95, P.glass), box(1.2, 0.75, 0.015, 1.6, 0.48, -0.95 + s * 1.1, P.glass), box(0.73, 0.015, 2.24, 1.6 + s * 0.3, 1.04, -0.95, P.glass, 0, 0, s * -0.6)]), ...many(6, (i) => both((s) => [box(0.03, 0.78, 0.03, 1.6 + s * 0.6, 0.48, -2.05 + i * 0.44, P.white), box(0.74, 0.03, 0.03, 1.6 + s * 0.3, 1.05, -2.05 + i * 0.44, P.white, 0, 0, s * -0.6)])).flat(), box(0.04, 0.04, 2.3, 1.6, 1.26, -0.95, P.white), box(0.42, 0.68, 0.03, 1.6, 0.44, 0.17, P.glassLit), box(0.44, 0.03, 0.035, 1.6, 0.78, 0.18, P.white), ...[1.25, 1.95].map((x, n) => shrub(x, 0.3, -0.95, 0.24, 200, 40 + n).scale(1, 1, 1)),
    // Rain barrels, compost, and tools.
    ...[1.2, 1.62].map((x) => [cyl(0.17, 0.17, 0.46, x, 0, 1.85, P.blue, 16), ring(0.172, 0.008, x, 0.15, 1.85, P.black), ring(0.172, 0.008, x, 0.32, 1.85, P.black)]).flat(), block(0.5, 0.34, 0.5, 2.05, 0, 1.0, P.woodDark), box(0.42, 0.04, 0.42, 2.05, 0.34, 1.0, P.soil), stairs(1.85, 1.6, 0, P.brick).scale(0.8, 0.8, 0.8).translate(0.4, 0, 0.35),
    ...both((s) => [block(0.26, 0.24, 0.24, 1.15 + (s + 1) * 0.17, 0, 1.05, [P.white, P.petalYellow][(s + 1) / 2]), box(0.3, 0.03, 0.28, 1.15 + (s + 1) * 0.17, 0.25, 1.05, P.steel)])
  ]),
  /** Solar power: rows of panels toward the sun, with the cables and the inverter. */
  'top.solar': () => merge([...[1.75, 0.65, -0.45].flatMap((z) => panels(z, 6)), ...panels(-1.55, 4).map((g) => g.translate(-0.72, 0, 0)), stairs(1.72, -1.65), block(0.24, 0.5, 0.14, 1.02, 0, -2.1, P.white), ...both((s) => [tube([[s * 2.28, 0.04, -2.1], [s * 2.28, 0.04, 1.1]], 0.02, 0.02, P.black, 5)]), ...vent(-2.1, -2.15)]),
  /** The plant deck of an office: cooling towers, a chiller, ducts, and pipes behind a screen. */
  'top.plant': () => merge([
    cooler(-1.45, -1.55), cooler(-0.3, -1.55), cooler(0.85, -1.55), ...duct([[-1.9, 0.5, 0.05], [0.9, 0.5, 0.05], [0.9, 0.5, 1.2]], 0.4), ...duct([[-1.9, 0.5, 0.05], [-1.9, 0, 0.05]], 0.4), ...duct([[-0.6, 0.5, 0.05], [-0.6, 0.5, 0.9], [-0.6, 0, 0.9]], 0.3),
    block(1.9, 0.62, 0.85, -1.2, 0.1, 1.55, { ...P.white, metal: 0.3, kind: 'metal' }), ...many(12, (i) => box(0.03, 0.5, 0.02, -2.05 + i * 0.155, 0.42, 1.985, P.steelDark)), ...[-1.75, -1.2, -0.65].map((x) => [cyl(0.21, 0.22, 0.09, x, 0.72, 1.55, P.steelDark, 20), ...[0, 1.05, 2.09].map((a) => box(0.4, 0.008, 0.05, x, 0.8, 1.55, P.black, 0, a))]).flat(),
    ...[[-1.55, P.green], [-1.35, P.blue]].map(([z, p], i) => tube([[-2.2, 0.2 + i * 0.1, (z as number) + 0.6], [1.5, 0.2 + i * 0.1, (z as number) + 0.6], [1.5, 0.2 + i * 0.1, 1.0]], 0.035, 0.035, p as Paint, 8)), stairs(1.75, 1.5, 0, P.concrete).scale(0.85, 0.85, 0.85).translate(0.25, 0, 0.1), ...vent(0.35, 1.9, 0.5), ...vent(0.6, 1.9, 0.42),
    ...both((s) => many(20, (i) => box(0.09, 0.95, 0.02, s > 0 ? -2.25 + i * 0.236 : 2.3, 0.55, s > 0 ? -2.3 : -2.25 + i * 0.15, P.tintMetal, 0, s > 0 ? 0.5 : 1.1))), box(4.7, 0.05, 0.05, 0, 1.02, -2.3, P.steelDark)
  ]),
  /** A sport court with a cage, hoops, and painted lines. */
  'top.court': () => {
    const line = (w: number, d: number, x: number, z: number) => box(w, 0.006, d, x, 0.062, z, paintWhite);
    return merge([
      box(4.7, 0.04, 4.7, 0, 0.02, 0, { ...P.concrete, c: [0.16, 0.36, 0.3], rough: 0.8 }), box(2.7, 0.01, 4.3, 0, 0.052, 0, { ...P.concrete, c: [0.2, 0.34, 0.55], rough: 0.75 }),
      ...both((s) => [line(0.045, 4.3, s * 1.33, 0), line(2.7, 0.045, 0, s * 2.13), box(0.9, 0.008, 1.05, 0, 0.058, s * 1.6, { ...P.concrete, c: [0.68, 0.3, 0.2] }), line(0.9, 0.035, 0, s * 1.08), line(0.035, 1.05, 0.44, s * 1.6), line(0.035, 1.05, -0.44, s * 1.6), flat(0.42, 0.455, 0.064, paintWhite, s > 0 ? 0 : Math.PI, Math.PI, 24).translate(0, 0, s * 1.08), flat(1.18, 1.215, 0.064, paintWhite, s > 0 ? 0 : Math.PI, Math.PI, 32).translate(0, 0, s * 1.75),
        // The hoop: pole, board, ring, and net.
        tube([[0, 0, s * 2.28], [0, 1.15, s * 2.28], [0, 1.3, s * 2.05]], 0.04, 0.03, P.steelDark, 8), box(0.74, 0.46, 0.025, 0, 1.36, s * 2.02, P.white), box(0.24, 0.02, 0.03, 0, 1.28, s * 2.0, P.red), box(0.02, 0.18, 0.03, 0.12, 1.37, s * 2.0, P.red), box(0.02, 0.18, 0.03, -0.12, 1.37, s * 2.0, P.red), box(0.24, 0.02, 0.03, 0, 1.46, s * 2.0, P.red), ring(0.1, 0.009, 0, 1.22, s * 1.88, P.orange), ...many(8, (i) => tube([[Math.cos((i / 8) * TAU) * 0.1, 1.21, s * 1.88 + Math.sin((i / 8) * TAU) * 0.1], [Math.cos((i / 8) * TAU + 0.4) * 0.065, 1.06, s * 1.88 + Math.sin((i / 8) * TAU + 0.4) * 0.065]], 0.003, 0.003, P.white, 3))]),
      line(2.7, 0.045, 0, 0), flat(0.42, 0.455, 0.064, paintWhite), ball(0.055, 0.55, 0.115, 0.7, P.orange, 1, 14),
      // The cage.
      ...both((s) => [...many(6, (i) => [tube([[s * 2.3, 0, -2.3 + i * 0.92], [s * 2.3, 1.5, -2.3 + i * 0.92]], 0.016, 0.016, P.green, 5), tube([[-2.3 + i * 0.92, 0, s * 2.3], [-2.3 + i * 0.92, 1.5, s * 2.3]], 0.016, 0.016, P.green, 5)]), ...[0.05, 0.75, 1.5].map((y) => [tube([[s * 2.3, y, -2.3], [s * 2.3, y, 2.3]], 0.01, 0.01, P.green, 4), tube([[-2.3, y, s * 2.3], [2.3, y, s * 2.3]], 0.01, 0.01, P.green, 4)]).flat(), ...many(30, (i) => [box(0.004, 1.45, 0.004, s * 2.3, 0.76, -2.25 + i * 0.155, P.green), box(0.004, 1.45, 0.004, -2.25 + i * 0.155, 0.76, s * 2.3, P.green)])]),
      ...both((s) => [box(0.5, 0.04, 0.14, s * 1.9, 0.18, -0.6, P.wood), box(0.04, 0.14, 0.1, s * 1.9, 0.1, -0.6, P.steelDark)])
    ]);
  },
  /** A lit billboard on a steel frame: a sunset over the sea. It has no text and no number, so it cannot look like data. */
  'top.billboard': () => {
    const sky: V[] = [[0.98, 0.78, 0.42], [0.96, 0.58, 0.34], [0.86, 0.4, 0.38], [0.58, 0.3, 0.46], [0.3, 0.26, 0.5], [0.16, 0.18, 0.4]];
    return merge([
      ...[-1.8, -0.6, 0.6, 1.8].flatMap((x) => [tube([[x, 0, 0.9], [x, 2.75, 0.9]], 0.04, 0.035, P.steelDark, 6), tube([[x, 0, -0.5], [x, 2.3, 0.84]], 0.028, 0.028, P.steelDark, 6), tube([[x, 0.75, -0.06], [x, 0.75, 0.9]], 0.018, 0.018, P.steelDark, 5)]), ...both((s) => [tube([[s * 1.8, 0.1, 0.9], [s * 0.6, 0.72, 0.9]], 0.014, 0.014, P.steelDark, 4), tube([[s * 0.6, 0.1, 0.9], [s * 1.8, 0.72, 0.9]], 0.014, 0.014, P.steelDark, 4)]),
      box(4.3, 1.98, 0.08, 0, 1.78, 0.97, P.steelDark), ...sky.map((c, i) => box(4.14, 0.24, 0.02, 0, 1.36 + i * 0.235, 1.02, { c, rough: 0.6, glow: 0.8 })), box(4.14, 0.42, 0.02, 0, 1.03, 1.02, { c: [0.12, 0.3, 0.46], rough: 0.6, glow: 0.6 }), rod(0.3, 0.012, 0.7, 1.45, 1.028, 'z', { c: [1, 0.93, 0.7], rough: 0.6, glow: 1.2 }, 28), box(4.14, 0.42, 0.012, 0, 1.03, 1.036, { c: [0.12, 0.3, 0.46], rough: 0.6, glow: 0.6 }), ...many(4, (i) => box(0.62 - i * 0.12, 0.022, 0.012, 0.7, 1.16 - i * 0.075, 1.045, { c: [1, 0.8, 0.5], rough: 0.6, glow: 0.9 })),
      prism(1.7, 0.012, 0.05, 0.012, 0.5, -1.15, 1.23, 1.046, 0, { c: [0.16, 0.2, 0.36], rough: 0.6, glow: 0.4 }), prism(1.2, 0.012, 0.05, 0.012, 0.34, -0.45, 1.23, 1.05, 0, { c: [0.2, 0.22, 0.4], rough: 0.6, glow: 0.4 }),
      ...both((s) => [box(4.3, 0.06, 0.13, 0, 1.78 + s * 1.0, 1.0, P.steel), box(0.06, 2.04, 0.13, s * 2.14, 1.78, 1.0, P.steel)]), box(4.3, 0.03, 0.34, 0, 0.68, 1.12, P.steel), ...rail([-2.14, 0.68, 1.28], [2.14, 0.68, 1.28], P.steelDark, 0.3), ...[-1.5, -0.5, 0.5, 1.5].map((x) => [tube([[x, 2.8, 1.0], [x, 2.98, 1.2], [x, 2.96, 1.42]], 0.014, 0.014, P.steelDark, 5), box(0.26, 0.05, 0.12, x, 2.93, 1.45, P.steelDark, 0.6), box(0.22, 0.012, 0.09, x, 2.905, 1.44, P.lampCool, 0.6)]).flat(),
      stairs(1.5, -1.5), ...vent(-1.6, -1.6), ...vent(-1.2, -1.75, 0.5)
    ]);
  },
  /** A phone mast: a red and white lattice with panel antennas, two dishes, and the cabinets. */
  'top.mast': () => merge([
    ...lattice(0, -0.3, 4.6, 0.72, 0.34, (i) => (Math.floor(i / 2) % 2 ? P.white : P.red)), tube([[0, 4.6, -0.3], [0, 5.5, -0.3]], 0.02, 0.008, P.steel, 7), ball(0.05, 0, 4.72, -0.3, P.beacon, 1, 10), ball(0.028, 0, 5.5, -0.3, P.beacon, 1, 8),
    ...[3.0, 4.1].flatMap((y) => many(3, (i) => { const a = (i / 3) * TAU + y; const [c, s] = [Math.cos(a), Math.sin(a)]; return [tube([[0, y, -0.3], [c * 0.5, y, -0.3 + s * 0.5]], 0.014, 0.014, P.steelDark, 5), box(0.13, 0.68, 0.06, c * 0.55, y, -0.3 + s * 0.55, paintWhite, 0.06, Math.PI / 2 - a), box(0.06, 0.12, 0.08, c * 0.44, y - 0.1, -0.3 + s * 0.44, P.steelDark, 0, -a)]; })),
    ...both((s) => [rod(0.24, 0.12, s * 0.34, 2.2, -0.3 + 0.2, 'z', paintWhite, 22), rod(0.22, 0.02, s * 0.34, 2.2, -0.03, 'z', { ...P.steel, c: [0.8, 0.8, 0.78] }, 22), tube([[0, 2.2, -0.3], [s * 0.34, 2.2, -0.2]], 0.02, 0.02, P.steelDark, 6)]),
    ...[-1.6, -1.1, -0.6].map((x) => [block(0.42, 0.82, 0.36, x, 0.08, 1.5, { ...P.white, c: [0.76, 0.77, 0.74], metal: 0.2 }), box(0.36, 0.7, 0.012, x, 0.5, 1.685, { ...P.white, c: [0.7, 0.71, 0.68] }), ...many(4, (i) => box(0.24, 0.012, 0.014, x, 0.68 + i * 0.04, 1.69, P.steelDark))]).flat(), box(1.7, 0.08, 0.6, -1.1, 0.04, 1.5, P.steelDark), tube([[-1.1, 0.06, 1.3], [-0.6, 0.06, 0.5], [0, 0.06, -0.1], [0.05, 2.8, -0.3]], 0.03, 0.03, P.black, 6), stairs(1.6, -1.6), ...rail([-2.2, 0, 2.2], [0, 0, 2.2]), ...vent(1.7, 1.7), ...vent(-1.8, -1.6, 0.5)
  ]),
  /** A museum light: a glass pyramid between long roof lights. */
  'top.skylight': () => merge([
    block(2.5, 0.16, 2.5, 0, 0, 0, P.stone), prism(2.2, 2.2, 0.04, 0.04, 1.3, 0, 0.16, 0, 0, P.glassLit),
    ...many(4, (f) => merge([tube([[1.1, 0.16, 1.1], [0.02, 1.47, 0.02]], 0.022, 0.018, P.steel, 6), ...many(5, (i) => { const t = (i + 1) / 6; const y = 0.16 + 1.31 * t; const r = 1.11 * (1 - t); return tube([[-r, y, r], [r, y, r]], 0.009, 0.009, P.steel, 4); }), ...many(7, (i) => { const x = -0.83 + i * 0.277; const t = 1 - Math.abs(x) / 1.1; return tube([[x, 0.16, 1.11], [x * 0, 0.16 + 1.31, 0.01]].map(([a, b, c], k) => (k ? [x, 0.16 + 1.31 * t, 1.11 * (1 - t)] : [a, b, c])), 0.009, 0.009, P.steel, 4); })]).rotateY((f * Math.PI) / 2)),
    ...both((s) => [block(0.55, 0.22, 3.9, s * 1.85, 0, 0, P.concrete), rod(0.26, 3.8, s * 1.85, 0.22, 0, 'z', P.glassLit, 18), ...many(8, (i) => ring(0.265, 0.012, s * 1.85, 0.22, -1.85 + i * 0.53, P.steel, 'z'))]), block(1.6, 0.3, 0.3, 0, 0, -1.9, P.concrete), ...vent(-0.7, 1.95), ...vent(0.7, 1.95)
  ]),
  /** A family roof: washing on the line, dishes, a pigeon loft, a water tank, and carpets in the sun. */
  'top.homes': () => merge([
    ...[-1.9, 0.5].flatMap((x) => [tube([[x, 0, 1.4], [x, 1.02, 1.4]], 0.02, 0.018, P.steelDark, 6), box(0.02, 0.02, 0.7, x, 1.0, 1.4, P.steelDark)]), ...[-0.3, 0, 0.3].flatMap((dz, row) => [tube([[-1.9, 1.0, 1.4 + dz], [-0.7, 0.955, 1.4 + dz], [0.5, 1.0, 1.4 + dz]], 0.004, 0.004, P.white, 4), ...many(4, (i) => { const w = [0.34, 0.26, 0.4, 0.22][(i + row) % 4]; const h = [0.5, 0.36, 0.56, 0.3][(i + row * 2) % 4]; const c = [P.cloth, P.tintCloth, { ...P.cloth, c: [0.36, 0.5, 0.62] as V }, { ...P.cloth, c: [0.78, 0.5, 0.42] as V }, { ...P.cloth, c: [0.8, 0.72, 0.5] as V }][(i * 2 + row) % 5]; return box(w, h, 0.012, -1.6 + i * 0.58, 0.965 - h / 2, 1.4 + dz, { ...c, sway: 0.25 }, 0.04 * (row - 1)); })]),
    // The pigeon loft: a painted wooden tower with a landing board.
    ...[[1.2, -1.9], [2.0, -1.9], [1.2, -1.1], [2.0, -1.1]].map(([x, z]) => block(0.06, 0.8, 0.06, x, 0, z, P.woodDark)), ...many(6, (i) => box(0.95, 0.12, 0.95, 1.6, 0.86 + i * 0.13, -1.5, i % 2 ? { ...P.wood, c: [0.22, 0.42, 0.5] } : { ...P.wood, c: [0.78, 0.7, 0.52] })), ...many(3, (i) => box(0.16, 0.16, 0.02, 1.32 + i * 0.28, 1.3, -1.02, P.black)), box(1.0, 0.03, 0.26, 1.6, 1.16, -0.92, P.wood), prism(1.1, 1.1, 1.1, 0.2, 0.2, 1.6, 1.58, -1.5, -0.4, P.steelDark), ...[1.3, 1.62].map((x) => ball(0.04, x, 1.22, -0.88, P.white, 0.8, 8)),
    // A white water tank, dishes, and carpets on the wall.
    ...both((s) => [block(0.12, 0.3, 0.8, -1.6 + s * 0.3, 0, -1.6, P.brick)]), rod(0.36, 1.15, -1.6, 0.66, -1.6, 'x', { ...P.white, rough: 0.4 }, 24), ...[-1.95, -1.6, -1.25].map((x) => ring(0.365, 0.012, x, 0.66, -1.6, P.steel, 'x')), cyl(0.12, 0.12, 0.05, -1.6, 1.0, -1.6, P.blue, 14),
    ...[[-0.35, -1.9, 0.3], [0.15, -1.75, 0.34], [0.55, -1.95, 0.26]].map(([x, z, r]) => merge([tube([[0, 0, 0], [0, 0.35, 0]], 0.018, 0.018, P.steel, 6), dome(r, 0, 0, 0, { ...P.white, rough: 0.5 }, 0.3, 20).rotateX(-1.0).translate(0, 0.45, 0.02), tube([[0, 0.3, 0.06], [0, 0.62, r * 1.1]], 0.006, 0.006, P.steel, 4), ball(0.025, 0, 0.62, r * 1.1, P.steelDark, 1, 8)]).translate(x, 0, z)),
    stairs(1.75, 0.85, 0, P.brick).scale(0.85, 0.85, 0.85).translate(0.25, 0, 0.1), ...[[1.1, 2.15, P.red], [-1.0, 0.25, P.tintCloth]].map(([x, z, p]) => box(0.62, 0.012, 0.95, x as number, 0.012, z as number, { ...(p as Paint), rough: 1, kind: 'fabric' }, 0, 1.5)), ...[[-2.05, 0.4], [-2.05, -0.1]].flatMap(([x, z], n) => potted(x, z, 60 + n, 0.13)), box(0.6, 0.02, 0.3, -0.2, 0.22, -0.5, P.wood), ...both((s) => [box(0.03, 0.2, 0.28, -0.2 + s * 0.25, 0.1, -0.5, P.woodDark)])
  ]),
  /** The crane that hangs the window cleaners over the edge of a tower, on its rails round the plant room. */
  'top.cleaner': () => merge([
    ...[1.75, 2.05].flatMap((r) => both((s) => [box(r * 2, 0.05, 0.05, 0, 0.05, s * r, P.steelDark), box(0.05, 0.05, r * 2, s * r, 0.05, 0, P.steelDark)])), block(2.3, 1.05, 2.3, 0, 0, 0, P.tintMetal), ...many(14, (i) => both((s) => [box(0.02, 0.8, 0.03, -1.05 + i * 0.162, 0.55, s * 1.16, P.steelDark), box(0.03, 0.8, 0.02, s * 1.16, 0.55, -1.05 + i * 0.162, P.steelDark)])).flat(), box(2.45, 0.06, 2.45, 0, 1.08, 0, P.steelDark), cooler(-0.5, 0, 0.85).scale(0.8, 0.8, 0.8).translate(0, 1.08, 0), cooler(0.62, 0, 0.85).scale(0.8, 0.8, 0.8).translate(0, 1.08, 0),
    // The machine and its boom.
    block(0.62, 0.2, 0.6, 1.0, 0.08, 1.9, P.yellow), block(0.4, 0.62, 0.42, 1.0, 0.28, 1.9, { ...P.white, metal: 0.3 }), tube([[1.0, 0.8, 1.9], [1.0, 1.55, 2.0], [1.0, 1.62, 3.05]], 0.07, 0.05, P.white, 10), box(1.3, 0.06, 0.06, 1.0, 1.62, 3.05, P.steelDark), ...both((s) => [tube([[1.0 + s * 0.6, 1.6, 3.05], [1.0 + s * 0.6, -1.2, 3.02]], 0.006, 0.006, P.black, 4)]),
    box(1.4, 0.05, 0.42, 1.0, -1.58, 3.0, P.steel), ...both((s) => [box(1.4, 0.36, 0.02, 1.0, -1.38, 3.0 + s * 0.2, { ...P.yellow, metal: 0.2 }), box(0.02, 0.36, 0.42, 1.0 + s * 0.69, -1.38, 3.0, { ...P.yellow, metal: 0.2 })]), ...[0.7, 1.25].map((x) => [loft([{ at: -1.55, w: 0.055, lo: 2.95, hi: 3.05 }, { at: -1.05, w: 0.075, lo: 2.94, hi: 3.06 }, { at: -1.0, w: 0.03, lo: 2.97, hi: 3.03 }], 'y', P.orange, 12), ball(0.048, 0, -0.94, 3.0, P.skin, 1.2, 10), dome(0.058, 0, -0.93, 3.0, P.yellow, 1, 12)].map((g) => g.translate(x, 0, 0))).flat(),
    ...rail([-2.25, 0, -2.25], [2.25, 0, -2.25]), ...rail([-2.25, 0, -2.25], [-2.25, 0, 2.25])
  ]),
  /** An observatory: a white dome with its slit open and the telescope looking out. */
  'top.observatory': () => merge([
    cyl(1.45, 1.5, 0.62, 0, 0, 0, P.plaster, 40), ring(1.47, 0.045, 0, 0.62, 0, P.stone), ...many(12, (i) => box(0.2, 0.3, 0.03, Math.sin((i / 12) * TAU + 0.26) * 1.475, 0.34, Math.cos((i / 12) * TAU + 0.26) * 1.475, P.glassLit, 0, (i / 12) * TAU + 0.26)),
    // Two halves of the dome, with the slit between them.
    ...both((s) => [painted(loft([{ at: 0, w: 1.4, lo: -1.4, hi: 1.4 }, { at: 0.45, w: 1.33, lo: -1.33, hi: 1.33 }, { at: 0.85, w: 1.12, lo: -1.12, hi: 1.12 }, { at: 1.15, w: 0.8, lo: -0.8, hi: 0.8 }, { at: 1.35, w: 0.38, lo: -0.38, hi: 0.38 }, { at: 1.4, w: 0.04, lo: -0.04, hi: 0.04 }], 'y', P.white, 40), { ...P.white, rough: 0.35, metal: 0.25 }).scale(0.42, 1, 1).translate(s * 0.72, 0.66, 0)]),
    box(0.5, 1.32, 2.5, 0, 0.98, -0.25, P.black), ...both((s) => [tube([[s * 0.24, 0.66, 1.38], [s * 0.24, 1.35, 1.2], [s * 0.24, 1.86, 0.72], [s * 0.24, 2.09, 0]], 0.03, 0.03, P.steel, 6)]),
    rod(0.2, 1.7, 0, 0, 0, 'z', { ...P.white, rough: 0.3 }, 22).rotateX(-0.75).translate(0, 1.35, 0.7), rod(0.21, 0.08, 0, 0, 0.85, 'z', P.steelDark, 22).rotateX(-0.75).translate(0, 1.35, 0.7), rod(0.18, 0.02, 0, 0, 0.88, 'z', P.glassDark, 22).rotateX(-0.75).translate(0, 1.35, 0.7),
    stairs(1.95, -1.95, 0, P.plaster).scale(0.8, 0.8, 0.8).translate(0.35, 0, -0.35), ...rail([-2.2, 0, 2.2], [1.1, 0, 2.2]), ...rail([-2.2, 0, -2.2], [-2.2, 0, 2.2])
  ]),
  /** The New York roof: two cedar water tanks, the stair house, and a skylight. */
  'top.tanks': () => merge([cedarTank(-1.2, -1.1, 1.12), cedarTank(1.15, -1.35, 0.92), stairs(1.5, 1.4, 0, P.brick).scale(0.85, 0.85, 0.85).translate(0.2, 0, 0.1), block(1.3, 0.2, 0.9, -1.2, 0, 1.4, P.concrete), ...both((s) => [box(1.24, 0.02, 0.5, -1.2, 0.36, 1.4 + s * 0.21, P.glassLit, s * 0.62)]), ...many(5, (i) => both((s) => [box(0.02, 0.03, 0.52, -1.8 + i * 0.3, 0.37, 1.4 + s * 0.21, P.steelDark, s * 0.62)])).flat(), ...vent(0.1, 0.5, 0.42), ...vent(0.4, 0.45, 0.3), tube([[-1.2, 0.04, -1.1], [0, 0.04, -0.2], [1.1, 0.04, 0.8]], 0.03, 0.03, P.steel, 6), block(0.36, 0.7, 0.5, 0.1, 0, 2.0, P.brick), ...both((s) => [cyl(0.05, 0.06, 0.16, 0.1, 0.7, 2.0 + s * 0.12, P.orange, 10)])]),
  /** A running track round a small pitch, as on the roof of a school. */
  'top.track': () => {
    const red: Paint = { ...P.concrete, c: [0.62, 0.26, 0.18], rough: 0.9 };
    const oval = (inner: number, outer: number, y: number, p: Paint) => [...both((s) => [flat(inner, outer, y, p, s > 0 ? Math.PI : 0, Math.PI, 36).translate(0, 0, s * 0.62), box(outer - inner, 0.004, 1.24, s * (inner + outer) * 0.5, y, 0, p)])];
    return merge([
      box(4.7, 0.02, 4.7, 0, 0.01, 0, felt), ...oval(1.0, 1.62, 0.03, red), ...[1.0, 1.155, 1.31, 1.465, 1.61].flatMap((r) => oval(r - 0.008, r + 0.008, 0.036, paintWhite)), ...oval(0, 0.99, 0.028, lawn).slice(0), box(0.62, 0.004, 0.03, 1.31, 0.038, 0.3, paintWhite), box(1.7, 0.004, 0.02, 0, 0.035, 0, paintWhite), flat(0.24, 0.26, 0.035, paintWhite), ...both((s) => [tube([[-0.24, 0.02, s * 1.25], [-0.24, 0.32, s * 1.25], [0.24, 0.32, s * 1.25], [0.24, 0.02, s * 1.25]], 0.014, 0.014, P.white, 6)]),
      ...many(3, (i) => box(1.7, 0.12 * (i + 1), 0.22, -0.6, 0.06 * (i + 1), -2.05 - (i - 1) * 0.0 - i * 0.0 + (1 - i) * 0.2, i % 2 ? P.woodDark : deckWood)), stairs(1.95, -1.9, 0).scale(0.7, 0.7, 0.7).translate(0.55, 0, -0.55), ...[[-1, -1], [1, 1], [-1, 1]].map(([a, b]) => [tube([[a * 2.2, 0, b * 2.2], [a * 2.2, 1.7, b * 2.2]], 0.024, 0.018, P.steel, 7), box(0.34, 0.12, 0.06, a * 2.16, 1.72, b * 2.16, P.steelDark, 0, (a * b * Math.PI) / 4), box(0.3, 0.09, 0.02, a * 2.12, 1.71, b * 2.12, P.lampCool, 0, (a * b * Math.PI) / 4)]).flat(),
      ...both((s) => [...rail([s * 2.3, 0, -2.3], [s * 2.3, 0, 2.3], P.steelDark, 0.6), ...rail([-2.3, 0, s * 2.3], [2.3, 0, s * 2.3], P.steelDark, 0.6)])
    ]);
  },
  /** The lantern of a town hall: columns, four clock faces, a copper dome, and a gold vane. */
  'top.lantern': () => merge([
    block(2.3, 0.3, 2.3, 0, 0, 0, P.stone), block(1.75, 1.05, 1.75, 0, 0.3, 0, { ...P.stone, c: [0.78, 0.74, 0.67] }), block(1.95, 0.1, 1.95, 0, 1.35, 0, P.stone),
    ...many(4, (f) => merge([rod(0.42, 0.04, 0, 0.84, 0.885, 'z', P.lampCool, 36), ring(0.43, 0.035, 0, 0.84, 0.9, { ...P.yellow, metal: 0.85, rough: 0.3 }, 'z'), ...many(12, (h) => box(0.024, h % 3 ? 0.05 : 0.09, 0.006, Math.sin((h / 12) * TAU) * 0.345, 0.84 + Math.cos((h / 12) * TAU) * 0.345, 0.91, P.black, 0, 0, -(h / 12) * TAU)), box(0.024, 0.3, 0.006, 0.055, 0.96, 0.918, P.black, 0, 0, -0.42), box(0.034, 0.2, 0.006, -0.08, 0.885, 0.918, P.black, 0, 0, 1.05)]).rotateY((f * Math.PI) / 2)),
    cyl(0.62, 0.66, 0.12, 0, 1.45, 0, P.stone, 28), ...many(8, (i) => cyl(0.05, 0.058, 0.62, Math.cos((i / 8) * TAU) * 0.54, 1.57, Math.sin((i / 8) * TAU) * 0.54, { ...P.stone, c: [0.84, 0.81, 0.75] }, 12)), cyl(0.3, 0.34, 0.24, 0, 1.6, 0, { ...P.bronze, c: [0.5, 0.38, 0.18] }, 18), cyl(0.66, 0.64, 0.1, 0, 2.19, 0, P.stone, 28), dome(0.6, 0, 2.29, 0, { ...P.bronze, c: [0.36, 0.55, 0.47] }, 1.05, 28), ...many(8, (i) => { const a = (i / 8) * TAU; return tube(many(5, (k) => { const t = (k / 4) * 1.5; return [[Math.cos(a) * 0.605 * Math.cos(t), 2.29 + 0.635 * Math.sin(t), Math.sin(a) * 0.605 * Math.cos(t)]]; }), 0.014, 0.008, { ...P.bronze, c: [0.3, 0.46, 0.4] }, 5); }),
    ball(0.07, 0, 2.98, 0, { ...P.yellow, metal: 0.95, rough: 0.2 }, 1, 14), tube([[0, 3.0, 0], [0, 3.55, 0]], 0.014, 0.008, P.steel, 6), box(0.4, 0.05, 0.012, 0, 3.3, 0, { ...P.yellow, metal: 0.95, rough: 0.2 }), box(0.12, 0.14, 0.012, -0.2, 3.3, 0, { ...P.yellow, metal: 0.95, rough: 0.2 }),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([x, z]) => [block(0.3, 0.5, 0.3, x * 1.9, 0, z * 1.9, P.stone), cone(0.17, 0.42, x * 1.9, 0.5, z * 1.9, P.stone, 4)])
  ]),
  /** A summer cinema: a white screen, rows of deck chairs, and the projector box. */
  'top.cinema': () => merge([
    box(4.7, 0.05, 4.7, 0, 0.025, 0, { ...lawn, c: [0.25, 0.42, 0.17] }), ...both((s) => [tube([[s * 1.95, 0, -1.95], [s * 1.95, 2.3, -1.95]], 0.045, 0.04, P.steelDark, 8), tube([[s * 1.95, 0, -2.35], [s * 1.95, 1.7, -1.95]], 0.022, 0.022, P.steelDark, 5)]), box(3.9, 1.72, 0.05, 0, 1.4, -1.95, P.steelDark), box(3.76, 1.58, 0.02, 0, 1.4, -1.915, { ...P.lampCool, c: [0.86, 0.88, 0.92], glow: 0.9 }),
    ...many(4, (r) => many(6, (i) => { const p = [P.tintCloth, P.cloth, { ...P.cloth, c: [0.86, 0.62, 0.26] as V }][(i + r) % 3]; return merge([box(0.24, 0.012, 0.3, 0, 0.14, 0.05, p, 0.18), box(0.24, 0.012, 0.36, 0, 0.29, 0.24, p, -1.0), ...both((s) => [tube([[s * 0.13, 0, -0.14], [s * 0.13, 0.42, 0.36]], 0.01, 0.01, P.wood, 5), tube([[s * 0.13, 0, 0.3], [s * 0.13, 0.22, -0.1]], 0.01, 0.01, P.wood, 5)])]).translate(-1.35 + i * 0.46 + (i > 2 ? 0.4 : 0), 0.05, -0.6 + r * 0.62); })).flat(),
    block(0.8, 0.85, 0.6, 0, 0.05, 2.0, P.woodDark), rod(0.07, 0.12, 0, 0.68, 1.68, 'z', P.steelDark, 14), rod(0.055, 0.02, 0, 0.68, 1.61, 'z', P.lampCool, 14), box(0.9, 0.05, 0.7, 0, 0.92, 2.0, P.steelDark), block(0.7, 0.4, 0.34, -1.75, 0.05, 1.95, P.red), prism(0.8, 0.5, 0.7, 0.4, 0.06, -1.75, 0.95, 1.95, 0, P.cloth), ...both((s) => [tube([[-1.75 + s * 0.3, 0.4, 1.95], [-1.75 + s * 0.3, 0.96, 1.95]], 0.012, 0.012, P.steel, 5)]),
    ...string([-2.2, 1.4, 2.2], [-1.95, 2.2, -1.95], 12), ...string([2.2, 1.4, 2.2], [1.95, 2.2, -1.95], 12), ...both((s) => [tube([[s * 2.2, 0, 2.2], [s * 2.2, 1.42, 2.2]], 0.02, 0.016, P.steelDark, 6)]), ...rail([-2.3, 0, 2.3], [2.3, 0, 2.3]), ...both((s) => rail([s * 2.3, 0, -2.3], [s * 2.3, 0, 2.3])), stairs(1.85, 1.6, 0).scale(0.7, 0.7, 0.7).translate(0.6, 0, 0.6)
  ]),
  /** Works roof: extract stacks with rain caps, a dust filter, ducts, and a walkway. */
  'top.stacks': () => merge([
    ...[-1.5, -0.8, -0.1].map((x, i) => [cyl(0.17, 0.19, 1.7 + i * 0.35, x, 0, -1.5, galvanised, 18), ...[0.5, 1.1].map((y) => ring(0.185, 0.012, x, y, -1.5, P.steelDark)), cone(0.27, 0.16, x, 1.86 + i * 0.35, -1.5, galvanised, 18), ...[0, 2.09, 4.19].map((a) => tube([[x + Math.cos(a) * 0.16, 1.68 + i * 0.35, -1.5 + Math.sin(a) * 0.16], [x + Math.cos(a) * 0.2, 1.88 + i * 0.35, -1.5 + Math.sin(a) * 0.2]], 0.008, 0.008, P.steel, 4))]).flat(),
    cyl(0.46, 0.46, 1.05, 1.4, 0.75, -1.2, P.tintMetal, 26), painted(cone(0.46, 0.7, 0, 0, 0, P.steel, 26).rotateX(Math.PI), P.steel).translate(1.4, 0.75, -1.2), cyl(0.1, 0.46, 0.2, 1.4, 1.8, -1.2, P.tintMetal, 26), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => tube([[1.4 + a * 0.4, 0, -1.2 + b * 0.4], [1.4 + a * 0.36, 0.95, -1.2 + b * 0.36]], 0.028, 0.028, P.steelDark, 6)),
    ...duct([[-1.5, 0.35, -1.0], [-1.5, 0.35, 0.6], [1.4, 0.35, 0.6], [1.4, 0.35, -0.7]], 0.36), ...duct([[-0.1, 0.35, 0.6], [-0.1, 0.35, 1.7], [-0.1, 0, 1.7]], 0.3), box(3.6, 0.03, 0.42, 0, 0.1, 2.05, P.steel), ...rail([-1.8, 0.1, 2.25], [1.8, 0.1, 2.25], P.yellow), stairs(1.75, 1.3, 0, P.concrete).scale(0.85, 0.85, 0.85).translate(0.26, 0, 0.1), ...vent(-1.0, 1.3), ...vent(-1.4, 1.4, 0.5), ...many(3, (i) => lump(0.05, -1.9 + i * 0.1, 0.03, 0.2, P.soil, 0.6, 1))
  ]),
  /** A small park: lawn, a path, trees in boxes, benches, and hives. */
  'top.park': () => merge([
    box(4.7, 0.12, 4.7, 0, 0.06, 0, { ...P.woodDark, kind: 'smooth' }), box(4.55, 0.02, 4.55, 0, 0.125, 0, lawn), box(0.7, 0.012, 4.55, 0.2, 0.14, 0, { ...P.stone, c: [0.72, 0.66, 0.54] }), box(4.55, 0.012, 0.7, 0, 0.139, 0.5, { ...P.stone, c: [0.72, 0.66, 0.54] }),
    leaves(900, 0.07, P.grass, (i, q) => { const [a, b] = [q() < 0.5 ? -2.2 + q() * 2.0 : 0.62 + q() * 1.6, q() < 0.5 ? -2.2 + q() * 2.3 : 0.95 + q() * 1.3]; return { p: new Vector3(a, 0.13, b), dir: new Vector3(q() - 0.5, 1, q() - 0.5).normalize(), out: new Vector3(0, 1, 0) }; }, 9, 0.18),
    ...boxTree(-1.6, -1.6, 71, 0.5), ...boxTree(1.6, -1.5, 72, 0.42), ...boxTree(-1.55, 1.75, 73, 0.44), shrub(-0.6, 0.13, -0.3, 0.32, 160, 74, P.leafDark), shrub(1.3, 0.13, 1.6, 0.36, 180, 75), shrub(1.9, 0.13, 1.3, 0.24, 110, 76, P.pink), shrub(-0.7, 0.13, 1.5, 0.22, 100, 77, P.petalWhite),
    ...[[-0.45, -1.3, Math.PI / 2], [0.85, -0.4, -Math.PI / 2]].map(([x, z, ry]) => merge([box(0.8, 0.03, 0.24, 0, 0.22, 0, P.wood), box(0.8, 0.18, 0.03, 0, 0.36, -0.12, P.wood, -0.2), ...both((s) => [box(0.03, 0.2, 0.22, s * 0.32, 0.11, 0, P.steelDark)])]).rotateY(ry).translate(x, 0.13, z)), ...[1.5, 1.9].map((x) => [block(0.28, 0.4, 0.28, x, 0.13, -0.5, P.white), box(0.32, 0.04, 0.32, x, 0.55, -0.5, P.steel), box(0.2, 0.02, 0.02, x, 0.18, -0.35, P.black)]).flat(),
    stairs(1.9, 1.95, 0, P.wood).scale(0.6, 0.6, 0.6).translate(0.75, 0.13, 0.8), ...wireRail([-2.3, 0.12, 2.3], [2.3, 0.12, 2.3]), ...both((s) => wireRail([s * 2.3, 0.12, -2.3], [s * 2.3, 0.12, 2.3]))
  ])
};
