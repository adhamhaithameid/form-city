/** Models for the land around the city: bridges, rails, a tram line, boats, a pier, and a lighthouse. A line runs along z, as in the other files. */
import { P, ball, block, box, cone, cyl, leaves, loft, merge, prism, ring, tube, type Paint } from '../geo';
import { Vector3 } from 'three';

type V = [number, number, number];
const both = <T,>(f: (s: 1 | -1) => T[]): T[] => ([1, -1] as const).flatMap(f);
const many = <T,>(n: number, f: (i: number) => T[]): T[] => Array.from({ length: n }, (_, i) => f(i)).flat();
const ballast: Paint = { ...P.stoneDark, c: [0.43, 0.41, 0.38], kind: 'concrete' };
const grass: Paint = { ...P.grass, c: [0.31, 0.38, 0.18], sway: 0, kind: 'concrete' };
const asphalt: Paint = { ...P.concrete, c: [0.36, 0.36, 0.365] };
const wire = (a: V, b: V, r = 0.006) => tube([a, b], r, r, P.black, 3);
/** The road rises over the river like this. `roadHeight` in lib/city/outskirts.ts has the same shape. */
const hump = (x: number) => { const k = Math.min(1, Math.max(0, (22.5 - Math.abs(x)) / 13)); return 1.35 * k * k * (3 - 2 * k); };
const rails = (len: number, y: number) => both((s) => [box(0.045, 0.05, len, s * 0.36, y, 0, { ...P.steel, rough: 0.25 }), box(0.085, 0.014, len, s * 0.36, y - 0.03, 0, P.steelDark)]);

export const outskirts = {
  /** A steel arch bridge for the country road, with its ramps. It lies along x. */
  'bridge.road': () => {
    const N = 30;
    const at = (i: number) => -22.5 + (45 * i) / N;
    return merge([
      // Deck, kerbs, and the earth under the ramps.
      ...many(N, (i) => { const [a, b] = [at(i), at(i + 1)]; const [ya, yb] = [hump(a), hump(b)]; const mid = (a + b) / 2; const y = (ya + yb) / 2; const tilt = Math.atan2(yb - ya, b - a); const over = Math.abs(mid) < 9.4; return [box(b - a + 0.03, 0.07, 6.6, mid, y - 0.028, 0, asphalt, 0, 0, tilt), box(b - a + 0.03, 0.012, 0.09, mid, y + 0.012, 0, { ...P.white, c: [0.84, 0.84, 0.8] }, 0, 0, tilt), ...both((s) => [box(b - a + 0.03, 0.14, 0.42, mid, y + 0.02, s * 3.5, P.concrete, 0, 0, tilt)]), ...(over ? [box(b - a + 0.03, 0.3, 6.9, mid, y - 0.2, 0, P.steelDark, 0, 0, tilt)] : y > 0.1 ? [prism(b - a + 0.02, 7.4 + y * 2.4, b - a + 0.02, 7.4, Math.max(0.02, Math.min(ya, yb) - 0.08), mid, 0, 0, 0, grass)] : [])]; }),
      // Two arches with hangers.
      ...both((s) => { const y = (x: number) => 1.35 + 3.3 * (1 - (x / 9.6) ** 2); const arch = Array.from({ length: 17 }, (_, i): V => { const x = -9.6 + i * 1.2; return [x, y(x), s * 3.45]; }); return [tube(arch, 0.15, 0.15, P.tintMetal, 8), ...many(9, (i) => { const x = -8 + i * 2; return [tube([[x, hump(x), s * 3.45], [x, y(x), s * 3.45]], 0.03, 0.03, P.tintMetal, 5)]; }), ...[0.32, 0.5].map((h) => tube(Array.from({ length: 31 }, (_, i): V => [at(i), hump(at(i)) + h, s * 3.66]), 0.02, 0.02, P.steel, 5)), ...many(31, (i) => [box(0.035, 0.5, 0.035, at(i), hump(at(i)) + 0.27, s * 3.66, P.steelDark)])]; }),
      ...[-4.8, -2.4, 0, 2.4, 4.8].map((x) => tube([[x, 1.35 + 3.3 * (1 - (x / 9.6) ** 2), -3.45], [x, 1.35 + 3.3 * (1 - (x / 9.6) ** 2), 3.45]], 0.07, 0.07, P.tintMetal, 6)),
      // Stone piers at both banks.
      ...both((s) => [block(1.1, 1.05, 7.6, s * 9.3, 0, 0, P.stone), block(1.35, 0.2, 7.9, s * 9.3, 0, 0, P.stoneDark), ...both((t) => [block(0.7, 1.05, 0.7, s * 9.5, 1.35, t * 3.6, P.stone), box(0.84, 0.1, 0.84, s * 9.5, 2.42, t * 3.6, P.stone), ball(0.2, s * 9.5, 2.64, t * 3.6, P.lamp, 1, 14)])])
    ]);
  },
  /** A riveted truss bridge for one track. It lies along x, and its zero is the top of the bank. */
  'bridge.rail': () => {
    const L = 12;
    const n = 8;
    const x = (i: number) => -L + (2 * L * i) / n;
    return merge([
      ...rails(2 * L + 0.4, 0.13).map((g) => g.rotateY(Math.PI / 2)), ...many(50, (i) => [box(0.18, 0.07, 1.5, -L + 0.25 + i * 0.48, 0.06, 0, P.woodDark)]),
      ...both((s) => [box(2 * L, 0.26, 0.13, 0, -0.06, s * 1.15, P.tintMetal), box(2 * L * (1 - 2 / n), 0.2, 0.13, 0, 2.7, s * 1.15, P.tintMetal), ...many(n, (i) => { const up = i % 2 === 0; const [a, b]: V[] = up ? [[x(i), 0, s * 1.15], [x(i + 1), 2.7, s * 1.15]] : [[x(i), 2.7, s * 1.15], [x(i + 1), 0, s * 1.15]]; return [tube([a, b], 0.075, 0.075, P.tintMetal, 6), ...(i > 0 ? [box(0.09, 2.7, 0.09, x(i), 1.33, s * 1.15, P.tintMetal), box(0.36, 0.3, 0.16, x(i), up ? 0.08 : 2.62, s * 1.15, P.tintMetal)] : [])]; })]),
      ...many(n - 1, (i) => [box(0.1, 0.1, 2.3, x(i + 1), 2.7, 0, P.tintMetal), box(0.1, 0.12, 2.3, x(i + 1), -0.12, 0, P.tintMetal), ...(i < n - 2 ? [tube([[x(i + 1), 2.7, -1.15], [x(i + 2), 2.7, 1.15]], 0.03, 0.03, P.tintMetal, 4)] : [])]),
      ...both((s) => [block(1.5, 1.5, 3.2, s * (L - 0.3), -1.2, 0, P.stone).scale(1, 0.8, 1), box(1.7, 0.14, 3.4, s * (L - 0.3), -0.2, 0, P.stoneDark)]), block(1.1, 1.05, 2.9, 0, -1.2, 0, P.stone), box(1.3, 0.14, 3.1, 0, -0.18, 0, P.stoneDark)
    ]);
  },
  /** A wooden foot bridge with a curved deck. It lies along x. */
  'bridge.foot': () => {
    const y = (x: number) => 1.25 * Math.max(0, 1 - (x / 11) ** 2) + 0.05;
    return merge([
      ...many(74, (i) => { const x = -10.8 + i * 0.296; return [box(0.27, 0.045, 1.5, x, y(x), 0, i % 7 === 3 ? P.woodDark : P.wood, 0, 0, Math.atan(-2 * 1.25 * x / 121))]; }),
      ...both((s) => [tube(Array.from({ length: 19 }, (_, i): V => { const x = -10.8 + i * 1.2; return [x, y(x) - 0.13, s * 0.62]; }), 0.1, 0.1, P.woodDark, 7), tube(Array.from({ length: 19 }, (_, i): V => { const x = -10.8 + i * 1.2; return [x, y(x) + 0.46, s * 0.72]; }), 0.032, 0.032, P.wood, 6), tube(Array.from({ length: 19 }, (_, i): V => { const x = -10.8 + i * 1.2; return [x, y(x) + 0.25, s * 0.72]; }), 0.014, 0.014, P.wood, 5), ...many(19, (i) => { const x = -10.8 + i * 1.2; return [box(0.07, 0.52, 0.07, x, y(x) + 0.23, s * 0.72, P.woodDark)]; }), ...[-5, 5].map((x) => tube([[x, 0, s * 0.62], [x, y(x) - 0.1, s * 0.62]], 0.09, 0.09, P.woodDark, 7))])
    ]);
  },
  /** A road goes up over the bank and the rails, and down again. It lies along x. */
  'rail.crossing': () => merge([prism(22, 7.4, 3.4, 6.6, 1.27, 0, 0, 0, 0, asphalt), ...both((s) => [box(3.4, 0.05, 0.12, 0, 1.28, s * 0.42, P.steel).rotateY(0), box(0.1, 1.1, 0.1, s * 4.4, 1.2, 3.6, P.white), box(0.1, 0.22, 1.1, s * 4.4, 1.75, 3.6, P.white), box(0.12, 0.23, 0.36, s * 4.4, 1.75, 3.6, { ...P.white, c: [0.75, 0.14, 0.12] })])]),
  /** Eight units of railway on its bank, with sleepers. */
  'rail.bank': () => merge([prism(6.2, 8, 2.6, 8, 1.06, 0, 0, 0, 0, grass), prism(2.6, 8, 1.7, 8, 0.12, 0, 1.06, 0, 0, ballast), ...many(17, (i) => [box(1.05, 0.05, 0.17, 0, 1.2, -3.76 + i * 0.47, P.woodDark)]), ...rails(8, 1.25)]),
  /** The same bank for far away: no sleepers. */
  'rail.strip': () => merge([prism(6.2, 8, 2.6, 8, 1.06, 0, 0, 0, 0, grass), prism(2.6, 8, 1.7, 8, 0.12, 0, 1.06, 0, 0, ballast), ...rails(8, 1.25)]),
  /** A mast that holds the wire over the railway. The track is on its +z side. The wire goes 12 units to each side. */
  'rail.mast': () => merge([block(0.3, 0.12, 0.3, 0, -0.1, 0, P.concrete), box(0.11, 3.1, 0.11, 0, 1.5, 0, P.steelDark), tube([[0, 2.9, 0], [0, 2.75, 1.75]], 0.022, 0.022, P.steel, 5), tube([[0, 2.35, 0], [0, 2.72, 1.6]], 0.016, 0.016, P.steel, 5), ...[0.25, 0.4].map((z) => ball(0.05, 0, 2.86, z, P.woodDark, 0.6, 8)), wire([-12, 2.95, 1.6], [0, 2.75, 1.6]), wire([0, 2.75, 1.6], [12, 2.95, 1.6]), wire([-12, 2.4, 1.6], [12, 2.4, 1.6]), ...many(5, (i) => [wire([-10 + i * 5, 2.4, 1.6], [-10 + i * 5, 2.9, 1.6], 0.004)])]),
  /** The wall under a platform that stands on the railway bank. */
  'platform.base': () => merge([block(5.62, 1.22, 1.5, 0, 0, 0, P.brick), box(5.62, 0.1, 1.56, 0, 1.18, 0, P.stone), ...[-2.2, 0, 2.2].map((x) => block(0.24, 1.2, 1.56, x, 0, 0, P.stone))]),
  /** Eight units of tram track in the grass. */
  'tram.track': () => merge([box(1.35, 0.03, 8, 0, 0.012, 0, { ...grass, c: [0.25, 0.32, 0.14] }), ...both((s) => [box(0.24, 0.05, 8, s * 0.36, 0.015, 0, P.concrete), box(0.05, 0.03, 8, s * 0.36, 0.045, 0, { ...P.steel, rough: 0.22 })]), leaves(220, 0.05, { ...P.grass, c: [0.27, 0.35, 0.14] }, (_, q) => ({ p: new Vector3((q() - 0.5) * 0.42, 0.03, (q() - 0.5) * 7.9), dir: new Vector3(q() - 0.5, 1, q() - 0.5).normalize(), out: new Vector3(0, 1, 0) }), 3, 0.2)]),
  /** A slim mast with an arm over the track (its -z side), and the wire for 8 units to each side. */
  'tram.mast': () => merge([cyl(0.075, 0.09, 0.08, 0, 0, 0, P.steelDark, 14), tube([[0, 0, 0], [0, 2.7, 0]], 0.045, 0.034, P.green, 10), tube([[0, 2.35, 0], [0, 2.52, -0.7], [0, 2.52, -1.35]], 0.02, 0.016, P.green, 7), tube([[0, 2.66, 0], [0, 2.53, -1.1]], 0.007, 0.007, P.steelDark, 4), ball(0.04, 0, 2.74, 0, P.green, 1.2, 10), ball(0.04, 0, 2.47, -1.35, P.woodDark, 0.7, 8), wire([-8, 2.4, -1.35], [8, 2.4, -1.35])]),
  /** A tram stop: a low platform, a glass shelter, a bench, and a timetable. */
  'tram.stop': () => merge([block(3.2, 0.14, 1.1, 0, 0, -0.1, P.concrete), box(3.2, 0.01, 0.09, 0, 0.146, 0.36, P.yellow), ...[-1.05, 1.05].map((x) => tube([[x, 0.14, -0.5], [x, 1.25, -0.5], [x, 1.34, 0.1]], 0.028, 0.02, P.steelDark, 8)), box(2.4, 0.045, 0.95, 0, 1.36, -0.12, P.tint), ...[-0.7, 0, 0.7].map((x) => box(0.66, 0.8, 0.012, x, 0.72, -0.5, P.glass)), ...[-0.06, 0.02, 0.1].map((z) => box(1.3, 0.02, 0.06, -0.2, 0.42, -0.34 + z, P.wood)), ...[-0.7, 0.3].map((x) => box(0.03, 0.27, 0.16, x, 0.28, -0.33, P.steelDark)), box(0.06, 0.62, 0.4, 1.4, 0.82, -0.3, P.steelDark), box(0.066, 0.52, 0.32, 1.4, 0.84, -0.3, P.screen), tube([[1.4, 0.14, -0.3], [1.4, 0.6, -0.3]], 0.02, 0.02, P.steelDark, 6), cyl(0.09, 0.08, 0.3, -1.4, 0.14, -0.4, P.steelDark, 14)]),
  /** A small sailing boat. */
  sailboat: () => merge([
    loft([{ at: -1.25, w: 0.34, lo: 0.06, hi: 0.36, round: 3 }, { at: -0.6, w: 0.46, lo: -0.06, hi: 0.36, round: 2.6 }, { at: 0.3, w: 0.42, lo: -0.06, hi: 0.38, round: 2.4 }, { at: 1.1, w: 0.17, lo: 0.04, hi: 0.44, round: 2 }, { at: 1.42, w: 0.02, lo: 0.3, hi: 0.47, round: 2 }], 'z', { ...P.white, rough: 0.25 }, 26), box(0.66, 0.02, 1.7, 0, 0.375, -0.25, P.wood), loft([{ at: -0.2, w: 0.26, lo: 0.36, hi: 0.5, round: 4 }, { at: 0.55, w: 0.2, lo: 0.36, hi: 0.52, round: 4 }], 'z', P.white, 16), ...both((s) => [box(0.01, 0.05, 0.4, s * 0.24, 0.45, 0.15, P.glassDark), tube([[s * 0.4, 0.42, 0.1], [0, 3.35, 0.3]], 0.004, 0.004, P.steel, 3)]),
    tube([[0, 0.38, 0.3], [0, 3.45, 0.26]], 0.026, 0.014, P.steel, 8), tube([[0, 0.72, 0.28], [0, 0.68, -1.15]], 0.02, 0.016, P.steel, 7),
    // The main sail and the jib: thin, with a belly.
    loft([{ at: 0.76, w: 0.012, lo: -1.12, hi: 0.27 }, { at: 1.6, w: 0.05, lo: -0.86, hi: 0.27 }, { at: 2.5, w: 0.035, lo: -0.42, hi: 0.27 }, { at: 3.3, w: 0.006, lo: 0.18, hi: 0.27 }], 'y', { ...P.cloth, c: [0.95, 0.94, 0.9] }, 16).translate(0.03, 0, 0), loft([{ at: 0.5, w: 0.012, lo: 0.36, hi: 1.36 }, { at: 1.3, w: 0.05, lo: 0.36, hi: 1.02 }, { at: 2.6, w: 0.006, lo: 0.36, hi: 0.46 }], 'y', P.tintCloth, 14).translate(0.04, 0, 0),
    ...[-0.75, -0.45].flatMap((z, i) => [loft([{ at: 0.4, w: 0.08, lo: z - 0.07, hi: z + 0.07 }, { at: 0.7, w: 0.075, lo: z - 0.05, hi: z + 0.05 }, { at: 0.74, w: 0.03, lo: z - 0.03, hi: z + 0.03 }], 'y', i ? P.orange : P.blue, 12).translate(i ? 0.18 : -0.18, 0, 0), ball(0.045, i ? 0.18 : -0.18, 0.81, z, P.skin, 1.2, 10)])
  ]),
  rowboat: () => merge([
    loft([{ at: -0.75, w: 0.24, lo: 0.02, hi: 0.24, round: 4 }, { at: -0.3, w: 0.32, lo: -0.04, hi: 0.24, round: 3 }, { at: 0.35, w: 0.28, lo: -0.03, hi: 0.26, round: 3 }, { at: 0.85, w: 0.05, lo: 0.08, hi: 0.32, round: 2 }], 'z', P.tintPaint, 22), loft([{ at: -0.68, w: 0.19, lo: 0.2, hi: 0.25, round: 4 }, { at: -0.3, w: 0.27, lo: 0.2, hi: 0.255, round: 3 }, { at: 0.35, w: 0.22, lo: 0.2, hi: 0.27, round: 3 }, { at: 0.72, w: 0.05, lo: 0.24, hi: 0.32, round: 2 }], 'z', P.woodDark, 18), ...[-0.42, 0.12].map((z) => box(0.54, 0.025, 0.14, 0, 0.27, z, P.wood)), ...both((s) => [tube([[s * 0.12, 0.29, -0.2], [s * 0.72, 0.26, -0.05]], 0.012, 0.012, P.wood, 6), box(0.2, 0.012, 0.07, s * 0.78, 0.255, -0.035, P.wood, 0, -s * 0.24)])
  ]),
  /** A wooden pier into the water: along +z from the shore. */
  pier: () => merge([...many(44, (i) => [box(1.3, 0.05, 0.2, 0, 0.3, -1 + i * 0.22, i % 9 === 4 ? P.woodDark : P.wood)]), ...both((s) => [box(0.09, 0.12, 9.7, s * 0.5, 0.21, 3.7, P.woodDark), ...many(7, (i) => [cyl(0.065, 0.065, i % 2 ? 0.75 : 0.42, s * 0.66, 0, -0.7 + i * 1.45, P.woodDark, 9), ...(i % 2 ? [cyl(0.07, 0.07, 0.04, s * 0.66, 0.75, -0.7 + i * 1.45, P.white, 9)] : [])])]), box(3.4, 0.05, 1.3, 0, 0.3, 8.9, P.wood), ...both((s) => [cyl(0.065, 0.065, 0.75, s * 1.6, 0, 9.4, P.woodDark, 9)]), tube([[0.62, 0.3, 8.2], [0.62, 1.15, 8.2]], 0.02, 0.018, P.steelDark, 7), ball(0.07, 0.62, 1.2, 8.2, P.lamp, 1, 12), ring(0.13, 0.035, 0.69, 0.7, 8.2, P.orange, 'x')]),
  /** A white and red lighthouse with its house and rocks. */
  lighthouse: () => merge([
    ...many(6, (i) => [loft([{ at: i * 1.05, w: 0.92 - i * 0.075, lo: -0.92 + i * 0.075, hi: 0.92 - i * 0.075 }, { at: (i + 1) * 1.05, w: 0.845 - i * 0.075, lo: -0.845 + i * 0.075, hi: 0.845 - i * 0.075 }], 'y', i % 2 ? { ...P.red, rough: 0.6 } : { ...P.plaster, c: [0.92, 0.9, 0.86] }, 28)]), ...[1.4, 3.1, 4.7].map((y, i) => box(0.16, 0.3, 0.05, 0, y, 0.86 - i * 0.12, P.glassLit)), box(0.42, 0.8, 0.06, 0, 0.42, 0.9, P.woodDark), cyl(0.72, 0.6, 0.12, 0, 6.3, 0, P.steelDark, 28), ...[0.28, 0.14].map((h) => ring(0.68, 0.012, 0, 6.42 + h, 0, P.steelDark)), ...many(16, (i) => [box(0.014, 0.28, 0.014, Math.cos((i / 16) * 6.283) * 0.68, 6.56, Math.sin((i / 16) * 6.283) * 0.68, P.steelDark)]), cyl(0.36, 0.36, 0.56, 0, 6.42, 0, P.lamp, 14), ...many(8, (i) => [box(0.03, 0.56, 0.03, Math.cos((i / 8) * 6.283) * 0.38, 6.7, Math.sin((i / 8) * 6.283) * 0.38, P.steelDark)]), cone(0.48, 0.42, 0, 6.98, 0, { ...P.red, rough: 0.5 }, 20), ball(0.07, 0, 7.42, 0, P.steelDark, 1, 10),
    block(1.9, 0.95, 1.5, 1.6, 0, -0.2, { ...P.plaster, c: [0.92, 0.9, 0.86] }), prism(2.1, 1.7, 2.1, 0.05, 0.65, 1.6, 0.95, -0.2, 0, { ...P.brick, kind: 'tiles' }), ...[1.2, 2.1].map((x) => box(0.3, 0.36, 0.03, x, 0.55, 0.56, P.glassLit)), ...many(9, (i) => { const a = i * 2.4; return [loft([{ at: 0, w: 0.4, lo: -0.3, hi: 0.35 }, { at: 0.2, w: 0.34, lo: -0.28, hi: 0.26 }, { at: 0.34 + (i % 3) * 0.08, w: 0.1, lo: -0.1, hi: 0.1 }], 'y', P.stone, 8).translate(Math.cos(a) * (1.5 + (i % 2) * 0.5), 0, Math.sin(a) * (1.4 + (i % 3) * 0.3))]; })
  ])
};
