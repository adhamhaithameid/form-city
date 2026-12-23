/** Things that stand on a street, a square, or in a park. Front is +z. */
import { P, ball, block, box, cone, cyl, dome, merge, prism, ring, rod, type Paint } from '../geo';

const bicycleParts = () => [ring(0.17, 0.016, 0, 0.18, 0.27, P.rubber, 'x'), ring(0.17, 0.016, 0, 0.18, -0.27, P.rubber, 'x'), box(0.03, 0.03, 0.34, 0, 0.36, 0.02, P.tint, 0.1), box(0.03, 0.27, 0.03, 0, 0.28, -0.1, P.tint, 0.25), box(0.03, 0.3, 0.03, 0, 0.3, 0.2, P.tint, -0.25), box(0.03, 0.03, 0.3, 0, 0.22, -0.02, P.tint, -0.55), box(0.22, 0.02, 0.02, 0, 0.47, 0.17, P.black), box(0.07, 0.03, 0.14, 0, 0.44, -0.15, P.black)];
const umbrella = (y: number, r: number) => [cyl(0.02, 0.02, y, 0, 0, 0, P.white, 6), cone(r, 0.32, 0, y - 0.1, 0, P.tint, 8), ball(0.03, 0, y + 0.22, 0, P.white, 1, 5)];

export const street = {
  lamp: () => merge([cyl(0.1, 0.13, 0.3, 0, 0, 0, P.steelDark, 8), cyl(0.045, 0.06, 3.3, 0, 0.2, 0, P.steelDark, 7), box(0.95, 0.05, 0.05, 0.42, 3.45, 0, P.steelDark), box(0.5, 0.07, 0.2, 0.75, 3.4, 0, P.steelDark), box(0.42, 0.03, 0.15, 0.75, 3.355, 0, P.lamp)]),
  'lamp.park': () => merge([cyl(0.09, 0.12, 0.2, 0, 0, 0, P.green, 8), cyl(0.04, 0.05, 1.95, 0, 0.15, 0, P.green, 7), ball(0.19, 0, 2.25, 0, P.lamp, 1, 10), cone(0.21, 0.14, 0, 2.37, 0, P.green, 8)]),
  'traffic.light': () =>
    merge([
      cyl(0.05, 0.07, 3.1, 0, 0, 0, P.steelDark, 7),
      box(1.5, 0.06, 0.06, 0.72, 3.05, 0, P.steelDark),
      ...[0.1, 1.4].flatMap((x) => [box(0.24, 0.66, 0.18, x, x > 1 ? 2.72 : 2.3, 0, P.black), ball(0.075, x, (x > 1 ? 2.72 : 2.3) + 0.21, 0.09, P.beacon, 1, 7), ball(0.075, x, x > 1 ? 2.72 : 2.3, 0.09, P.yellow, 1, 7), ball(0.075, x, (x > 1 ? 2.72 : 2.3) - 0.21, 0.09, P.green, 1, 7)])
    ]),
  bench: () => merge([...[-0.05, 0.08, 0.21].map((z) => box(1.1, 0.04, 0.1, 0, 0.26, z, P.wood)), ...[0.38, 0.5].map((y) => box(1.1, 0.08, 0.03, 0, y, -0.12, P.wood, -0.15)), ...[-0.42, 0.42].flatMap((x) => [block(0.05, 0.25, 0.3, x, 0, 0.08, P.steelDark), box(0.05, 0.36, 0.04, x, 0.4, -0.14, P.steelDark, -0.15)])]),
  bin: () => merge([cyl(0.15, 0.13, 0.4, 0, 0.05, 0, P.green, 10), cyl(0.17, 0.17, 0.05, 0, 0.45, 0, P.steelDark, 10), dome(0.16, 0, 0.5, 0, P.steelDark, 0.5, 10)]),
  'bus.shelter': () => merge([block(2.4, 0.08, 1, 0, 0, 0, P.concrete), ...[-1.1, 1.1].flatMap((x) => [block(0.06, 1.1, 0.06, x, 0.08, -0.4, P.steelDark), block(0.06, 1.1, 0.06, x, 0.08, 0.35, P.steelDark)]), box(2.5, 0.07, 1.1, 0, 1.2, 0, P.tint), box(2.1, 0.8, 0.03, 0, 0.62, -0.42, P.glass), box(1.4, 0.05, 0.3, -0.2, 0.32, -0.22, P.wood), box(0.04, 0.72, 0.55, 1.12, 0.62, -0.05, P.screen)]),
  'sign.stop': () => merge([cyl(0.025, 0.03, 1.2, 0, 0, 0, P.steel, 6), rod(0.2, 0.03, 0, 1.25, 0.03, 'z', P.red, 8), box(0.24, 0.05, 0.01, 0, 1.25, 0.05, P.white)]),
  'sign.way': () => merge([cyl(0.03, 0.04, 1.6, 0, 0, 0, P.steelDark, 6), box(0.7, 0.16, 0.03, 0.28, 1.45, 0.02, P.blue), box(0.7, 0.16, 0.03, -0.22, 1.22, 0.02, P.green, 0, 0.5), ball(0.05, 0, 1.63, 0, P.steelDark, 1, 6)]),
  bollard: () => merge([cyl(0.05, 0.06, 0.38, 0, 0, 0, P.steelDark, 8), cyl(0.054, 0.054, 0.04, 0, 0.28, 0, P.white, 8), dome(0.05, 0, 0.38, 0, P.steelDark, 0.8, 8)]),
  planter: () => merge([cyl(0.36, 0.28, 0.36, 0, 0, 0, P.stone, 10), cyl(0.31, 0.31, 0.03, 0, 0.35, 0, P.soil, 10), ball(0.3, 0, 0.55, 0, P.leaf, 0.85, 8), ...[0, 2, 4].map((a) => ball(0.06, Math.sin(a) * 0.22, 0.72, Math.cos(a) * 0.22, P.pink, 1, 5))]),
  'cafe.table': () => merge([cyl(0.26, 0.26, 0.03, 0, 0.3, 0, P.white, 12), ...umbrella(1.05, 0.72), ...[0, 2.1, 4.2].flatMap((a) => [cyl(0.1, 0.1, 0.03, Math.sin(a) * 0.45, 0.18, Math.cos(a) * 0.45, P.wood, 8), cyl(0.02, 0.03, 0.18, Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45, P.steelDark, 5)])]),
  postbox: () => merge([cyl(0.14, 0.14, 0.5, 0, 0.04, 0, P.red, 12), cyl(0.17, 0.17, 0.05, 0, 0, 0, P.black, 12), dome(0.16, 0, 0.54, 0, P.red, 0.5, 12), box(0.14, 0.025, 0.03, 0, 0.46, 0.13, P.black)]),
  'bike.rack': () => merge([...[-0.5, 0, 0.5].map((x) => ring(0.2, 0.018, x, 0.16, 0, P.chrome, 'x')), box(1.2, 0.03, 0.05, 0, 0.02, 0, P.steelDark), ...bicycleParts().map((g) => g.translate(0.25, 0, 0))]),
  hydrant: () => merge([cyl(0.07, 0.09, 0.26, 0, 0, 0, P.red, 8), dome(0.08, 0, 0.26, 0, P.red, 0.9, 8), rod(0.035, 0.24, 0, 0.18, 0, 'x', P.red, 7)]),
  newsstand: () => merge([block(1.1, 0.95, 0.8, 0, 0, 0, P.tint), box(1.35, 0.06, 1.1, 0, 1.0, 0.08, P.steelDark), box(0.85, 0.42, 0.03, 0, 0.62, 0.41, P.glassLit), ...[-0.3, 0, 0.3].map((x, i) => box(0.24, 0.16, 0.03, x, 0.24, 0.42, [P.yellow, P.white, P.pink][i]))]),
  stall: () =>
    merge([
      block(1.5, 0.36, 0.6, 0, 0, 0.1, P.wood),
      ...[-0.7, 0.7].flatMap((x) => [block(0.05, 1.05, 0.05, x, 0, 0.42, P.white), block(0.05, 1.25, 0.05, x, 0, -0.35, P.white)]),
      ...Array.from({ length: 6 }, (_, i) => box(0.27, 0.03, 1.05, -0.675 + i * 0.27, 1.16, 0.03, i % 2 ? P.white : P.tint, 0.2)),
      ...Array.from({ length: 8 }, (_, i) => ball(0.075, -0.6 + (i % 4) * 0.4, 0.41, i < 4 ? 0 : 0.22, [P.red, P.orange, P.leaf, P.yellow][i % 4], 1, 6))
    ]),
  fountain: () => merge([cyl(1.7, 1.8, 0.32, 0, 0, 0, P.stone, 20), cyl(1.52, 1.52, 0.03, 0, 0.29, 0, P.water, 20), cyl(0.16, 0.24, 0.85, 0, 0.2, 0, P.stone, 10), cyl(0.66, 0.24, 0.16, 0, 0.95, 0, P.stone, 14), cyl(0.58, 0.58, 0.02, 0, 1.1, 0, P.water, 14), cyl(0.02, 0.09, 0.6, 0, 1.08, 0, P.water, 7), ...Array.from({ length: 8 }, (_, i) => cyl(0.015, 0.035, 0.7, Math.sin((i * Math.PI) / 4) * 0.72, 0.3, Math.cos((i * Math.PI) / 4) * 0.72, P.water, 5))]),
  statue: () => merge([block(0.9, 0.5, 0.9, 0, 0, 0, P.stone), block(0.66, 0.5, 0.66, 0, 0.5, 0, P.stoneDark), cyl(0.12, 0.2, 0.8, 0, 1, 0, P.green, 8), ball(0.13, 0, 1.95, 0, P.green, 1.1, 8), box(0.07, 0.5, 0.07, 0.22, 1.9, 0, P.green, 0, 0, -0.5)]),
  fence: () => merge([...Array.from({ length: 9 }, (_, i) => prism(0.07, 0.03, 0.02, 0.03, 0.42, -0.9 + i * 0.225, 0, 0, 0, P.white)), box(2, 0.04, 0.02, 0, 0.12, -0.02, P.white), box(2, 0.04, 0.02, 0, 0.29, -0.02, P.white)]),
  flag: () => merge([cyl(0.025, 0.035, 2.6, 0, 0, 0, P.chrome, 7), ball(0.05, 0, 2.62, 0, P.yellow, 1, 6), box(0.8, 0.46, 0.02, 0.42, 2.32, 0, { ...P.tint, sway: 0.6 } as Paint)]),
  gate: () => merge([...[-1, 1].flatMap((s) => [block(0.9, 4.2, 0.9, s * 6.6, 0, 0, P.stone), block(1.15, 0.35, 1.15, s * 6.6, 0, 0, P.stoneDark), block(1.1, 0.2, 1.1, s * 6.6, 4.2, 0, P.stoneDark), ball(0.32, s * 6.6, 4.7, 0, P.lamp, 1, 10)]), box(14.4, 0.24, 0.6, 0, 5.45, 0, P.tint), box(12.4, 0.12, 0.4, 0, 3.05, 0, P.tintDark), box(12.4, 2.2, 0.14, 0, 4.25, 0, P.tint)]),
  'sign.board': () => merge([...[-1, 1].map((s) => block(0.14, 0.9, 0.14, s * 3.3, 0, -0.2, P.steelDark)), box(8.2, 1.9, 0.16, 0, 1.35, -0.12, P.tint, -0.45), box(8.5, 0.1, 0.2, 0, 2.24, -0.55, P.steelDark, -0.45)])
};
