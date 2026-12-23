/** The inside of a building: the lobby and the rooms of the answers. */
import { P, ball, block, box, cyl, lump, merge, ring, rod } from '../geo';

export const interior = {
  counter: () => merge([block(2.4, 0.42, 0.55, 0, 0, 0, P.tint), box(2.55, 0.05, 0.68, 0, 0.445, 0, P.white), block(0.3, 0.26, 0.03, 0.6, 0.47, 0, P.black), box(0.27, 0.2, 0.01, 0.6, 0.61, -0.02, P.screen), ball(0.05, -0.7, 0.5, 0.1, P.yellow, 0.7, 8)]),
  sofa: () => merge([block(1.5, 0.17, 0.6, 0, 0.05, 0, P.tint), block(1.5, 0.4, 0.16, 0, 0.05, -0.3, P.tint), ...[-0.72, 0.72].map((x) => block(0.16, 0.3, 0.62, x, 0.05, 0, P.tint)), ...[-0.34, 0.34].map((x) => block(0.62, 0.07, 0.46, x, 0.22, 0.05, P.white))]),
  'plant.pot': () => merge([cyl(0.19, 0.14, 0.32, 0, 0, 0, P.white, 12), lump(0.32, 0, 0.72, 0, P.leaf, 1.2), lump(0.2, 0.18, 0.52, 0.1, P.leafDark, 1)]),
  lift: () => merge([block(1.7, 1.25, 0.1, 0, 0, -0.06, P.steel), ...[-0.31, 0.31].map((x) => block(0.58, 1.02, 0.04, x, 0, 0, P.chrome)), box(0.015, 1.02, 0.05, 0, 0.51, 0.005, P.black), box(0.4, 0.12, 0.03, 0, 1.13, 0.01, P.lamp), box(0.08, 0.2, 0.03, 0.73, 0.5, 0.01, P.black), ball(0.018, 0.73, 0.52, 0.03, P.lamp, 1, 5)]),
  door: () => merge([...[-0.62, 0.62].map((x) => block(0.1, 1.15, 0.16, x, 0, 0, P.white)), box(1.34, 0.1, 0.16, 0, 1.18, 0, P.white)]),
  rope: () => merge([...[-0.6, 0.6].flatMap((x) => [cyl(0.02, 0.02, 0.42, x, 0, 0, P.yellow, 8), cyl(0.1, 0.1, 0.02, x, 0, 0, P.yellow, 12), ball(0.035, x, 0.44, 0, P.yellow, 1, 7)]), box(0.62, 0.025, 0.025, -0.3, 0.33, 0, P.red, 0, 0, -0.18), box(0.62, 0.025, 0.025, 0.3, 0.33, 0, P.red, 0, 0, 0.18)]),
  'lamp.ceiling': () => merge([cyl(0.008, 0.008, 0.4, 0, 0, 0, P.black, 4), cyl(0.05, 0.26, 0.16, 0, -0.14, 0, P.tint, 14), cyl(0.22, 0.22, 0.02, 0, -0.15, 0, P.lamp, 14)]),
  pedestal: () => merge([block(0.5, 0.42, 0.5, 0, 0, 0, P.white), block(0.58, 0.05, 0.58, 0, 0.42, 0, P.stone)]),
  rug: () => merge([box(1, 0.012, 1, 0, 0.006, 0, P.tint), box(0.9, 0.014, 0.9, 0, 0.008, 0, P.white), box(0.84, 0.016, 0.84, 0, 0.009, 0, P.tint)]),
  desk: () => merge([box(1.3, 0.05, 0.6, 0, 0.31, 0, P.wood), ...[-0.58, 0.58].map((x) => block(0.05, 0.29, 0.54, x, 0, 0, P.steelDark)), block(0.42, 0.25, 0.03, 0, 0.37, -0.12, P.black), box(0.38, 0.19, 0.01, 0, 0.5, -0.1, P.screen)]),
  arrow: () => merge([rod(0.05, 0.5, 0, 0, 0, 'z', P.tint, 8), ring(0.16, 0.03, 0, 0, 0.3, P.tint, 'z')])
};
