/**
 * Vehicles, in real proportions (1 unit is 2.5 m). They drive toward +z, and tint is the paint.
 * A body is a smooth skin over cross-sections, like the hull of a boat. Glass, lamps, seams, and wheels are parts of their own.
 */
import { BufferAttribute, Matrix4, Vector3 } from 'three';
import { P, ball, block, box, cyl, dome, loft, merge, ring, rod, tube, type Paint, type Section } from '../geo';

type G = ReturnType<typeof box>;
const both = (f: (s: 1 | -1) => G | G[]): G[] => ([1, -1] as const).flatMap((s) => f(s));

/** A tyre with a rim, spokes, a brake disc, and a hub. */
function wheel(x: number, z: number, r: number, w = 0.085): G[] {
  const out = Math.sign(x) || 1;
  const face = x + (out * w) / 2;
  return [
    ring(r - w * 0.42, w * 0.46, x, r, z, P.rubber, 'x'),
    rod(r * 0.8, w * 0.84, x, r, z, 'x', P.rubber, 22),
    rod(r * 0.66, 0.012, face - out * 0.004, r, z, 'x', P.steelDark, 22),
    ring(r * 0.66, 0.011, face, r, z, P.chrome, 'x'),
    ...Array.from({ length: 5 }, (_, i) => box(0.014, r * 0.62, r * 0.17, 0, r * 0.34, 0, P.chrome).rotateX((i / 5) * Math.PI * 2).translate(face, r, z)),
    rod(r * 0.15, 0.026, face, r, z, 'x', P.steel, 12)
  ];
}
const wheels = (side: number, zs: number[], r: number, w?: number) => both((s) => zs.flatMap((z) => wheel(s * side, z, r, w)));
/** The dark space over a wheel. */
const arches = (side: number, zs: number[], r: number) => both((s) => zs.map((z) => rod(r * 1.2, 0.05, s * (side - 0.02), r * 1.06, z, 'x', P.black, 22)));
const sec = (rows: [at: number, w: number, lo: number, hi: number][], round: number, top: number): Section[] => rows.map(([at, w, lo, hi]) => ({ at, w, lo, hi, round, top }));

interface Car {
  body: [number, number, number, number][];
  glass: [number, number, number, number][];
  roof: [number, number, number, number][];
  /** Front, middle, and rear pillars: from the belt line to the roof, on one side. */
  pillars: [[number, number, number], [number, number, number]][];
  side: number; axle: number; r: number; front: number; back: number; lampY: number; tailY: number; belt: number;
}
const SEDAN: Car = {
  body: [[-0.955, 0.28, 0.17, 0.33], [-0.93, 0.335, 0.13, 0.372], [-0.82, 0.362, 0.1, 0.392], [-0.5, 0.372, 0.085, 0.398], [0, 0.375, 0.08, 0.386], [0.4, 0.372, 0.08, 0.375], [0.66, 0.366, 0.085, 0.352], [0.86, 0.342, 0.1, 0.312], [0.94, 0.3, 0.13, 0.275], [0.965, 0.24, 0.16, 0.245]],
  glass: [[-0.78, 0.25, 0.35, 0.385], [-0.5, 0.292, 0.35, 0.535], [-0.28, 0.298, 0.35, 0.582], [0, 0.298, 0.35, 0.585], [0.2, 0.295, 0.35, 0.535], [0.54, 0.268, 0.33, 0.372]],
  roof: [[-0.52, 0.215, 0.53, 0.552], [-0.36, 0.236, 0.56, 0.594], [-0.12, 0.242, 0.57, 0.604], [0.06, 0.234, 0.565, 0.594], [0.15, 0.22, 0.55, 0.57]],
  pillars: [[[0.285, 0.375, 0.5], [0.222, 0.578, 0.12]], [[0.31, 0.385, -0.13], [0.236, 0.588, -0.15]], [[0.292, 0.388, -0.74], [0.222, 0.57, -0.46]]],
  side: 0.33, axle: 0.585, r: 0.132, front: 0.945, back: -0.94, lampY: 0.262, tailY: 0.315, belt: 0.386
};
const SUV: Car = {
  body: [[-0.975, 0.33, 0.2, 0.42], [-0.95, 0.375, 0.15, 0.462], [-0.8, 0.392, 0.13, 0.475], [-0.3, 0.398, 0.12, 0.475], [0.3, 0.396, 0.12, 0.465], [0.6, 0.39, 0.125, 0.448], [0.84, 0.372, 0.14, 0.415], [0.93, 0.34, 0.17, 0.375], [0.96, 0.28, 0.2, 0.33]],
  glass: [[-0.94, 0.3, 0.44, 0.6], [-0.86, 0.322, 0.44, 0.695], [-0.5, 0.326, 0.44, 0.72], [-0.05, 0.326, 0.44, 0.715], [0.16, 0.318, 0.44, 0.655], [0.46, 0.29, 0.42, 0.465]],
  roof: [[-0.93, 0.25, 0.7, 0.715], [-0.8, 0.27, 0.71, 0.738], [-0.4, 0.274, 0.715, 0.748], [-0.02, 0.268, 0.71, 0.736], [0.08, 0.25, 0.695, 0.712]],
  pillars: [[[0.306, 0.462, 0.42], [0.25, 0.715, 0.06]], [[0.334, 0.47, -0.17], [0.268, 0.73, -0.19]], [[0.334, 0.47, -0.62], [0.268, 0.73, -0.62]], [[0.312, 0.47, -0.93], [0.262, 0.71, -0.88]]],
  side: 0.364, axle: 0.6, r: 0.152, front: 0.935, back: -0.96, lampY: 0.352, tailY: 0.43, belt: 0.47
};

function car(c: Car, paint: Paint, more: G[] = []): G {
  const w = Math.max(...c.body.map((b) => b[1]));
  return merge([
    loft(sec(c.body, 4.6, 0.9), 'z', paint, 32),
    loft(sec(c.glass, 4.4, 0.74), 'z', P.glassDark, 28),
    loft(sec(c.roof, 4, 0.86), 'z', paint, 22),
    ...c.pillars.flatMap(([a, b]) => both((s) => tube([[s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]]], 0.017, 0.014, paint, 6))),
    // A dark belt low on the body, and the bumpers.
    loft(sec(c.body.map(([at, bw, lo, hi]): [number, number, number, number] => [at * 1.006, bw * 1.012, lo - 0.012, lo + (hi - lo) * 0.16]), 5, 1), 'z', P.black, 24),
    ...both((s) => [
      // Door seams, handles, a mirror.
      ...[0.36, -0.13, -0.56].map((z) => box(0.004, (c.belt - 0.14) * 0.86, 0.006, s * (w + 0.0005), 0.13 + (c.belt - 0.13) / 2, z, P.black)),
      ...[0.0, -0.46].map((z) => box(0.014, 0.014, 0.075, s * (w + 0.001), c.belt - 0.055, z, P.chrome)),
      ball(0.036, s * (w + 0.045), c.belt + 0.035, 0.36, paint, 0.8, 12),
      box(0.05, 0.012, 0.02, s * (w + 0.012), c.belt + 0.016, 0.37, P.black),
      box(0.045, 0.045, 0.004, s * (w + 0.045), c.belt + 0.036, 0.326, P.chrome),
      // Lamps that wrap round the corners.
      box(0.135, 0.048, 0.05, s * (w - 0.12), c.lampY, c.front - 0.032, P.headlight, 0, s * 0.42),
      box(0.145, 0.045, 0.04, s * (w - 0.115), c.tailY, c.back + 0.024, P.taillight, 0, s * -0.34),
      box(0.05, 0.02, 0.02, s * (w - 0.1), 0.165, c.front - 0.008, P.orange)
    ]),
    box(0.3, 0.062, 0.02, 0, c.lampY - 0.028, c.front + 0.016, P.black),
    ...[-0.018, 0, 0.018].map((y) => box(0.29, 0.006, 0.024, 0, c.lampY - 0.028 + y, c.front + 0.017, P.chrome)),
    box(0.21, 0.046, 0.012, 0, 0.17, c.front + 0.022, P.white),
    box(0.21, 0.046, 0.012, 0, c.tailY - 0.07, c.back - 0.014, P.white),
    rod(0.016, 0.06, 0.2, 0.115, c.back + 0.01, 'z', P.steel, 10),
    ...arches(w, [c.axle, -c.axle], c.r),
    ...wheels(c.side, [c.axle, -c.axle], c.r),
    ...more
  ]);
}

/** Every other section is enough for a car that is a few pixels long. */
const few = <T,>(rows: T[]) => rows.filter((_, i) => i % 3 === 0 || i === rows.length - 1);
const farWheels = (side: number, zs: number[], r: number, w = 0.1) => both((s) => zs.flatMap((z) => [rod(r, w, s * side, r, z, 'x', P.rubber, 9), rod(r * 0.6, w + 0.01, s * side, r, z, 'x', P.steel, 7)]));
/** The same car for far away: its shape, glass, lamps, and wheels. */
const farCar = (c: Car, paint: Paint, more: G[] = []): G =>
  merge([
    loft(sec(few(c.body), 4.6, 0.9), 'z', paint, 10), loft(sec(few(c.glass), 4.4, 0.74), 'z', P.glassDark, 8), loft(sec(few(c.roof), 4, 0.86), 'z', paint, 8),
    ...both((s) => [box(0.13, 0.05, 0.02, s * 0.24, c.lampY, c.front, P.headlight), box(0.13, 0.05, 0.02, s * 0.24, c.tailY, c.back, P.taillight)]), ...farWheels(c.side, [c.axle, -c.axle], c.r), ...more
  ]);
const farVan = (paint: Paint, more: G[] = []): G =>
  merge([loft(sec([[-1.13, 0.4, 0.14, 0.92], [0.44, 0.4, 0.12, 0.92], [0.8, 0.386, 0.12, 0.54], [1.1, 0.35, 0.16, 0.42]], 6, 0.94), 'z', paint, 10), box(0.63, 0.43, 0.02, 0, 0.72, 0.665, P.glassDark, -0.72), ...both((s) => [box(0.02, 0.23, 0.32, s * 0.395, 0.67, 0.36, P.glassDark), box(0.13, 0.075, 0.02, s * 0.27, 0.375, 1.09, P.headlight), box(0.045, 0.17, 0.02, s * 0.33, 0.5, -1.13, P.taillight)]), ...farWheels(0.355, [0.7, -0.72], 0.145), ...more]);

/** A tall body with a sloped front: vans, ambulances. */
function van(paint: Paint, more: G[] = []): G {
  const body = sec([[-1.13, 0.36, 0.16, 0.86], [-1.1, 0.395, 0.13, 0.92], [-0.6, 0.4, 0.12, 0.94], [0.2, 0.4, 0.12, 0.94], [0.44, 0.396, 0.12, 0.92], [0.62, 0.392, 0.12, 0.74], [0.8, 0.386, 0.12, 0.54], [1.0, 0.365, 0.14, 0.47], [1.1, 0.32, 0.17, 0.4]], 6.5, 0.92);
  return merge([
    loft(body, 'z', paint, 32),
    // The windscreen lies on the slope, and the side windows of the cab follow it.
    box(0.63, 0.43, 0.02, 0, 0.72, 0.665, P.glassDark, -0.72),
    ...both((s) => [
      box(0.01, 0.23, 0.32, s * 0.391, 0.67, 0.36, P.glassDark), box(0.006, 0.6, 0.006, s * 0.402, 0.5, 0.16, P.black), box(0.006, 0.6, 0.006, s * 0.402, 0.5, -0.5, P.black),
      box(0.018, 0.016, 0.09, s * 0.403, 0.5, 0.24, P.black), box(0.05, 0.1, 0.03, s * 0.45, 0.66, 0.56, P.black),
      box(0.13, 0.075, 0.06, s * 0.27, 0.375, 1.05, P.headlight, 0, s * 0.4), box(0.045, 0.17, 0.02, s * 0.33, 0.5, -1.13, P.taillight)
    ]),
    box(0.3, 0.07, 0.03, 0, 0.35, 1.1, P.black), box(0.74, 0.09, 0.06, 0, 0.175, 1.08, P.black), box(0.76, 0.09, 0.05, 0, 0.18, -1.13, P.black),
    box(0.006, 0.66, 0.006, 0, 0.54, -1.134, P.black), box(0.21, 0.046, 0.01, 0, 0.18, 1.115, P.white),
    ...arches(0.4, [0.7, -0.72], 0.145), ...wheels(0.355, [0.7, -0.72], 0.145), ...more
  ]);
}

const windows = (n: number, from: number, step: number, w: number, h: number, x: number, y: number, p: Paint) => both((s) => Array.from({ length: n }, (_, i) => box(0.012, h, w, s * x, y, from + i * step, p)));

function bus(): G {
  const L = 2.35;
  return merge([
    loft(sec([[-L, 0.46, 0.2, 1.16], [-L + 0.04, 0.495, 0.15, 1.21], [-1, 0.5, 0.14, 1.23], [1, 0.5, 0.14, 1.23], [L - 0.08, 0.497, 0.14, 1.22], [L, 0.46, 0.18, 1.17]], 9, 0.96), 'z', P.tintPaint, 36),
    ...windows(7, -1.95, 0.56, 0.5, 0.4, 0.497, 0.83, P.glassLit),
    box(0.88, 0.56, 0.02, 0, 0.8, L + 0.004, P.glassDark), box(0.8, 0.13, 0.02, 0, 1.135, L + 0.008, P.black), box(0.62, 0.075, 0.01, 0, 1.135, L + 0.02, P.lamp),
    box(0.8, 0.4, 0.02, 0, 0.86, -L - 0.002, P.glassDark),
    // Doors on the kerb side, with rubber edges.
    ...[1.78, -0.2].flatMap((z) => [box(0.014, 0.86, 0.5, 0.5, 0.6, z, P.glassDark), box(0.018, 0.88, 0.014, 0.501, 0.6, z, P.black), box(0.018, 0.88, 0.014, 0.501, 0.6, z + 0.255, P.black), box(0.018, 0.88, 0.014, 0.501, 0.6, z - 0.255, P.black)]),
    box(0.62, 0.11, 0.9, 0, 1.28, -0.9, P.white), box(0.62, 0.08, 0.6, 0, 1.265, 0.8, P.white),
    box(1.01, 0.03, 4.4, 0, 0.42, 0, P.white),
    ...both((s) => [box(0.17, 0.09, 0.03, s * 0.34, 0.32, L + 0.004, P.headlight), box(0.09, 0.2, 0.02, s * 0.4, 0.46, -L - 0.004, P.taillight), tube([[s * 0.46, 1.12, L - 0.02], [s * 0.58, 1.06, L + 0.13], [s * 0.58, 0.96, L + 0.13]], 0.012, 0.012, P.black, 6), box(0.07, 0.17, 0.03, s * 0.58, 0.88, L + 0.13, P.black)]),
    box(0.25, 0.05, 0.01, 0, 0.27, L + 0.01, P.white),
    ...arches(0.5, [1.35, -1.25], 0.2), ...wheels(0.45, [1.35, -1.25], 0.19, 0.12)
  ]);
}

function truck(): G {
  return merge([
    box(0.98, 1.06, 2.45, 0, 0.98, -0.5, P.white), box(0.985, 0.26, 2.456, 0, 1.04, -0.5, P.tint),
    ...both((s) => [box(0.02, 1.06, 0.03, s * 0.485, 0.98, -1.71, P.steel), box(0.02, 0.05, 2.45, s * 0.488, 0.47, -0.5, P.steel), box(0.03, 0.17, 1.1, s * 0.44, 0.3, -0.15, P.steelDark)]),
    box(0.006, 1, 0.01, 0, 0.98, -1.73, P.black),
    loft(sec([[0.8, 0.44, 0.28, 1.2], [0.84, 0.46, 0.24, 1.26], [1.2, 0.462, 0.22, 1.27], [1.42, 0.458, 0.22, 1.12], [1.56, 0.45, 0.22, 0.78], [1.62, 0.42, 0.25, 0.7]], 7, 0.94), 'z', P.tintPaint, 30),
    box(0.78, 0.44, 0.02, 0, 0.95, 1.515, P.glassDark, -0.36),
    ...both((s) => [box(0.012, 0.29, 0.38, s * 0.45, 0.94, 1.12, P.glassDark), box(0.006, 0.75, 0.006, s * 0.464, 0.66, 0.92, P.black), box(0.02, 0.018, 0.09, s * 0.466, 0.68, 0.98, P.black), box(0.17, 0.08, 0.04, s * 0.32, 0.42, 1.61, P.headlight), box(0.09, 0.07, 0.02, s * 0.38, 0.36, -1.75, P.taillight), box(0.06, 0.22, 0.04, s * 0.56, 0.96, 1.44, P.black), cyl(0.03, 0.03, 0.5, s * 0.4, 1.1, 0.77, P.chrome, 10)]),
    box(0.44, 0.24, 0.02, 0, 0.62, 1.6, P.black), ...[0, 1, 2, 3].map((i) => box(0.42, 0.014, 0.03, 0, 0.54 + i * 0.052, 1.605, P.chrome)),
    box(0.94, 0.13, 0.07, 0, 0.27, 1.6, P.steelDark), box(0.5, 0.12, 3.2, 0, 0.36, -0.15, P.black), box(0.25, 0.05, 0.01, 0, 0.27, 1.64, P.white),
    ...arches(0.46, [1.16], 0.19), ...wheels(0.42, [1.16, -0.95, -1.38], 0.18, 0.12)
  ]);
}

const bicycle = (): G[] => {
  const hub = (z: number) => [ring(0.128, 0.0095, 0, 0.137, z, P.rubber, 'x'), ring(0.117, 0.005, 0, 0.137, z, P.chrome, 'x'), rod(0.011, 0.05, 0, 0.137, z, 'x', P.steel, 8), ...Array.from({ length: 10 }, (_, i) => box(0.0015, 0.23, 0.0015, 0, 0, 0, P.chrome).rotateX((i / 10) * Math.PI).translate(0, 0.137, z))];
  const t = (a: [number, number, number], b: [number, number, number], r = 0.0085, p: Paint = P.tintPaint) => tube([a, b], r, r, p, 7);
  return [
    ...hub(0.215), ...hub(-0.205),
    t([0, 0.135, -0.03], [0, 0.35, -0.1]), t([0, 0.33, -0.092], [0, 0.345, 0.13]), t([0, 0.135, -0.03], [0, 0.315, 0.142]),
    ...both((s) => [t([s * 0.012, 0.137, -0.205], [s * 0.008, 0.135, -0.03], 0.005), t([s * 0.012, 0.137, -0.205], [0, 0.33, -0.094], 0.005), t([s * 0.012, 0.137, 0.215], [s * 0.01, 0.29, 0.155], 0.006), tube([[0, 0.395, 0.125], [s * 0.05, 0.4, 0.13], [s * 0.095, 0.39, 0.09]], 0.007, 0.007, P.chrome, 7), rod(0.011, 0.04, s * 0.092, 0.39, 0.092, 'x', P.rubber, 8), box(0.035, 0.008, 0.028, s * 0.045, 0.135 + s * 0.055, -0.03 + s * 0.02, P.black)]),
    t([0, 0.29, 0.155], [0, 0.398, 0.125]), t([0, 0.33, -0.095], [0, 0.4, -0.115], 0.007, P.steel),
    loft([{ at: -0.18, w: 0.034, lo: 0.4, hi: 0.418 }, { at: -0.13, w: 0.032, lo: 0.398, hi: 0.42 }, { at: -0.06, w: 0.012, lo: 0.4, hi: 0.416 }, { at: -0.04, w: 0.007, lo: 0.403, hi: 0.413 }], 'z', P.black, 12),
    rod(0.036, 0.006, 0.012, 0.135, -0.03, 'x', P.steel, 18)
  ];
};

/** A rider in cycling position: hips on the saddle, hands on the bar, feet on the pedals. */
function rider(hip: number, hands: [y: number, z: number], feet: [y: number, z: number], shirt: Paint): G[] {
  const neck: [number, number, number] = [0, hip + 0.235, 0.035];
  return [
    loft([{ at: hip - 0.02, w: 0.062, lo: -0.155, hi: -0.045 }, { at: hip + 0.04, w: 0.06, lo: -0.13, hi: -0.03 }, { at: hip + 0.13, w: 0.07, lo: -0.09, hi: 0.02 }, { at: hip + 0.2, w: 0.078, lo: -0.04, hi: 0.055 }, { at: hip + 0.235, w: 0.035, lo: -0.005, hi: 0.06 }], 'y', shirt, 16),
    tube([neck, [0, hip + 0.29, 0.055]], 0.022, 0.02, P.skin, 8), ball(0.043, 0, hip + 0.325, 0.065, P.skin, 1.22, 14), dome(0.054, 0, hip + 0.33, 0.055, P.white, 0.92, 16), box(0.07, 0.008, 0.03, 0, hip + 0.335, 0.11, P.black),
    ...both((s) => [
      tube([[s * 0.075, hip + 0.2, 0.01], [s * 0.1, hip + 0.09, 0.05], [s * 0.088, hands[0], hands[1]]], 0.021, 0.015, shirt, 8), ball(0.017, s * 0.088, hands[0] + 0.006, hands[1], P.skin, 1, 8),
      tube([[s * 0.036, hip, -0.1], [s * 0.048, hip - 0.02 - s * 0.03, 0.045 + s * 0.012], [s * 0.046, feet[0] + 0.03 + s * 0.045, feet[1] + s * 0.02]], 0.034, 0.019, P.steelDark, 9), box(0.034, 0.028, 0.09, s * 0.047, feet[0] + 0.012 + s * 0.045, feet[1] + 0.02 + s * 0.02, P.black)
    ])
  ];
}
const scooter = (): G[] => [
  ...[0.27, -0.24].flatMap((z) => [ring(0.075, 0.032, 0, 0.105, z, P.rubber, 'x'), rod(0.06, 0.05, 0, 0.105, z, 'x', P.chrome, 16)]),
  loft([{ at: -0.36, w: 0.045, lo: 0.27, hi: 0.34 }, { at: -0.26, w: 0.092, lo: 0.17, hi: 0.36 }, { at: -0.12, w: 0.095, lo: 0.14, hi: 0.35 }, { at: -0.05, w: 0.075, lo: 0.1, hi: 0.24 }, { at: 0.0, w: 0.1, lo: 0.1, hi: 0.13 }, { at: 0.13, w: 0.1, lo: 0.1, hi: 0.135 }], 'z', P.tintPaint, 22),
  loft([{ at: 0.1, w: 0.11, lo: 0.13, hi: 0.17 }, { at: 0.28, w: 0.115, lo: 0.165, hi: 0.215 }, { at: 0.46, w: 0.07, lo: 0.135, hi: 0.19 }, { at: 0.5, w: 0.045, lo: 0.13, hi: 0.17 }], 'y', P.tintPaint, 20),
  loft([{ at: -0.33, w: 0.05, lo: 0.345, hi: 0.385 }, { at: -0.2, w: 0.08, lo: 0.35, hi: 0.395 }, { at: -0.04, w: 0.05, lo: 0.335, hi: 0.37 }], 'z', P.black, 16),
  dome(0.082, 0, 0.12, 0.27, P.tintPaint, 1, 16).scale(0.62, 1, 1), tube([[0, 0.12, 0.27], [0, 0.5, 0.15]], 0.016, 0.014, P.steel, 8),
  ...both((s) => [tube([[0, 0.5, 0.15], [s * 0.07, 0.525, 0.145], [s * 0.135, 0.51, 0.1]], 0.011, 0.01, P.chrome, 7), rod(0.014, 0.055, s * 0.125, 0.512, 0.108, 'x', P.rubber, 8), tube([[s * 0.09, 0.52, 0.13], [s * 0.12, 0.6, 0.14]], 0.004, 0.004, P.chrome, 5), ball(0.026, s * 0.12, 0.61, 0.14, P.black, 0.8, 10)]),
  ball(0.045, 0, 0.47, 0.2, P.headlight, 1, 14), box(0.09, 0.035, 0.02, 0, 0.3, -0.372, P.taillight), rod(0.022, 0.2, 0.1, 0.13, -0.3, 'z', P.chrome, 10)
];

const carriage = (L: number, z: number, w: number, lo: number, hi: number, p: Paint) => loft(sec([[z - L / 2, w * 0.94, lo + 0.04, hi - 0.04], [z - L / 2 + 0.05, w, lo, hi], [z + L / 2 - 0.05, w, lo, hi], [z + L / 2, w * 0.94, lo + 0.04, hi - 0.04]], 7, 0.92), 'z', p, 28);

export const vehicles = {
  'car.sedan.far': () => farCar(SEDAN, P.tintPaint),
  'car.taxi.far': () => farCar(SEDAN, { ...P.yellow, rough: 0.22, metal: 0.2, kind: 'paint' }, [box(0.16, 0.055, 0.07, 0, 0.632, -0.12, P.lampCool)]),
  'car.suv.far': () => farCar(SUV, P.tintPaint),
  'car.van.far': () => farVan(P.tintPaint),
  'car.ambulance.far': () => farVan({ ...P.white, rough: 0.25, kind: 'paint' }, both((s) => box(0.01, 0.09, 1.62, s * 0.402, 0.42, -0.27, P.red))),
  'bus.far': () => merge([box(0.99, 1.06, 4.7, 0, 0.68, 0, P.tintPaint), ...both((s) => [box(0.02, 0.4, 3.9, s * 0.497, 0.83, -0.25, P.glassLit), box(0.17, 0.09, 0.03, s * 0.34, 0.32, 2.36, P.headlight), box(0.09, 0.2, 0.02, s * 0.4, 0.46, -2.36, P.taillight)]), box(0.88, 0.56, 0.02, 0, 0.8, 2.354, P.glassDark), box(1.01, 0.03, 4.4, 0, 0.42, 0, P.white), ...farWheels(0.45, [1.35, -1.25], 0.19, 0.12)]),
  'truck.far': () => merge([box(0.98, 1.06, 2.45, 0, 0.98, -0.5, P.white), box(0.985, 0.26, 2.456, 0, 1.04, -0.5, P.tint), box(0.92, 0.9, 0.7, 0, 0.72, 1.18, P.tintPaint), box(0.78, 0.4, 0.02, 0, 0.98, 1.54, P.glassDark), box(0.94, 0.13, 0.07, 0, 0.27, 1.56, P.steelDark), box(0.5, 0.12, 3.2, 0, 0.36, -0.15, P.black), ...both((s) => [box(0.17, 0.08, 0.04, s * 0.32, 0.42, 1.56, P.headlight)]), ...farWheels(0.42, [1.16, -0.95, -1.38], 0.18, 0.12)]),
  'car.sedan': () => car(SEDAN, P.tintPaint),
  'car.taxi': () => car(SEDAN, { ...P.yellow, rough: 0.22, metal: 0.2, kind: 'paint' }, [box(0.16, 0.055, 0.07, 0, 0.632, -0.12, P.lampCool), ...both((s) => Array.from({ length: 18 }, (_, i) => box(0.003, 0.018, 0.034, s * 0.378, 0.3 + (i % 2) * 0.018, -0.6 + i * 0.068, P.black)))]),
  'car.suv': () => car(SUV, P.tintPaint, both((s) => tube([[s * 0.24, 0.735, -0.78], [s * 0.245, 0.768, -0.7], [s * 0.245, 0.768, -0.15], [s * 0.24, 0.735, -0.05]], 0.009, 0.009, P.steel, 6))),
  'car.van': () => van(P.tintPaint),
  'car.ambulance': () => van({ ...P.white, rough: 0.25, kind: 'paint' }, [...both((s) => [box(0.006, 0.09, 1.62, s * 0.402, 0.42, -0.27, P.red), box(0.008, 0.2, 0.065, s * 0.397, 0.72, -0.2, P.red), box(0.008, 0.065, 0.2, s * 0.397, 0.72, -0.2, P.red), dome(0.05, s * 0.2, 0.94, 0.34, P.beacon, 1, 12)]), box(0.5, 0.035, 0.12, 0, 0.945, 0.34, P.black)]),
  bus,
  truck,
  tram: () => merge([...[-2.35, 2.35].flatMap((z) => [carriage(4.5, z, 0.5, 0.2, 1.36, P.tintPaint), ...windows(6, z - 1.75, 0.7, 0.6, 0.44, 0.494, 0.88, P.glassLit), box(0.5, 0.12, 1.6, 0, 1.42, z, P.steel)]), box(0.86, 0.98, 0.3, 0, 0.78, 0, P.black), ...both((s) => [box(0.86, 0.52, 0.02, 0, 0.92, s * 4.602, P.glassDark), box(0.6, 0.09, 0.02, 0, 1.25, s * 4.605, P.lamp), ...[0.3, -0.3].map((x) => box(0.15, 0.07, 0.03, x, 0.42, s * 4.6, s > 0 ? P.headlight : P.taillight))]), tube([[0, 1.46, 2.4], [0, 1.72, 2.8], [0, 1.98, 2.4]], 0.015, 0.015, P.steelDark, 6), box(0.62, 0.02, 0.05, 0, 1.99, 2.4, P.steelDark), box(0.9, 0.12, 8.9, 0, 0.16, 0, P.black)]),
  train: () => merge([...[-5, 0, 5].flatMap((z) => [carriage(4.85, z, 0.56, 0.36, 1.62, P.tintPaint), ...windows(7, z - 1.86, 0.62, 0.46, 0.38, 0.553, 1.14, P.glassLit), box(1.125, 0.05, 4.7, 0, 0.8, z, P.white), box(0.7, 0.1, 3.4, 0, 1.66, z, P.steel), box(0.8, 0.2, 4.1, 0, 0.27, z, P.black), ...[-1.6, 1.6].flatMap((dz) => both((s) => [rod(0.17, 0.09, s * 0.34, 0.17, z + dz - 0.24, 'x', P.steelDark, 18), rod(0.17, 0.09, s * 0.34, 0.17, z + dz + 0.24, 'x', P.steelDark, 18)]))]), loft(sec([[7.42, 0.52, 0.4, 1.58], [7.8, 0.5, 0.38, 1.42], [8.15, 0.42, 0.38, 1.05], [8.32, 0.3, 0.42, 0.76]], 5, 0.86), 'z', P.tintPaint, 28), box(0.68, 0.5, 0.02, 0, 1.2, 7.98, P.glassDark, -0.72), ...both((s) => box(0.14, 0.07, 0.05, s * 0.28, 0.68, 8.2, P.headlight, 0, s * 0.4))]),
  bicycle: () => merge(bicycle()),
  'bicycle.rider': () => merge([...bicycle(), ...rider(0.42, [0.4, 0.1], [0.1, -0.03], P.tintCloth)]),
  scooter: () => merge(scooter()),
  'scooter.rider': () => merge([...scooter(), ...rider(0.4, [0.52, 0.11], [0.14, 0.08], P.tintCloth)]),
  airplane: () => {
    const wing = (s: number, x0: number, x1: number, z0: number, z1: number, c0: number, c1: number, y0: number, y1: number) => loft([{ at: 0, w: 0.09, lo: -c0 / 2, hi: c0 / 2 }, { at: 0.5, w: 0.06, lo: (z1 - z0) / 2 - (c0 + c1) / 4, hi: (z1 - z0) / 2 + (c0 + c1) / 4 }, { at: 1, w: 0.03, lo: z1 - z0 - c1 / 2, hi: z1 - z0 + c1 / 2 }], 'y', P.steel, 16).rotateZ((-s * Math.PI) / 2).scale(x1 - x0, 1, 1).translate(s * x0, y0, z0).applyMatrix4(shear(s, (y1 - y0) / (x1 - x0), x0));
    return merge([
      loft(sec([[-5.4, 0.06, 2.0, 2.2], [-4.6, 0.3, 1.6, 2.26], [-3.2, 0.58, 1.12, 2.3], [-1.5, 0.7, 0.92, 2.32], [2.6, 0.7, 0.92, 2.32], [3.7, 0.6, 0.98, 2.2], [4.3, 0.4, 1.12, 1.98], [4.62, 0.12, 1.36, 1.66]], 2, 1), 'z', { ...P.white, rough: 0.25 }, 32),
      ...both((s) => [wing(s, 0.5, 5.2, 0.7, -1.6, 2.1, 0.7, 1.15, 1.5), wing(s, 0.15, 1.9, -4.5, -5.1, 1.0, 0.5, 2.05, 2.15), rod(0.32, 1.15, s * 1.95, 0.78, 0.65, 'z', P.white, 22), rod(0.25, 0.04, s * 1.95, 0.78, 1.22, 'z', P.black, 22), ball(0.09, s * 1.95, 0.78, 1.22, P.chrome, 1, 12), box(0.05, 0.3, 0.7, s * 1.95, 1.08, 0.5, P.steel), ...Array.from({ length: 22 }, (_, i) => box(0.012, 0.11, 0.075, s * 0.688, 1.78, -2.6 + i * 0.25, P.glassDark)), box(0.03, 0.9, 0.02, s * 0.7, 1.66, 2.95, P.steelDark)]),
      loft([{ at: 2.1, w: 0.07, lo: -5.2, hi: -3.4 }, { at: 3, w: 0.05, lo: -5.4, hi: -4.2 }, { at: 3.9, w: 0.03, lo: -5.7, hi: -4.9 }], 'y', P.tintPaint, 16),
      box(0.72, 0.2, 0.2, 0, 1.92, 4.16, P.glassDark, -0.5),
      ...[[0, 3], [0.62, -0.3], [-0.62, -0.3]].flatMap(([x, z]) => [cyl(0.045, 0.045, 0.72, x, 0.24, z, P.steel, 10), ...[0.1, -0.1].map((d) => rod(0.17, 0.1, x + d, 0.17, z, 'x', P.rubber, 18))])
    ]);
  },
  ship: () => merge([loft([{ at: -4.6, w: 1.1, lo: 0.3, hi: 1.35, round: 5 }, { at: -4.2, w: 1.28, lo: 0, hi: 1.35, round: 6 }, { at: 1.8, w: 1.3, lo: 0, hi: 1.35, round: 6 }, { at: 3.6, w: 0.95, lo: 0, hi: 1.45, round: 4 }, { at: 4.6, w: 0.35, lo: 0.25, hi: 1.6, round: 3 }, { at: 4.95, w: 0.05, lo: 0.7, hi: 1.66, round: 2 }], 'z', P.tintPaint, 30), box(2.3, 0.04, 8, 0, 1.36, -0.3, P.stoneDark), block(1.9, 1.3, 1.1, 0, 1.36, -3.7, P.white), block(2.3, 0.42, 0.8, 0, 2.66, -3.6, P.white), box(2.2, 0.2, 0.02, 0, 2.88, -3.19, P.glassDark), ...[1.6, 2, 2.4].map((y) => box(1.6, 0.12, 0.02, 0, y, -3.14, P.glassLit)), cyl(0.2, 0.23, 0.7, 0, 3.08, -3.9, P.red, 18), cyl(0.21, 0.21, 0.12, 0, 3.6, -3.9, P.black, 18), tube([[0, 3.08, -3.4], [0, 4, -3.4]], 0.02, 0.012, P.white, 6), ...both((s) => tube([[s * 1.2, 1.55, -3], [s * 1.2, 1.55, 2], [s * 0.85, 1.65, 3.6], [s * 0.2, 1.8, 4.7]], 0.014, 0.014, P.white, 5)), ...Array.from({ length: 16 }, (_, i) => container(i % 2 ? 0.51 : -0.51, 1.38 + Math.floor(i / 10) * 0.62, -2.3 + (Math.floor(i / 2) % 5) * 1.14, 0.98, 0.6, 1.1, [P.red, P.blue, P.orange, P.green, P.white][(i * 7) % 5]))]),
  /** A light rescue helicopter, parked or in the air. Its rotor stands still in the model. */
  helicopter: () => merge([
    loft(sec([[-0.62, 0.1, 0.5, 0.72], [-0.4, 0.27, 0.32, 0.86], [0, 0.36, 0.2, 0.93], [0.45, 0.36, 0.17, 0.9], [0.8, 0.29, 0.19, 0.72], [1.02, 0.14, 0.26, 0.48], [1.08, 0.05, 0.31, 0.4]], 2.5, 0.94), 'z', P.tintPaint, 30),
    loft(sec([[0.1, 0.345, 0.5, 0.885], [0.5, 0.35, 0.44, 0.895], [0.82, 0.27, 0.4, 0.7], [0.99, 0.15, 0.36, 0.5]], 2.6, 0.92), 'z', P.glassDark, 26).translate(0, 0.012, 0.03), ...both((s) => [box(0.02, 0.52, 0.03, s * 0.35, 0.58, 0.32, P.tintPaint), box(0.012, 0.26, 0.34, s * 0.352, 0.66, -0.12, P.glassDark), box(0.014, 0.3, 0.012, s * 0.366, 0.5, 0.09, P.black), box(0.012, 0.07, 0.95, s * 0.362, 0.36, -0.02, P.white)]),
    loft(sec([[-2.35, 0.035, 0.68, 0.76], [-1.4, 0.07, 0.6, 0.76], [-0.5, 0.15, 0.48, 0.8]], 2, 1), 'z', P.tintPaint, 18), loft([{ at: 0.45, w: 0.02, lo: -2.42, hi: -2.2 }, { at: 0.72, w: 0.035, lo: -2.45, hi: -2.12 }, { at: 1.18, w: 0.015, lo: -2.66, hi: -2.44 }], 'y', P.white, 12), box(0.72, 0.02, 0.16, 0, 0.72, -2.0, P.white), ring(0.2, 0.012, 0.05, 0.86, -2.4, P.steelDark, 'x'), box(0.012, 0.36, 0.035, 0.06, 0.86, -2.4, P.steelDark, 0.6), box(0.012, 0.36, 0.035, 0.06, 0.86, -2.4, P.steelDark, -0.97),
    loft(sec([[-0.5, 0.1, 0.86, 0.96], [-0.2, 0.17, 0.86, 1.04], [0.25, 0.13, 0.88, 1.0]], 3, 0.9), 'z', P.tintPaint, 18), cyl(0.03, 0.04, 0.16, 0, 1.0, 0, P.steelDark, 10), cyl(0.07, 0.08, 0.05, 0, 1.13, 0, P.steel, 12), ...[0, 1, 2, 3].map((k) => box(1.85, 0.014, 0.085, 1.0, 0, 0, P.black, 0.05, 0, -0.022).rotateY(k * 1.571 + 0.5).translate(0, 1.17, 0)), ...[0, 1, 2, 3].map((k) => box(0.12, 0.016, 0.088, 1.86, -0.02, 0, P.yellow, 0.05, 0, -0.022).rotateY(k * 1.571 + 0.5).translate(0, 1.17, 0)),
    ...both((s) => [tube([[s * 0.42, 0.03, -0.72], [s * 0.42, 0.02, 0.5], [s * 0.42, 0.05, 0.82], [s * 0.42, 0.13, 0.95]], 0.022, 0.02, P.steelDark, 8), tube([[s * 0.42, 0.02, 0.42], [s * 0.3, 0.16, 0.4], [s * 0.2, 0.26, 0.4]], 0.018, 0.018, P.steelDark, 6), tube([[s * 0.42, 0.02, -0.38], [s * 0.28, 0.2, -0.36], [s * 0.18, 0.38, -0.34]], 0.018, 0.018, P.steelDark, 6)]), ball(0.03, 0, 1.06, -0.32, P.beacon, 1, 8), ball(0.05, 0, 0.23, 0.72, P.headlight, 0.8, 10)
  ]),
  drone: () => merge([loft([{ at: -0.2, w: 0.07, lo: -0.035, hi: 0.03 }, { at: -0.1, w: 0.12, lo: -0.05, hi: 0.055 }, { at: 0.12, w: 0.11, lo: -0.05, hi: 0.05 }, { at: 0.22, w: 0.06, lo: -0.03, hi: 0.03 }], 'z', { ...P.tintPaint, kind: 'smooth' }, 22), ball(0.045, 0, -0.07, 0.19, P.black, 1, 14), rod(0.022, 0.03, 0, -0.07, 0.235, 'z', P.glassDark, 14), ...both((s) => [1, -1].flatMap((t) => [tube([[s * 0.08, 0.01, t * 0.1], [s * 0.24, 0.04, t * 0.26], [s * 0.34, 0.03, t * 0.34]], 0.018, 0.014, P.steelDark, 8), cyl(0.028, 0.032, 0.06, s * 0.34, 0.02, t * 0.34, P.black, 14), ...[0, 1].map((k) => box(0.36, 0.004, 0.026, 0, 0, 0, P.black, 0.16).rotateY(k * Math.PI + s * 0.7).translate(s * 0.34, 0.088, t * 0.34)), tube([[s * 0.34, 0.02, t * 0.34], [s * 0.36, -0.12, t * 0.35]], 0.008, 0.006, P.steelDark, 5), ball(0.009, s * 0.34, 0.012, t * 0.375, t > 0 ? P.lampCool : P.beacon, 1, 6)]))]),
  balloon: () => {
    const profile = Array.from({ length: 15 }, (_, i) => i / 14);
    const gores = 16;
    const parts: G[] = [];
    for (let g = 0; g < gores; g++) {
      const pos: [number, number, number][][] = profile.map((t) => {
        const y = 2.2 + 4.3 * t;
        const r = t < 0.12 ? 0.42 + t * 4.2 : 1.95 * Math.sqrt(Math.max(0, 1 - ((t - 0.6) / (t < 0.6 ? 0.78 : 0.402)) ** 2));
        return [0, 0.5, 1].map((k): [number, number, number] => { const a = ((g + k) / gores) * Math.PI * 2; const b = r * (k === 0.5 ? 1.035 : 1); return [Math.cos(a) * b, y, Math.sin(a) * b]; });
      });
      for (let i = 0; i + 1 < pos.length; i++) parts.push(strip(pos[i], pos[i + 1], g % 4 === 0 ? P.cloth : g % 4 === 2 ? { ...P.tintCloth, c: [0.62, 0.62, 0.66] } : P.tintCloth));
    }
    return merge([...parts, loft([{ at: 0, w: 0.3, lo: -0.3, hi: 0.3, round: 6 }, { at: 0.42, w: 0.33, lo: -0.33, hi: 0.33, round: 6 }], 'y', { ...P.wood, kind: 'fabric' }, 24), ring(0.33, 0.03, 0, 0.44, 0, P.woodDark), ...[0, 1, 2, 3].map((i) => tube([[Math.cos(i * 1.571 + 0.785) * 0.36, 0.42, Math.sin(i * 1.571 + 0.785) * 0.36], [Math.cos(i * 1.571 + 0.785) * 0.42, 2.25, Math.sin(i * 1.571 + 0.785) * 0.42]], 0.009, 0.006, P.black, 5)), cyl(0.09, 0.09, 0.2, 0, 1.15, 0, P.steel, 14), ball(0.1, 0, 1.55, 0, P.lamp, 2, 10)]);
  },
  biplane: () => merge([loft(sec([[-2.7, 0.04, 0.02, 0.2], [-1.8, 0.2, -0.16, 0.3], [-0.6, 0.35, -0.36, 0.4], [0.6, 0.4, -0.42, 0.4], [1.4, 0.4, -0.4, 0.36], [1.65, 0.34, -0.34, 0.3]], 2.6, 1), 'z', P.tintPaint, 28), ...[-0.34, 0.86].map((y) => loft([{ at: -2.7, w: 0.03, lo: 0.2, hi: 0.95 }, { at: -2.5, w: 0.05, lo: 0.05, hi: 1.0 }, { at: 2.5, w: 0.05, lo: 0.05, hi: 1.0 }, { at: 2.7, w: 0.03, lo: 0.2, hi: 0.95 }], 'y', { ...P.white, rough: 0.6, kind: 'fabric' }, 16).rotateZ(Math.PI / 2).translate(0, y, 0)), ...both((s) => [[1.9, 0.2], [1.9, 0.85], [0.32, 0.3], [0.32, 0.8]].map(([x, z]) => tube([[s * x, -0.32, z], [s * x, 0.84, z]], 0.022, 0.022, P.wood, 6))), ...both((s) => [tube([[s * 0.4, -0.32, 0.5], [s * 1.9, 0.84, 0.5]], 0.005, 0.005, P.steel, 4), tube([[s * 0.2, -0.36, 0.9], [s * 0.52, -0.82, 1]], 0.03, 0.025, P.steelDark, 6), ring(0.2, 0.055, s * 0.55, -0.86, 1, P.rubber, 'x'), rod(0.14, 0.05, s * 0.55, -0.86, 1, 'x', P.steel, 14)]), loft([{ at: -0.95, w: 0.03, lo: -2.75, hi: -2.2 }, { at: 0.95, w: 0.03, lo: -2.75, hi: -2.2 }], 'y', { ...P.white, kind: 'fabric' }, 12).rotateZ(Math.PI / 2).translate(0, 0.12, 0), loft([{ at: 0.1, w: 0.04, lo: -2.85, hi: -2.1 }, { at: 0.55, w: 0.035, lo: -2.9, hi: -2.3 }, { at: 0.8, w: 0.02, lo: -2.85, hi: -2.5 }], 'y', P.tintPaint, 14), ball(0.11, 0, -0.02, 1.72, P.chrome, 1, 14), box(1.75, 0.13, 0.04, 0, -0.02, 1.78, P.woodDark, 0, 0, 0.6), box(0.36, 0.17, 0.02, 0, 0.48, 0.1, P.glass, -0.5), ball(0.12, 0, 0.5, -0.25, P.woodDark, 1.1, 12)]),
  'cockpit.car': () => merge([box(1.6, 0.16, 0.3, 0, -0.36, -0.75, P.black), box(1.6, 0.03, 0.4, 0, -0.27, -0.78, P.steelDark), ring(0.17, 0.018, -0.28, -0.24, -0.55, P.black, 'z'), box(0.3, 0.02, 0.02, -0.28, -0.24, -0.55, P.black), box(0.24, 0.1, 0.01, 0.1, -0.24, -0.6, P.screen), box(0.05, 0.9, 0.06, -0.78, 0.05, -0.72, P.black, 0, 0, -0.2), box(0.05, 0.9, 0.06, 0.78, 0.05, -0.72, P.black, 0, 0, 0.2), box(1.5, 0.07, 0.1, 0, 0.46, -0.66, P.black), box(0.24, 0.07, 0.02, 0, 0.35, -0.62, P.chrome)]),
  'cockpit.bike': () => merge([tube([[-0.31, -0.34, -0.47], [-0.16, -0.31, -0.56], [0, -0.32, -0.58], [0.16, -0.31, -0.56], [0.31, -0.34, -0.47]], 0.016, 0.016, P.chrome, 9), ...both((s) => [rod(0.024, 0.12, s * 0.27, -0.335, -0.49, 'x', P.rubber, 10), tube([[s * 0.2, -0.32, -0.54], [s * 0.29, -0.33, -0.56]], 0.007, 0.006, P.steel, 6)]), tube([[0, -0.32, -0.58], [0, -0.62, -0.52]], 0.022, 0.024, P.tintPaint, 9), dome(0.032, 0.1, -0.31, -0.56, P.chrome, 1, 14)])
};

/** Raise a wing toward its tip. */
function shear(s: number, slope: number, x0: number) {
  return new Matrix4().set(1, 0, 0, 0, s * slope, 1, 0, -slope * x0, 0, 0, 1, 0, 0, 0, 0, 1);
}
/** Two rows of points as a strip with smooth normals. */
function strip(a: [number, number, number][], b: [number, number, number][], p: Paint): G {
  const g = tube([a[0], b[0]], 0.001, 0.001, p, 3);
  const pos: number[] = [];
  const nor: number[] = [];
  const n = (q: [number, number, number]) => new Vector3(q[0], (q[1] - 4.6) * 0.45, q[2]).normalize().toArray();
  for (let i = 0; i + 1 < a.length; i++) for (const q of [a[i], b[i], b[i + 1], a[i], b[i + 1], a[i + 1]]) { pos.push(...q); nor.push(...n(q)); }
  const count = pos.length / 3;
  const fill = (name: string, v: number[]) => g.setAttribute(name, new BufferAttribute(new Float32Array(v), 3));
  const same = (name: string) => { const s = g.attributes[name]; fill(name, Array.from({ length: count }, () => [s.getX(0), s.getY(0), s.getZ(0)]).flat()); };
  for (const name of ['color', 'mat', 'surf']) same(name);
  fill('position', pos);
  fill('normal', nor);
  return g;
}

/** A shipping container with ribbed walls and doors. */
export function container(x: number, y: number, z: number, w: number, h: number, l: number, p: Paint): G {
  const steel: Paint = { ...p, rough: 0.6, metal: 0.25, kind: 'metal' };
  const ribs = Math.round(l / 0.11);
  return merge([
    block(w * 0.96, h * 0.97, l * 0.98, x, y + h * 0.015, z, steel),
    ...both((s) => Array.from({ length: ribs }, (_, i) => box(w * 0.02, h * 0.86, 0.05, x + (s * w) / 2 - s * w * 0.012, y + h / 2, z - l / 2 + ((i + 0.5) * l) / ribs, steel))),
    ...both((s) => [box(w, 0.035, 0.035, x, y + (s > 0 ? h - 0.02 : 0.02), z + l / 2, steel), box(w, 0.035, 0.035, x, y + (s > 0 ? h - 0.02 : 0.02), z - l / 2, steel), box(0.035, h, 0.035, x + (s * w) / 2 - s * 0.017, y + h / 2, z + l / 2, steel), box(0.035, h, 0.035, x + (s * w) / 2 - s * 0.017, y + h / 2, z - l / 2, steel)]),
    ...[-0.3, -0.12, 0.12, 0.3].map((k) => cyl(0.008, 0.008, h * 0.86, x + k * w, y + h * 0.07, z + l / 2 + 0.008, P.steel, 6))
  ]);
}
