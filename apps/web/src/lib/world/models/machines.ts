/** Machines of a building site: a tower crane, a digger, a dump truck, cones, and a pile of soil. */
import { P, block, box, cone, lump, merge, rod, type Paint } from '../geo';

const yellow = P.yellow;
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
const tyres = (side: number, zs: number[], r: number, p: Paint = P.rubber) => zs.flatMap((z) => [1, -1].map((s) => rod(r, 0.26, s * side, r, z, 'x', p, 12)));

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
  excavator: () => merge([...[-0.62, 0.62].map((x) => block(0.36, 0.36, 2.1, x, 0, 0, P.rubber)), block(1.2, 0.26, 1.4, 0, 0.32, 0, P.steelDark), block(1.4, 0.62, 1.6, 0, 0.6, -0.1, yellow), block(0.7, 0.85, 0.8, -0.32, 0.95, 0.3, P.glassDark), box(0.74, 0.06, 0.86, -0.32, 1.83, 0.3, yellow), box(0.22, 0.28, 2.3, 0.3, 1.85, 1.45, yellow, -0.55), box(0.18, 0.22, 1.7, 0.3, 1.75, 2.75, yellow, 0.95), box(0.66, 0.5, 0.5, 0.3, 0.9, 3.15, P.steelDark, 0.4)]),
  'truck.dump': () => merge([block(1.1, 0.28, 3.5, 0, 0.42, 0, P.black), block(1.15, 1, 0.9, 0, 0.55, 1.35, P.orange), box(1, 0.42, 0.05, 0, 1.32, 1.82, P.glassDark), block(1.35, 0.8, 2.35, 0, 0.75, -0.55, yellow), lump(0.6, 0, 1.52, -0.55, P.soil, 0.45), ...tyres(0.55, [1.2, -0.7, -1.35], 0.33)]),
  cone: () => merge([cone(0.13, 0.42, 0, 0.03, 0, P.orange, 10), block(0.32, 0.04, 0.32, 0, 0, 0, P.orange), cone(0.085, 0.12, 0, 0.2, 0, P.white, 10)]),
  soil: () => lump(1.1, 0, 0.1, 0, P.soil, 0.55, 2, 0.35)
};
