/** Animals. Decoration only. Front is +z. */
import { P, ball, box, cone, cyl, merge } from '../geo';

const legs = (x: number, zs: number[], h: number, w = 0.032) => zs.flatMap((z) => [1, -1].map((s) => box(w, h, w, s * x, h / 2, z, P.tint)));
export const animals = {
  dog: () => merge([box(0.13, 0.13, 0.32, 0, 0.25, 0, P.tint), box(0.12, 0.14, 0.13, 0, 0.26, 0.14, P.tint), box(0.065, 0.13, 0.075, 0, 0.33, 0.21, P.tint, -0.5), box(0.1, 0.095, 0.115, 0, 0.38, 0.27, P.tint), box(0.056, 0.05, 0.075, 0, 0.36, 0.35, P.black), ...[1, -1].map((s) => box(0.03, 0.065, 0.038, s * 0.045, 0.44, 0.25, P.tintDark)), box(0.03, 0.03, 0.14, 0, 0.32, -0.21, P.tint, 0.7), ...legs(0.045, [0.12, -0.12], 0.19, 0.04)]),
  cat: () => merge([box(0.09, 0.1, 0.24, 0, 0.17, 0, P.tint), ball(0.062, 0, 0.27, 0.15, P.tint, 0.95, 8), ...[1, -1].map((s) => cone(0.022, 0.045, s * 0.034, 0.31, 0.15, P.tint, 4)), box(0.02, 0.2, 0.02, 0, 0.29, -0.13, P.tint, -0.25), box(0.03, 0.02, 0.02, 0, 0.255, 0.21, P.pink), ...legs(0.03, [0.09, -0.09], 0.13, 0.026)]),
  pigeon: () => merge([ball(0.055, 0, 0.09, 0, P.steel, 0.85, 7), ball(0.032, 0, 0.16, 0.055, P.steelDark, 1, 6), cone(0.01, 0.03, 0, 0.145, 0.09, P.orange, 4), box(0.045, 0.012, 0.09, 0, 0.09, -0.08, P.steelDark), ...[1, -1].map((s) => cyl(0.005, 0.005, 0.045, s * 0.018, 0, 0, P.orange, 4))]),
  bird: () => merge([box(0.09, 0.08, 0.34, 0, 0, 0, P.white), ball(0.055, 0, 0.03, 0.2, P.white, 1, 7), cone(0.018, 0.08, 0, -0.04, 0, P.orange, 5).rotateX(Math.PI / 2).translate(0, 0.02, 0.28), box(0.14, 0.015, 0.12, 0, 0, -0.21, P.steel), ...[1, -1].flatMap((s) => [box(0.32, 0.02, 0.15, s * 0.19, 0.05, 0.02, P.white, 0, 0, s * 0.3), box(0.3, 0.018, 0.1, s * 0.47, 0.08, -0.02, P.steelDark, 0, s * 0.25, s * -0.12)])])
};
