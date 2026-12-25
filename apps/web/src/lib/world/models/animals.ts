/** Animals, with real proportions. Decoration only. Front is +z, and tint is the fur. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { P, ball, box, cone, loft, merge, painted, tube, type Paint } from '../geo';
import type { RGB } from '../units';

const fur: Paint = { ...P.tint, rough: 0.95, kind: 'fabric' };
const furDark: Paint = { ...P.tintDark, rough: 0.95, kind: 'fabric' };
const both = <T,>(f: (s: 1 | -1) => T[]): T[] => ([1, -1] as const).flatMap(f);
/** A leg with a joint, and a paw. */
const leg = (x: number, z: number, top: number, bend: number, r: number, p: Paint) => [tube([[x, top, z], [x, top * 0.5, z + bend], [x, 0.012, z]], r, r * 0.55, p, 7), ball(r * 0.85, x, 0.013, z + r * 0.6, p, 0.6, 8)];

/** A gull: a light body, long narrow wings with black tips, and a white tail. Half a wing is an arm and a hand, as in real birds. */
export const GULL = { shoulder: [0.03, 0.022, 0.035] as const, arm: 0.22, tail: [0, 0.004, -0.15] as const, leg: [0.02, -0.03, -0.01] as const, high: 0.148 };
const GREY: RGB = [0.6, 0.63, 0.67];
type V = [number, number, number];
/** Flat feathers with a round end. Each goes from its own colour to the colour of its tip. */
function feathers(list: { p: V; dir: V; len: number; w: number; c: RGB; tip: RGB }[]) {
  const shape = [[0, 0.45], [0.18, 0.9], [0.55, 1], [0.8, 0.86], [0.94, 0.5], [1, 0.06]];
  const [pos, nor, col]: number[][] = [[], [], []];
  for (const f of list) {
    const d = new Vector3(...f.dir).normalize();
    const side = new Vector3(d.z, 0, -d.x).normalize();
    const up = new Vector3().crossVectors(d, side);
    if (up.y < 0) up.negate();
    const at = (k: number, s: number) => new Vector3(...f.p).addScaledVector(d, shape[k][0] * f.len).addScaledVector(side, (s * shape[k][1] * f.w) / 2).addScaledVector(up, (1 - s * s) * 0.004);
    for (let k = 0; k + 1 < shape.length; k++) for (const s of [-1, 0]) for (const [i, j] of [[k, s], [k, s + 1], [k + 1, s + 1], [k, s], [k + 1, s + 1], [k + 1, s]]) {
      const v = at(i, j);
      const n = up.clone().addScaledVector(side, j * 0.35).normalize();
      const t = Math.max(0, (shape[i][0] - 0.6) / 0.25);
      const shade = 0.93 + 0.07 * (1 - Math.abs(j));
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      col.push(...f.c.map((c, m) => (c + (f.tip[m] - c) * Math.min(1, t)) * shade));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  const done = painted(g, { ...P.white, rough: 0.9, kind: 'fabric' });
  done.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return done;
}
const BLACK: RGB = [0.06, 0.06, 0.07];
const WHITE: RGB = [0.95, 0.95, 0.93];
const down: Paint = { ...P.white, c: WHITE, rough: 0.95, kind: 'fabric' };
const gullBody = () => merge([
  loft([{ at: -0.2, w: 0.012, lo: -0.004, hi: 0.012 }, { at: -0.15, w: 0.03, lo: -0.022, hi: 0.02 }, { at: -0.07, w: 0.05, lo: -0.045, hi: 0.036 }, { at: 0.02, w: 0.06, lo: -0.055, hi: 0.044 }, { at: 0.09, w: 0.052, lo: -0.042, hi: 0.05 }, { at: 0.14, w: 0.038, lo: -0.018, hi: 0.058 }, { at: 0.18, w: 0.033, lo: 0.002, hi: 0.066 }, { at: 0.215, w: 0.027, lo: 0.012, hi: 0.06 }, { at: 0.235, w: 0.012, lo: 0.022, hi: 0.044 }], 'z', down, 22),
  loft([{ at: 0, w: 0.0105, lo: -0.008, hi: 0.009 }, { at: 0.03, w: 0.0085, lo: -0.007, hi: 0.0075 }, { at: 0.052, w: 0.006, lo: -0.01, hi: 0.004 }, { at: 0.06, w: 0.0025, lo: -0.013, hi: -0.004 }], 'z', { ...P.yellow, rough: 0.35 }, 12).translate(0, 0.031, 0.226),
  ball(0.0042, 0, 0.0225, 0.272, P.red, 1, 7),
  ...both((s) => [ball(0.0062, s * 0.0262, 0.044, 0.203, { ...P.yellow, rough: 0.15 }, 1, 10), ball(0.0042, s * 0.0292, 0.0445, 0.2055, P.black, 1, 8)])
]);
const gullTail = () => feathers(Array.from({ length: 9 }, (_, i) => ({ p: [(i - 4) * 0.005, 0.002 + (i % 2) * 0.002, -0.15] as V, dir: [(i - 4) * 0.075, 0, -1] as V, len: 0.13 - Math.abs(i - 4) * 0.004, w: 0.036, c: WHITE, tip: WHITE })));
/** From the shoulder to the wrist. */
const gullArm = (s: 1 | -1) => merge([
  tube([[0, 0, 0.012], [s * 0.1, 0.004, 0.034], [s * 0.225, 0, 0.012]], 0.019, 0.011, { ...P.white, c: GREY, rough: 0.95, kind: 'fabric' }, 9),
  feathers([
    ...Array.from({ length: 13 }, (_, i) => ({ p: [s * (i * 0.0185 - 0.01), -0.003, 0.012] as V, dir: [s * (0.02 + i * 0.008), -0.03, -1] as V, len: 0.165 - i * 0.0014, w: 0.034, c: GREY, tip: WHITE })),
    ...[0, 1].flatMap((r) => Array.from({ length: 11 }, (_, i) => ({ p: [s * (i * 0.0215 - 0.004 + r * 0.009), 0.004 + r * 0.004, 0.012 + r * 0.02] as V, dir: [s * 0.08, -0.05, -1] as V, len: 0.085 - r * 0.015, w: 0.034, c: GREY.map((c) => c * (1.05 + r * 0.05)) as RGB, tip: GREY.map((c) => c * 1.12) as RGB })))
  ])
]);
/** From the wrist to the tip. */
const gullHand = (s: 1 | -1) => merge([
  tube([[0, 0, 0.012], [s * 0.1, 0, 0.004], [s * 0.19, 0, -0.038]], 0.011, 0.004, { ...P.white, c: GREY, rough: 0.95, kind: 'fabric' }, 8),
  feathers([
    ...Array.from({ length: 10 }, (_, i) => {
      const a = 0.12 + (i / 9) ** 1.15 * 1.16;
      return { p: [s * i * 0.0185, -0.003 - i * 0.0004, 0.004 - i * 0.0042] as V, dir: [s * Math.sin(a), -0.01, -Math.cos(a)] as V, len: 0.158 + i * 0.0085, w: 0.032 - i * 0.0009, c: GREY.map((c) => c * (1 - i * 0.055)) as RGB, tip: i > 3 ? BLACK : WHITE };
    }),
    ...Array.from({ length: 8 }, (_, i) => ({ p: [s * i * 0.02, 0.004, 0.012 - i * 0.005] as V, dir: [s * (0.1 + i * 0.09), -0.03, -1] as V, len: 0.075, w: 0.03, c: GREY.map((c) => c * 1.08) as RGB, tip: GREY.map((c) => c * 1.1) as RGB }))
  ])
]);

export const animals = {
  dog: () => merge([
    loft([{ at: -0.17, w: 0.03, lo: 0.19, hi: 0.25 }, { at: -0.13, w: 0.045, lo: 0.165, hi: 0.27 }, { at: -0.03, w: 0.047, lo: 0.165, hi: 0.268 }, { at: 0.08, w: 0.056, lo: 0.14, hi: 0.275 }, { at: 0.14, w: 0.048, lo: 0.16, hi: 0.285 }, { at: 0.18, w: 0.03, lo: 0.2, hi: 0.29 }], 'z', fur, 18),
    tube([[0, 0.245, 0.13], [0, 0.3, 0.18], [0, 0.335, 0.2]], 0.043, 0.036, fur, 10),
    loft([{ at: 0.15, w: 0.025, lo: 0.325, hi: 0.37 }, { at: 0.19, w: 0.042, lo: 0.305, hi: 0.39 }, { at: 0.235, w: 0.037, lo: 0.305, hi: 0.378 }, { at: 0.265, w: 0.022, lo: 0.305, hi: 0.345 }, { at: 0.315, w: 0.017, lo: 0.305, hi: 0.336 }, { at: 0.325, w: 0.008, lo: 0.312, hi: 0.33 }], 'z', fur, 16),
    ball(0.0095, 0, 0.33, 0.325, P.black, 0.8, 8),
    ...both((s) => [ball(0.0055, s * 0.024, 0.356, 0.25, P.black, 1, 8), loft([{ at: 0, w: 0.016, lo: -0.004, hi: 0.004 }, { at: 0.03, w: 0.018, lo: -0.004, hi: 0.004 }, { at: 0.062, w: 0.004, lo: -0.002, hi: 0.002 }], 'y', furDark, 10).rotateX(Math.PI - 0.25).rotateZ(s * 0.35).translate(s * 0.036, 0.385, 0.195), ...leg(s * 0.034, 0.12, 0.2, -0.008, 0.019, fur), ...leg(s * 0.034, -0.12, 0.21, -0.03, 0.024, fur)]),
    tube([[0, 0.25, -0.16], [0, 0.29, -0.22], [0, 0.35, -0.24], [0, 0.39, -0.22]], 0.014, 0.006, fur, 7), tube([[0.044, 0.292, 0.16], [0, 0.276, 0.205], [-0.044, 0.292, 0.16], [0, 0.315, 0.135], [0.044, 0.292, 0.16]], 0.006, 0.006, P.red, 5)
  ]),
  cat: () => merge([
    loft([{ at: -0.11, w: 0.022, lo: 0.115, hi: 0.16 }, { at: -0.08, w: 0.032, lo: 0.1, hi: 0.178 }, { at: 0, w: 0.031, lo: 0.1, hi: 0.172 }, { at: 0.07, w: 0.03, lo: 0.1, hi: 0.18 }, { at: 0.11, w: 0.018, lo: 0.125, hi: 0.185 }], 'z', fur, 16),
    tube([[0, 0.16, 0.085], [0, 0.195, 0.115]], 0.025, 0.022, fur, 9), ball(0.034, 0, 0.215, 0.13, fur, 0.92, 14), ball(0.014, 0, 0.204, 0.158, fur, 0.8, 10), ball(0.0035, 0, 0.21, 0.171, P.pink, 0.8, 6),
    ...both((s) => [cone(0.012, 0.028, s * 0.02, 0.238, 0.126, furDark, 4), ball(0.0048, s * 0.013, 0.221, 0.16, { ...P.green, c: [0.6, 0.65, 0.15] }, 1, 7), ...leg(s * 0.02, 0.075, 0.12, -0.004, 0.011, fur), ...leg(s * 0.021, -0.075, 0.125, -0.018, 0.014, fur)]),
    tube([[0, 0.15, -0.105], [0, 0.17, -0.16], [0, 0.24, -0.18], [0.01, 0.29, -0.165]], 0.0095, 0.006, fur, 7)
  ]),
  pigeon: () => merge([
    loft([{ at: -0.09, w: 0.012, lo: 0.055, hi: 0.066 }, { at: -0.05, w: 0.024, lo: 0.046, hi: 0.078 }, { at: 0, w: 0.031, lo: 0.034, hi: 0.088 }, { at: 0.035, w: 0.024, lo: 0.042, hi: 0.095 }, { at: 0.05, w: 0.012, lo: 0.065, hi: 0.1 }], 'z', { ...P.steel, metal: 0.1, rough: 0.8 }, 16),
    tube([[0, 0.083, 0.032], [0, 0.112, 0.044]], 0.015, 0.012, { ...P.green, metal: 0.4, rough: 0.35 }, 8), ball(0.0145, 0, 0.122, 0.05, { ...P.steelDark, metal: 0.1 }, 1, 10), cone(0.0045, 0.016, 0, -0.008, 0, P.black, 6).rotateX(Math.PI / 2).translate(0, 0.12, 0.07),
    ...both((s) => [ball(0.0025, s * 0.0125, 0.125, 0.055, P.orange, 1, 6), loft([{ at: -0.08, w: 0.003, lo: 0.055, hi: 0.066 }, { at: 0, w: 0.006, lo: 0.045, hi: 0.084 }, { at: 0.03, w: 0.003, lo: 0.06, hi: 0.082 }], 'z', { ...P.steelDark, metal: 0.1 }, 10).translate(s * 0.03, 0, 0), tube([[s * 0.01, 0.038, 0], [s * 0.011, 0, 0.004]], 0.0025, 0.0022, P.pink, 5), box(0.011, 0.002, 0.02, s * 0.011, 0.001, 0.009, P.pink)])
  ]),
  /** A gull that glides, for the sky of the city. */
  bird: () => merge([gullBody(), gullTail(), ...both((s) => { const [x, y, z] = GULL.shoulder; return [gullArm(s).rotateZ(s * 0.14).translate(s * x, y, z), gullHand(s).rotateZ(s * -0.02).translate(s * (x + GULL.arm * 0.99), y + GULL.arm * 0.139, z)]; })]),
  // The gull that you fly: its parts turn by themselves (gullParts in lib/city/craft.ts).
  'gull.body': () => gullBody(),
  'gull.tail': () => gullTail(),
  'gull.armR': () => gullArm(1),
  'gull.armL': () => gullArm(-1),
  'gull.handR': () => gullHand(1),
  'gull.handL': () => gullHand(-1),
  /** The wings of a gull that stands: folded on its back, with the black tips over the tail. */
  'gull.folded': () => merge(both((s) => [
    loft([{ at: -0.13, w: 0.008, lo: -0.02, hi: 0.018 }, { at: -0.06, w: 0.013, lo: -0.034, hi: 0.03 }, { at: 0.03, w: 0.017, lo: -0.036, hi: 0.036 }, { at: 0.085, w: 0.012, lo: -0.02, hi: 0.03 }, { at: 0.1, w: 0.004, lo: -0.004, hi: 0.016 }], 'z', { ...P.white, c: GREY, kind: 'fabric' }, 14).rotateZ(s * -0.32).translate(s * 0.046, 0.014, 0.01),
    feathers([0, 1, 2, 3].map((i) => ({ p: [s * (0.042 - i * 0.004), 0.016 + i * 0.006, -0.06 - i * 0.01], dir: [s * -0.13, 0.04, -1], len: 0.2 - i * 0.025, w: 0.024, c: [0.2, 0.2, 0.22], tip: [0.07, 0.07, 0.08] })))
  ])),
  'gull.leg': () => merge([tube([[0, 0, 0], [0.004, -0.05, -0.012], [0, -0.115, 0.004]], 0.0075, 0.005, P.orange, 7), ...[-0.5, 0, 0.5].map((a) => tube([[0, -0.113, 0.002], [Math.sin(a) * 0.05, -0.118, Math.cos(a) * 0.05]], 0.0045, 0.0025, P.orange, 5)), feathers([{ p: [0, -0.1165, 0], dir: [0, 0, 1], len: 0.045, w: 0.05, c: P.orange.c, tip: P.orange.c }])])
};
