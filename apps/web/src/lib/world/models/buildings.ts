/**
 * Parts that dress an answer or its site. They never change the height of a body (ADR-0008).
 * Parts for a wall have a unit width of 1 on x, so the caller stretches them to the wall.
 */
import { CylinderGeometry } from 'three';
import { P, ball, block, box, cone, cyl, dome, lump, merge, painted, prism, ring, rod, type Paint } from '../geo';

const stripes = (n: number, y: number, z: number, d: number, tilt: number) => Array.from({ length: n }, (_, i) => box(1 / n, 0.035, d, -0.5 + (i + 0.5) / n, y, z, i % 2 ? P.white : P.tint, tilt));
/** A half cylinder that lies along z, 1 wide and 1 long. */
const barrel = (p: Paint) => painted(new CylinderGeometry(0.5, 0.5, 1, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), p);

export const buildings = {
  // roofs, for a body of width 1; the caller sets the size
  'roof.gable': () => {
    const slope = (s: number) => box(0.66, 0.06, 1.12, s * 0.27, 0.25, 0, P.tint, 0, 0, s * -0.78);
    return merge([slope(1), slope(-1), prism(0.98, 1, 0.02, 1, 0.5, 0, 0, 0, 0, P.plaster), box(0.08, 0.05, 1.14, 0, 0.5, 0, P.tintDark)]);
  },
  'roof.hip': () => merge([prism(1.12, 1.12, 0.34, 0.02, 1, 0, 0, 0, 0, P.tint), box(1.14, 0.06, 1.14, 0, 0, 0, P.white)]),
  'roof.barrel': () => merge([barrel(P.glassLit), ...[-0.48, -0.24, 0, 0.24, 0.48].map((z) => barrel(P.tint).scale(1.03, 1.03, 0.04).translate(0, 0, z))]),
  'roof.dome': () => merge([cyl(0.5, 0.52, 0.14, 0, 0, 0, P.stone, 20), dome(0.48, 0, 0.14, 0, P.tint, 0.85, 20), cyl(0.06, 0.07, 0.14, 0, 0.53, 0, P.stone, 8), cone(0.06, 0.16, 0, 0.67, 0, P.yellow, 8)]),
  'roof.sawtooth': () => merge([-0.33, 0, 0.33].flatMap((z) => [prism(1, 0.33, 1, 0.02, 0.24, 0, 0, z, -0.15, P.tint), box(0.9, 0.17, 0.02, 0, 0.11, z - 0.158, P.glassLit)])),
  'roof.crown': () => merge([block(0.8, 0.5, 0.8, 0, 0, 0, P.tint), block(0.56, 0.45, 0.56, 0, 0.5, 0, P.tintDark), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => block(0.07, 0.75, 0.07, x * 0.36, 0, z * 0.36, P.lampCool)), cyl(0.03, 0.06, 1.7, 0, 0.95, 0, P.steel, 7), ball(0.05, 0, 2.68, 0, P.beacon, 1, 6)]),
  parapet: () => merge([...[1, -1].flatMap((s) => [box(1.03, 1, 0.03, 0, 0.5, s * 0.5, P.tint), box(0.03, 1, 1.03, s * 0.5, 0.5, 0, P.tint)])]),
  // things on a roof
  chimney: () => merge([block(0.36, 1.1, 0.36, 0, 0, 0, P.brick), block(0.44, 0.09, 0.44, 0, 1.1, 0, P.stone), cyl(0.08, 0.09, 0.16, 0, 1.19, 0, P.orange, 8)]),
  tank: () => merge([...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => block(0.07, 0.5, 0.07, x * 0.32, 0, z * 0.32, P.steelDark)), cyl(0.52, 0.52, 0.85, 0, 0.5, 0, P.wood, 14), ...[0.62, 0.95, 1.25].map((y) => ring(0.525, 0.018, 0, y, 0, P.steelDark)), cone(0.58, 0.36, 0, 1.35, 0, P.woodDark, 14)]),
  ac: () => merge([block(0.95, 0.46, 0.7, 0, 0.06, 0, P.white), cyl(0.24, 0.24, 0.04, 0, 0.52, 0, P.steelDark, 12), box(0.8, 0.3, 0.02, 0, 0.3, 0.355, P.steel)]),
  solar: () => merge([-0.45, 0.45].flatMap((z) => [box(1.5, 0.04, 0.72, 0, 0.3, z, P.blue, 0.5), box(1.54, 0.02, 0.76, 0, 0.285, z, P.chrome, 0.5), block(0.05, 0.3, 0.05, 0.6, 0, z - 0.2, P.steel), block(0.05, 0.3, 0.05, -0.6, 0, z - 0.2, P.steel)])),
  'roof.garden': () => merge([box(1, 0.12, 1, 0, 0.06, 0, P.leaf), lump(0.2, 0.25, 0.28, 0.2, P.leaf), lump(0.24, -0.25, 0.3, -0.22, P.leafDark), lump(0.15, -0.24, 0.24, 0.26, P.leaf), box(0.36, 0.04, 0.12, 0.15, 0.24, -0.25, P.wood)]),
  helipad: () => merge([cyl(0.5, 0.5, 0.1, 0, 0, 0, P.steelDark, 24), ring(0.44, 0.012, 0, 0.105, 0, P.yellow), ...[-0.12, 0.12].map((x) => box(0.05, 0.012, 0.36, x, 0.107, 0, P.white)), box(0.22, 0.012, 0.05, 0, 0.107, 0, P.white)]),
  dish: () => merge([cyl(0.04, 0.05, 0.4, 0, 0, 0, P.steel, 6), dome(0.34, 0, -0.14, 0, P.white, 0.45, 12).rotateX(2.2).translate(0, 0.52, 0)]),
  // things on a wall
  balcony: () => merge([box(1, 0.09, 0.62, 0, 0, 0.31, P.white), box(1, 0.36, 0.03, 0, 0.23, 0.6, P.glass), box(1, 0.04, 0.05, 0, 0.42, 0.6, P.steelDark), ...[-0.5, 0.5].map((x) => box(0.02, 0.36, 0.6, x, 0.23, 0.31, P.glass))]),
  awning: () => merge([...stripes(8, 0, 0.42, 0.9, 0.42), box(1, 0.14, 0.02, 0, -0.24, 0.82, P.tint)]),
  canopy: () => merge([box(1, 0.1, 1.2, 0, 0, 0.6, P.tint), box(1.02, 0.03, 1.22, 0, -0.06, 0.6, P.lamp), ...[-0.44, 0.44].map((x) => cyl(0.03, 0.03, 1.02, x, -1.06, 1.1, P.chrome, 7))]),
  porch: () => merge([block(1.5, 0.12, 0.7, 0, 0, 0.35, P.stone), block(0.62, 0.92, 0.06, 0, 0.1, 0.02, P.woodDark), ball(0.03, 0.2, 0.5, 0.07, P.yellow, 1, 5), box(1.5, 0.08, 0.8, 0, 1.12, 0.36, P.tint), ...[-0.65, 0.65].map((x) => cyl(0.04, 0.04, 1, x, 0.12, 0.62, P.white, 7)), box(0.12, 0.14, 0.06, 0.45, 0.75, 0.05, P.lamp)]),
  columns: () => merge([block(1.06, 0.12, 0.7, 0, 0, 0.32, P.stone), ...[-0.42, -0.21, 0, 0.21, 0.42].flatMap((x) => [cyl(0.035, 0.042, 0.96, x, 0.12, 0.45, P.white, 10)]), box(1.06, 0.14, 0.66, 0, 1.15, 0.33, P.stone)]),
  pediment: () => merge([prism(1.08, 0.66, 0.02, 0.66, 0.5, 0, 0, 0.33, 0, P.stone), rod(0.09, 0.03, 0, 0.18, 0.67, 'z', P.tint, 14)]),
  steps: () => merge([0, 1, 2, 3].map((i) => block(1, 0.12, 0.34, 0, 0.12 * (3 - i), 0.17 + i * 0.34, i % 2 ? P.stone : P.stoneDark))),
  ladder: () => merge([...[-0.16, 0.16].map((x) => box(0.035, 1, 0.035, x, 0.5, 0.06, P.steelDark)), ...[0.1, 0.35, 0.6, 0.85].map((y) => box(0.32, 0.035, 0.035, 0, y, 0.06, P.steelDark))]),
  dock: () => merge([block(1, 0.98, 0.04, 0, 0, 0.02, P.steel), ...[0.2, 0.4, 0.6, 0.8].map((y) => box(0.98, 0.02, 0.05, 0, y, 0.03, P.steelDark)), box(1.1, 0.07, 0.4, 0, 1.08, 0.2, P.yellow)]),
  // things on a site
  smokestack: () => merge([cyl(0.3, 0.48, 6.4, 0, 0, 0, P.brick, 14), ...[5.2, 5.9].map((y) => cyl(0.36, 0.37, 0.24, 0, y, 0, P.white, 14)), cyl(0.36, 0.36, 0.12, 0, 6.4, 0, P.stoneDark, 14), ball(0.07, 0.34, 6.3, 0, P.beacon, 1, 6)]),
  containers: () => merge([[P.red, -0.6, 0, 0], [P.blue, 0.6, 0, 0], [P.orange, -0.1, 0.98, 0.06]].flatMap(([p, x, y, z]) => [block(1, 0.95, 2.4, x as number, y as number, z as number, p as Paint), ...[-0.8, -0.4, 0, 0.4, 0.8].map((dz) => block(1.03, 0.9, 0.05, x as number, (y as number) + 0.02, (z as number) + dz, p as Paint))])),
  'crane.harbor': () => merge([...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => box(0.18, 5, 0.18, x * 1.1, 2.5, z * 1.1, P.tint)), box(2.4, 0.2, 2.4, 0, 5, 0, P.tint), box(0.4, 0.3, 8, 0, 5.4, 1.6, P.tint), box(0.1, 2, 0.1, 0, 6.3, 0, P.tint), box(0.05, 0.05, 5.4, 0, 6.35, 2.6, P.steelDark, 0.33), box(0.7, 0.6, 0.7, 0, 5, 1.3, P.glassDark), box(0.03, 2.2, 0.03, 0, 4.2, 4.4, P.black), block(1, 0.6, 0.6, 0, 2.6, 4.4, P.blue)]),
  floodlight: () => merge([cyl(0.07, 0.12, 5.4, 0, 0, 0, P.steel, 7), box(1.2, 0.85, 0.12, 0, 5.6, 0.05, P.steelDark, 0.3), ...[-0.4, 0, 0.4].flatMap((x) => [5.42, 5.76].map((y) => box(0.28, 0.24, 0.04, x, y, 0.14, P.lampCool, 0.3)))]),
  stage: () => merge([block(4.4, 0.4, 2.6, 0, 0, 0, P.woodDark), ...[-2, 2].map((x) => block(0.14, 2.4, 0.14, x, 0.4, -1, P.steelDark)), box(4.5, 0.16, 2.6, 0, 2.9, -0.1, P.tint, 0.12), box(3.9, 1.8, 0.06, 0, 1.5, -1.1, P.screen), ...[-1.9, 1.9].map((x) => block(0.42, 0.95, 0.4, x, 0.4, 0.8, P.black))]),
  platform: () => merge([block(5.6, 0.32, 1.5, 0, 0, 0, P.concrete), box(5.6, 0.02, 0.12, 0, 0.33, 0.62, P.yellow), ...[-2, 0, 2].map((x) => block(0.1, 1.25, 0.1, x, 0.32, -0.2, P.steelDark)), box(5.4, 0.08, 1.5, 0, 1.62, -0.1, P.tint, 0.08), box(1, 0.05, 0.28, -1, 0.6, -0.3, P.wood), box(0.9, 0.3, 0.06, 1.1, 1.36, 0.2, P.screen)]),
  rails: () => merge([...[-0.36, 0.36].map((x) => box(0.06, 0.08, 8, x, 0.1, 0, P.steel)), ...Array.from({ length: 14 }, (_, i) => box(1.05, 0.07, 0.2, 0, 0.04, -3.7 + i * 0.57, P.woodDark))]),
  clock: () => merge([block(0.5, 2.7, 0.5, 0, 0, 0, P.stone), block(0.66, 0.16, 0.66, 0, 0, 0, P.stoneDark), block(0.72, 0.72, 0.72, 0, 2.6, 0, P.tint), ...[0, 1, 2, 3].map((i) => merge([rod(0.28, 0.02, 0, 0, 0.37, 'z', P.lampCool, 16), box(0.03, 0.2, 0.02, 0, 0.08, 0.385, P.black), box(0.14, 0.03, 0.02, 0.06, 0, 0.385, P.black)]).rotateY((i * Math.PI) / 2).translate(0, 2.96, 0)), prism(0.8, 0.8, 0.06, 0.06, 0.5, 0, 3.32, 0, 0, P.tint)]),
  lot: () => merge([...[-1, 1].map((x) => block(0.12, 1, 0.12, x * 0.9, 0, 0, P.wood)), box(2.3, 0.8, 0.08, 0, 1.15, 0, P.white), box(2, 0.1, 0.02, 0, 1.3, 0.05, P.steelDark), box(1.3, 0.08, 0.02, -0.3, 1.08, 0.05, P.steel)]),
  // a building under construction
  scaffold: () => merge([...[-0.5, 0, 0.5].flatMap((x) => [0.5, 0.62].map((z) => box(0.02, 1, 0.02, x, 0.5, z, P.steel))), box(1.02, 0.03, 0.14, 0, 0.98, 0.56, P.wood), box(1.02, 0.02, 0.02, 0, 0.55, 0.62, P.steel), box(1.12, 0.015, 0.015, 0, 0.5, 0.62, P.steel, 0, 0, 0.78)])
};
