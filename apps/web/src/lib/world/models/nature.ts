/** Trees, plants, and rocks. Tint colours the leaves. All stand on the ground at the origin. */
import { P, ball, box, cone, cyl, lump, merge, shade } from '../geo';

const trunk = (h: number, r = 0.1) => cyl(r * 0.65, r, h, 0, 0, 0, P.woodDark, 6);

export const nature = {
  'tree.broadleaf': () => merge([trunk(1.3), lump(0.95, 0, 1.95, 0, P.leafTint, 0.9), lump(0.62, 0.55, 1.6, 0.25, P.leafTint), lump(0.58, -0.5, 1.65, -0.25, P.leafTint), lump(0.52, 0.05, 2.6, -0.12, P.leafTint)]),
  'tree.round': () => merge([trunk(1.2, 0.08), lump(0.85, 0, 1.9, 0, P.leafTint, 1, 2, 0.12)]),
  'tree.oak': () => merge([trunk(1.2, 0.17), box(0.09, 0.8, 0.09, 0.3, 1.3, 0, P.woodDark, 0, 0, -0.7), box(0.09, 0.8, 0.09, -0.3, 1.3, 0.1, P.woodDark, 0, 0, 0.7), lump(1.15, 0, 2.1, 0, P.leafTint, 0.7), lump(0.85, 0.85, 1.85, 0.2, P.leafTint, 0.75), lump(0.85, -0.8, 1.9, -0.2, P.leafTint, 0.75), lump(0.8, 0.1, 1.9, 0.85, P.leafTint, 0.75), lump(0.75, 0, 2.75, -0.1, P.leafTint, 0.75)]),
  'tree.birch': () => merge([cyl(0.045, 0.07, 1.9, 0, 0, 0, P.white, 6), ...[0.4, 0.85, 1.3].map((y) => cyl(0.062, 0.066, 0.05, 0, y, 0, P.black, 6)), lump(0.55, 0, 2.0, 0, P.leafTint, 1.3), lump(0.4, 0.2, 2.7, 0.05, P.leafTint, 1.2)]),
  'tree.pine': () => merge([trunk(0.7), ...[[0.95, 1.25, 0.5], [0.76, 1.1, 1.2], [0.55, 1.0, 1.8], [0.32, 0.8, 2.4]].map(([r, h, y]) => shade(cone(r, h, 0, y, 0, { ...P.leafTint, sway: 0.4 }, 9), 0.55, 1.1))]),
  'tree.cypress': () => merge([trunk(0.4, 0.07), shade(ball(0.42, 0, 1.75, 0, { ...P.leafTint, sway: 0.4 }, 3.7, 9), 0.6, 1.1)]),
  'tree.palm': () =>
    merge([
      ...Array.from({ length: 7 }, (_, i) => cyl(0.075, 0.1, 0.42, Math.sin(i * 0.35) * 0.12, i * 0.4, 0, i % 2 ? P.wood : P.woodDark, 7)),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        const leaf = merge([box(0.24, 0.03, 0.8, 0, 0.1, 0.42, P.leafTint, -0.25), box(0.2, 0.03, 0.7, 0, 0.02, 1.08, P.leafTint, 0.35), box(0.12, 0.025, 0.5, 0, -0.28, 1.56, P.leafTint, 0.8)]);
        return leaf.rotateY(a).translate(0.1, 2.85, 0);
      }),
      ball(0.1, 0.18, 2.72, 0.1, P.woodDark, 1, 6),
      ball(0.1, 0.02, 2.72, -0.12, P.woodDark, 1, 6)
    ]),
  bush: () => merge([lump(0.42, 0, 0.3, 0, P.leafTint, 0.8), lump(0.3, 0.34, 0.22, 0.1, P.leafTint, 0.8), lump(0.28, -0.3, 0.2, -0.08, P.leafTint, 0.8)]),
  hedge: () => merge([shade(box(2, 0.6, 0.42, 0, 0.3, 0, P.leafTint), 0.7, 1.05), box(2.04, 0.08, 0.46, 0, 0.62, 0, P.leafTint)]),
  flowerbed: () =>
    merge([
      box(1.9, 0.14, 0.7, 0, 0.07, 0, P.stone),
      box(1.76, 0.06, 0.56, 0, 0.15, 0, P.soil),
      ...Array.from({ length: 14 }, (_, i) => {
        const [x, z] = [-0.78 + (i % 7) * 0.26, i < 7 ? -0.14 : 0.14];
        return merge([ball(0.1, x, 0.22, z, P.leaf, 0.8, 5), ball(0.065, x + 0.02, 0.33, z, [P.red, P.yellow, P.pink, P.white][(i * 5) % 4], 0.8, 5)]);
      })
    ]),
  grass: () => merge(Array.from({ length: 6 }, (_, i) => cone(0.05, 0.34 + (i % 3) * 0.08, Math.sin(i * 2.4) * 0.13, 0, Math.cos(i * 2.4) * 0.13, P.grass, 4))),
  rock: () => lump(0.5, 0, 0.18, 0, P.stone, 0.6, 1, 0.6),
  cloud: () => merge([[0, 0, 0, 9], [9, -1.5, 2, 6.5], [-9.5, -1.8, -1, 6.2], [4, 2.6, -2, 6.5], [-4, 1.6, 3, 6.4], [15.5, -2.6, 0, 4], [-15, -2.8, 1, 3.8]].map(([x, y, z, r]) => shade(ball(r!, x!, y!, z!, P.white, 0.62, 14), 0.8, 1.06))),
  reeds: () => merge(Array.from({ length: 7 }, (_, i) => cyl(0.012, 0.018, 0.7 + (i % 3) * 0.15, Math.sin(i * 2.1) * 0.16, 0, Math.cos(i * 2.1) * 0.16, P.grass, 4)))
};
