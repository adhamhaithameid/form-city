/** Machines of a building site: a tower crane, a digger, a dump truck, cones, and a pile of soil. */
import { P, ball, block, box, cyl, loft, lump, merge, prism, ring, rod, tube, type Paint } from '../geo';

const yellow: Paint = { ...P.yellow, rough: 0.5, metal: 0.25, kind: 'metal' };
const both = <T,>(f: (s: 1 | -1) => T[]): T[] => ([1, -1] as const).flatMap(f);
const H = 24;
const JIB = 13;
const lattice = (): ReturnType<typeof box>[] => {
  const s = 0.45;
  const step = 1.5;
  const parts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => box(0.13, H, 0.13, x * s, H / 2, z * s, yellow));
  const a = Math.atan2(step, 2 * s);
  const len = Math.hypot(step, 2 * s);
  for (let y = 0, k = 0; y < H - 0.1; y += step, k++) {
    const g = k % 2 ? 1 : -1;
    for (const q of [1, -1]) parts.push(box(2 * s, 0.05, 0.05, 0, y, q * s, yellow), box(0.05, 0.05, 2 * s, q * s, y, 0, yellow), box(len, 0.045, 0.045, 0, y + step / 2, q * s, yellow, 0, 0, q * g * a), box(0.045, 0.045, len, q * s, y + step / 2, 0, yellow, q * g * a));
  }
  return parts;
};

const tracks = () => [
...both((s) => [
    // Tracks: a loop of plates round the wheels.
    ...Array.from({ length: 34 }, (_, i) => { const t = (i / 34) * 4.9; const at = t < 1.7 ? [0.02, -0.85 + t, 0] : t < 2.45 ? [0.17 - 0.17 * Math.cos(((t - 1.7) / 0.75) * Math.PI), 0.85 + 0.17 * Math.sin(((t - 1.7) / 0.75) * Math.PI), ((t - 1.7) / 0.75) * Math.PI] : t < 4.15 ? [0.34, 0.85 - (t - 2.45), Math.PI] : [0.17 + 0.17 * Math.cos(((t - 4.15) / 0.75) * Math.PI), -0.85 - 0.17 * Math.sin(((t - 4.15) / 0.75) * Math.PI), ((t - 4.15) / 0.75) * Math.PI + Math.PI]; return box(0.34, 0.035, 0.125, 0, 0, 0, P.steelDark).rotateX(-at[2]).translate(s * 0.62, at[0] + 0.018, at[1]); }),
    ...[-0.85, -0.5, -0.17, 0.17, 0.5, 0.85].map((z) => rod(Math.abs(z) > 0.8 ? 0.145 : 0.09, 0.2, s * 0.62, Math.abs(z) > 0.8 ? 0.18 : 0.11, z, 'x', P.steelDark, 16)), box(0.16, 0.16, 1.5, s * 0.62, 0.2, 0, yellow)
  ]),
  block(1, 0.18, 1, 0, 0.26, 0, P.steelDark),
];
const diggerBody = () => [
loft([{ at: -1.05, w: 0.58, lo: 0.52, hi: 1.05, round: 5 }, { at: -0.9, w: 0.66, lo: 0.48, hi: 1.12, round: 6 }, { at: 0.1, w: 0.66, lo: 0.48, hi: 1.1, round: 6 }, { at: 0.62, w: 0.62, lo: 0.48, hi: 0.72, round: 6 }], 'z', yellow, 24),
      ...Array.from({ length: 7 }, (_, i) => box(0.9, 0.02, 0.02, 0, 0.66 + i * 0.05, -1.06, P.black)),
      loft([{ at: 0.7, w: 0.31, lo: -0.1, hi: 0.66, round: 7 }, { at: 1.3, w: 0.31, lo: -0.1, hi: 0.62, round: 7 }, { at: 1.74, w: 0.28, lo: -0.06, hi: 0.46, round: 7 }], 'y', P.glassDark, 22).translate(-0.33, 0, 0), box(0.62, 0.05, 0.62, -0.33, 1.76, 0.2, yellow),
      ...[[-0.63, 0.66], [-0.03, 0.66], [-0.63, -0.08], [-0.03, -0.08]].map(([x, z]) => tube([[x, 0.7, z], [x * 0.98 - 0.006, 1.74, z * 0.72]], 0.022, 0.02, yellow, 6)), cyl(0.045, 0.045, 0.34, 0.4, 1.1, -0.72, P.steelDark, 12),
];
const BOOM = () => loft([{ at: 0, w: 0.1, lo: -0.13, hi: 0.13, round: 7 }, { at: 1.1, w: 0.1, lo: -0.02, hi: 0.36, round: 7 }, { at: 2.2, w: 0.09, lo: 0.1, hi: 0.3, round: 7 }], 'z', yellow, 18);
const STICK = () => loft([{ at: -0.35, w: 0.075, lo: -0.08, hi: 0.1, round: 7 }, { at: 0, w: 0.08, lo: -0.13, hi: 0.15, round: 7 }, { at: 1.35, w: 0.06, lo: -0.07, hi: 0.07, round: 7 }], 'z', yellow, 18);
/** The bucket, with its joint at zero. */
const BUCKET = () => [loft([{ at: -0.28, w: 0.28, lo: 0.8, hi: 1.12, round: 6 }, { at: -0.05, w: 0.3, lo: 0.62, hi: 1.16, round: 5 }, { at: 0.18, w: 0.3, lo: 0.66, hi: 1.05, round: 5 }], 'z', { ...P.steel, c: [0.4, 0.39, 0.37], rough: 0.6 }, 20).translate(0.28, 0, 2.95), ...[-0.2, -0.07, 0.07, 0.2].map((x) => prism(0.05, 0.05, 0.02, 0.02, 0.13, 0.28 + x, -0.13, 0, 0, P.steel).rotateX(Math.PI * 0.86).translate(0, 0.62, 3.1))].map((g) => g.translate(-0.28, -1.12, -2.9));
/** Where the joints of the arm are, on the digger. */
export const ARM = { x: 0.28, y: 0.85, z: 0.45, boom: 2.17, lift: 0.17, stick: 1.35 } as const;

const dumpCab = () => [
      box(0.7, 0.2, 3.6, 0, 0.5, 0, P.black),
      loft([{ at: 0.9, w: 0.5, lo: 0.42, hi: 1.38, round: 7 }, { at: 0.95, w: 0.53, lo: 0.38, hi: 1.44, round: 7 }, { at: 1.4, w: 0.53, lo: 0.36, hi: 1.44, round: 7 }, { at: 1.66, w: 0.52, lo: 0.36, hi: 1.12, round: 7 }, { at: 1.82, w: 0.5, lo: 0.38, hi: 0.86, round: 7 }], 'z', { ...P.orange, rough: 0.28, kind: 'paint' }, 28),
      box(0.88, 0.44, 0.02, 0, 1.17, 1.6, P.glassDark, -0.55), ...both((s) => [box(0.012, 0.32, 0.42, s * 0.526, 1.1, 1.25, P.glassDark), box(0.2, 0.09, 0.04, s * 0.35, 0.56, 1.82, P.headlight), box(0.07, 0.24, 0.05, s * 0.64, 1.1, 1.6, P.black), box(0.1, 0.08, 0.02, s * 0.4, 0.52, -1.82, P.taillight)]),
      box(0.5, 0.22, 0.02, 0, 0.7, 1.83, P.black), box(1.08, 0.15, 0.1, 0, 0.4, 1.82, P.steelDark),
      ...both((s) => [1.3, -0.75, -1.35].flatMap((z) => [ring(0.225, 0.095, s * 0.46, 0.32, z, P.rubber, 'x'), rod(0.21, 0.16, s * 0.46, 0.32, z, 'x', P.steel, 20), ...Array.from({ length: 8 }, (_, i) => ball(0.017, s * 0.545, 0.32 + Math.cos(i * 0.785) * 0.12, z + Math.sin(i * 0.785) * 0.12, P.chrome, 1, 6))]))
];
const dumpBed = () => [
      loft([{ at: 0.72, w: 0.5, lo: -1.75, hi: 0.78, round: 9 }, { at: 1.5, w: 0.62, lo: -1.85, hi: 0.82, round: 9 }], 'y', yellow, 26), ...both((s) => Array.from({ length: 6 }, (_, i) => box(0.05, 0.82, 0.07, s * 0.585, 1.1, -1.55 + i * 0.42, yellow, 0, 0, s * -0.15))), box(1.3, 0.06, 0.5, 0, 1.55, 0.95, yellow)
];
const dumpLoad = () => [lump(0.62, 0, 1.45, -0.5, P.soil, 0.4, 3, 0.3).scale(0.95, 1, 1.75).translate(0, 0, 0.3)];

export const machines = {
  'crane.mast': () => merge([...lattice(), block(2, 0.35, 2, 0, 0, 0, P.concrete)]),
  /** Turns about its own y axis. Its origin is the top of the mast. */
  'crane.head': () =>
    merge([
      block(1.1, 0.55, 1.1, 0, 0, 0, yellow), block(0.8, 0.85, 0.8, 0.55, -0.1, 0.85, P.glassDark),
      ...[-0.35, 0.35].flatMap((z) => [box(JIB, 0.08, 0.08, JIB / 2, 0.75, z, yellow), box(4.6, 0.08, 0.08, -2.3, 0.75, z, yellow)]),
      box(JIB, 0.08, 0.08, JIB / 2, 1.5, 0, yellow),
      ...Array.from({ length: 10 }, (_, i) => [-0.35, 0.35].flatMap((z) => [box(1.05, 0.045, 0.045, 0.7 + i * 1.25, 1.12, z / 2, yellow, 0, 0, 0.85), box(1.05, 0.045, 0.045, 1.32 + i * 1.25, 1.12, z / 2, yellow, 0, 0, -0.85)])).flat(),
      box(0.12, 4.2, 0.12, 0, 2.7, 0, yellow),
      box(12.6, 0.04, 0.04, 6, 3.15, 0, P.steelDark, 0, 0, -0.26), box(5.6, 0.04, 0.04, -2.2, 2.8, 0, P.steelDark, 0, 0, 0.72),
      ...[0, 1, 2].map((k) => block(0.55, 1.15, 0.95, -4.3 + k * 0.62, -0.1, 0, P.concrete)),
      box(0.03, 6, 0.03, 8.4, -2.3, 0, P.black), block(1.5, 0.5, 0.7, 8.4, -5.8, 0, P.steel)
    ]),
  /** The parts of a digger. Its arm has three joints: boom, stick, and bucket. `ARM` holds their places. */
  'digger.tracks': () => merge(tracks()),
  'digger.body': () => merge(diggerBody()),
  'digger.boom': () => merge([BOOM(), tube([[0, -0.06, 0.25], [0, 0.3, 0.95]], 0.045, 0.035, P.steelDark, 9), rod(0.07, 0.3, 0, 0, 0, 'x', P.steelDark, 12)]),
  'digger.stick': () => merge([STICK(), tube([[0, 0.16, -0.3], [0, 0.13, 0.5]], 0.04, 0.03, P.steelDark, 9), rod(0.06, 0.26, 0, 0, 0, 'x', P.steelDark, 12)]),
  'digger.bucket': () => merge(BUCKET()),
  excavator: () =>
    merge([
      ...tracks(), ...diggerBody(),
      // The arm: boom, stick, bucket, and the rams that move them.
      BOOM().rotateX(-0.62).translate(0.28, 0.85, 0.45), STICK().rotateX(1.02).translate(0.28, 2.28, 2.15),
      ...[[[0.28, 0.8, 0.75], [0.28, 1.75, 1.25]], [[0.28, 1.95, 1.15], [0.28, 2.52, 1.95]], [[0.28, 2.32, 2.05], [0.28, 1.42, 2.82]]].flatMap(([a, c]) => [tube([a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]] as [number, number, number][], 0.045, 0.045, P.steelDark, 10), tube([[(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], c] as [number, number, number][], 0.024, 0.024, P.chrome, 10)]),
      ...BUCKET().map((g) => g.translate(0.28, 1.12, 2.9))
    ]),
  'dump.body': () => merge([...dumpCab()]),
  /** The tipping bed. Its hinge at the back is its zero. */
  'dump.bed': () => merge(dumpBed().map((g) => g.translate(0, -0.72, 1.7))),
  'dump.load': () => merge(dumpLoad().map((g) => g.translate(0, -0.72, 1.7))),
  'truck.dump': () => merge([...dumpCab(), ...dumpBed(), ...dumpLoad()]),
  cone: () => merge([loft([{ at: 0.02, w: 0.115, lo: -0.115, hi: 0.115 }, { at: 0.42, w: 0.022, lo: -0.022, hi: 0.022 }], 'y', { ...P.orange, rough: 0.6 }, 20), ...[[0.14, 0.088, 0.068], [0.27, 0.058, 0.044]].map(([y, a, c]) => cyl(c + 0.002, a + 0.002, 0.085, 0, y, 0, { ...P.white, glow: 0.15 }, 20)), box(0.32, 0.025, 0.32, 0, 0.0125, 0, P.black)]),
  soil: () => merge([lump(1.1, 0, 0.05, 0, P.soil, 0.55, 4, 0.3), ...Array.from({ length: 9 }, (_, i) => lump(0.07 + (i % 3) * 0.03, Math.cos(i * 2.4) * (0.95 + (i % 2) * 0.25), 0.03, Math.sin(i * 2.4) * (0.95 + (i % 2) * 0.25), P.soil, 0.8, 1, 0.4))])
};
