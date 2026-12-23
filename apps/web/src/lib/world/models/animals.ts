/** Animals, with real proportions. Decoration only. Front is +z, and tint is the fur. */
import { Vector3 } from 'three';
import { P, ball, box, cone, leaves, loft, merge, tube, type Paint } from '../geo';

const fur: Paint = { ...P.tint, rough: 0.95, kind: 'fabric' };
const furDark: Paint = { ...P.tintDark, rough: 0.95, kind: 'fabric' };
const both = <T,>(f: (s: 1 | -1) => T[]): T[] => ([1, -1] as const).flatMap(f);
/** A leg with a joint, and a paw. */
const leg = (x: number, z: number, top: number, bend: number, r: number, p: Paint) => [tube([[x, top, z], [x, top * 0.5, z + bend], [x, 0.012, z]], r, r * 0.55, p, 7), ball(r * 0.85, x, 0.013, z + r * 0.6, p, 0.6, 8)];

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
  bird: () => merge([
    loft([{ at: -0.2, w: 0.022, lo: -0.004, hi: 0.008 }, { at: -0.1, w: 0.036, lo: -0.028, hi: 0.026 }, { at: 0, w: 0.05, lo: -0.045, hi: 0.04 }, { at: 0.1, w: 0.04, lo: -0.026, hi: 0.042 }, { at: 0.16, w: 0.03, lo: -0.008, hi: 0.046 }, { at: 0.21, w: 0.01, lo: 0.008, hi: 0.03 }], 'z', { ...P.white, kind: 'fabric' }, 18),
    cone(0.0095, 0.055, 0, -0.027, 0, P.yellow, 8).rotateX(Math.PI / 2).translate(0, 0.016, 0.235),
    ...both((s) => [
      ball(0.0042, s * 0.021, 0.03, 0.18, P.black, 1, 7),
      // A wing: arm, and long flight feathers.
      loft([{ at: 0, w: 0.01, lo: -0.07, hi: 0.07 }, { at: 0.24, w: 0.007, lo: -0.075, hi: 0.06 }, { at: 0.44, w: 0.005, lo: -0.07, hi: 0.02 }], 'y', { ...P.white, kind: 'fabric' }, 12).rotateZ((-s * Math.PI) / 2 + s * 0.22).translate(s * 0.03, 0.02, 0.02),
      leaves(11, 0.22, { ...P.white, c: [0.42, 0.44, 0.47], kind: 'fabric' }, (i) => ({ p: new Vector3(s * (0.16 + i * 0.036), 0.045 + i * 0.009, -0.02 - i * 0.004), dir: new Vector3(s * (0.1 + i * 0.075), 0.02, -1 + i * 0.05).normalize(), out: new Vector3(0, 1, 0) }), 12, 0.2)
    ]),
    leaves(7, 0.13, { ...P.white, kind: 'fabric' }, (i) => ({ p: new Vector3((i - 3) * 0.006, 0.002, -0.17), dir: new Vector3((i - 3) * 0.12, 0, -1).normalize(), out: new Vector3(0, 1, 0) }), 14, 0.24)
  ])
};
