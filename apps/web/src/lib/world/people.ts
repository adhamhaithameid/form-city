/**
 * People. Every person is the same mesh with all the clothes and hair in it, and each instance shows only some of them.
 * So a crowd of many different people is one draw call. The shader moves the arms and the legs.
 */
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshDepthMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import * as geo from './geo';
import { P, box, merge, rod, type Paint, type Section } from './geo';
import { plain } from './plain';
import { propMaterial } from './material';
import type { RGB, Uniforms } from './units';

/** Which limb a part belongs to. The shader turns it at the hip, the knee, the shoulder, and the elbow. */
const LIMB = { none: 0, legL: 1, legR: 2, armL: 3, armR: 4, shinL: 5, shinR: 6, foreL: 7, foreR: 8 };
const HIP = 0.352;
const KNEE = 0.192;
const SHOULDER = 0.562;
const ELBOW = 0.437;
/** Colour slots of a person. 0 keeps the colour of the part. */
const SLOT = { own: 0, skin: 1, top: 2, legs: 3, hair: 4 };
/** Things a person may have. A person is a sum of these. */
export const HAS = { shortHair: 1, longHair: 2, scarf: 4, cap: 8, bag: 16, skirt: 32, chair: 64, beard: 128, glasses: 256, bun: 512, tie: 1024, shirt: 2048 } as const;

const PALETTE: RGB[] = [
  // skin 0-5
  [0.95, 0.79, 0.66], [0.87, 0.67, 0.52], [0.78, 0.57, 0.42], [0.62, 0.43, 0.3], [0.45, 0.31, 0.22], [0.33, 0.23, 0.17],
  // tops 6-17
  [0.56, 0.2, 0.17], [0.74, 0.55, 0.26], [0.3, 0.42, 0.55], [0.15, 0.2, 0.31], [0.32, 0.42, 0.34], [0.86, 0.84, 0.79], [0.4, 0.32, 0.43], [0.72, 0.52, 0.52], [0.17, 0.17, 0.19], [0.6, 0.52, 0.41], [0.5, 0.6, 0.66], [0.42, 0.15, 0.2],
  // trousers 18-23
  [0.15, 0.19, 0.28], [0.1, 0.1, 0.11], [0.4, 0.34, 0.26], [0.32, 0.33, 0.35], [0.26, 0.34, 0.46], [0.56, 0.5, 0.4],
  // hair 24-30
  [0.08, 0.06, 0.06], [0.22, 0.14, 0.09], [0.42, 0.27, 0.15], [0.72, 0.56, 0.32], [0.6, 0.6, 0.62], [0.5, 0.22, 0.12], [0.14, 0.11, 0.1]
];

export interface Look {
  skin: number;
  top: number;
  legs: number;
  hair: number;
  has: number;
  size: number;
}
/** A look from a random source. It is decoration and says nothing about who answered. */
export function randomLook(rand: () => number): Look {
  const pick = (from: number, n: number) => from + Math.floor(rand() * n);
  const r = rand();
  const hair = r < 0.42 ? HAS.shortHair : r < 0.62 ? HAS.longHair : r < 0.76 ? HAS.scarf : r < 0.88 ? HAS.bun : HAS.shortHair | HAS.cap;
  let has: number = hair;
  if (rand() < 0.24) has |= HAS.bag;
  if (rand() < 0.16) has |= HAS.glasses;
  if ((hair & (HAS.longHair | HAS.scarf | HAS.bun)) !== 0 && rand() < 0.45) has |= HAS.skirt;
  if (hair === HAS.shortHair && rand() < 0.25) has |= HAS.beard;
  if (hair === HAS.shortHair && rand() < 0.12) has |= HAS.tie | HAS.shirt;
  if ((hair & HAS.scarf) === 0 && rand() < 0.38) has |= HAS.shirt;
  if (rand() < 0.03) has = (has | HAS.chair) & ~HAS.skirt;
  const child = rand() < 0.1 && (has & (HAS.beard | HAS.chair | HAS.tie)) === 0;
  return { skin: pick(0, 6), top: pick(6, 12), legs: pick(18, 6), hair: pick(24, 7), has, size: child ? 0.7 : 0.94 + rand() * 0.14 };
}

type Bone = [limb: number, has: number, slot: number];
const bone = (g: BufferGeometry, [limb, has, slot]: Bone) => {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([limb, has, slot], i * 3);
  g.setAttribute('bone', new BufferAttribute(a, 3));
  return g;
};
const cloth: Paint = { c: [0.92, 0.92, 0.92], rough: 0.95, kind: 'fabric' };
const flesh: Paint = { c: [0.92, 0.92, 0.92], rough: 0.55, kind: 'skin' };
const strand: Paint = { c: [0.92, 0.92, 0.92], rough: 0.5, kind: 'wood' };
const leather: Paint = { c: [0.13, 0.1, 0.085], rough: 0.42 };
const rows = (list: [y: number, w: number, back: number, front: number][], round = 2.2): Section[] => list.map(([at, w, lo, hi]) => ({ at, w, lo, hi, round }));

/** How much of a person there is. `far` is for someone who is a few pixels tall: few sides, and no small parts. `plain` has even less, for a phone or a weak computer. `speck` is for the whole city from above. */
export type Figure = 'near' | 'far' | 'plain' | 'speck';
function personGeometry(figure: Figure) {
  const far = figure !== 'near';
  const few = (n: number, least: number) => (far ? Math.max(least, Math.round(n * 0.4)) : n);
  const loft = (rows: Section[], axis: 'z' | 'y', p: Paint, seg: number) => geo.loft(far && rows.length > 5 ? rows.filter((_, i) => i % 2 === 0 || i === rows.length - 1) : rows, axis, p, few(seg, 5));
  const tube = (points: [number, number, number][], r0: number, r1: number, p: Paint, seg: number) => geo.tube(points, r0, r1, p, few(seg, 4));
  const ball = (r: number, x: number, y: number, z: number, p: Paint, sy: number, seg: number) => geo.ball(r, x, y, z, p, sy, few(seg, 5));
  const ring = (r: number, t: number, x: number, y: number, z: number, p: Paint, axis?: 'x' | 'y' | 'z') => (far ? geo.rod(r, t, x, y, z, 'x', p, 8) : geo.ring(r, t, x, y, z, p, axis));
  const b = (g: BufferGeometry, limb: number, has: number, slot: number) => bone(figure === 'plain' ? plain(g, 0.03) : figure === 'speck' ? plain(g, 0.13) : g, [limb, has, slot]);
  const { none } = LIMB;
  const { own, skin, top, legs, hair } = SLOT;
  const parts = [
    // A torso with a chest, a waist, and a hem that hangs over the hips.
    b(loft(rows([[0.325, 0.087, -0.066, 0.06], [0.35, 0.086, -0.065, 0.059], [0.4, 0.073, -0.05, 0.05], [0.44, 0.071, -0.046, 0.051], [0.5, 0.082, -0.051, 0.06], [0.545, 0.092, -0.052, 0.056], [0.575, 0.082, -0.044, 0.042], [0.592, 0.045, -0.032, 0.026], [0.6, 0.03, -0.028, 0.02]]), 'y', cloth, 16), none, 0, top),
    b(loft(rows([[0.3, 0.05, -0.05, 0.04], [0.325, 0.075, -0.056, 0.048], [0.36, 0.074, -0.053, 0.048]]), 'y', cloth, 14), none, 0, legs),
    b(geo.ring(0.031, 0.006, 0, 0.598, -0.004, { ...cloth, c: [0.75, 0.75, 0.75] }).scale(1, 1, 0.9), none, 0, top),
    // Neck and head: a jaw, cheeks, a brow, a nose, ears, eyes with whites, a mouth.
    b(loft(rows([[0.585, 0.024, -0.026, 0.018], [0.625, 0.021, -0.022, 0.018]]), 'y', flesh, 10), none, 0, skin),
    b(loft(rows([[0.606, 0.012, 0.012, 0.036], [0.613, 0.021, -0.012, 0.043], [0.627, 0.029, -0.034, 0.045], [0.645, 0.0335, -0.043, 0.044], [0.66, 0.035, -0.046, 0.043], [0.676, 0.0345, -0.045, 0.042], [0.69, 0.029, -0.038, 0.032], [0.7, 0.017, -0.022, 0.014], [0.704, 0.006, -0.01, 0.004]], 2.15), 'y', flesh, 16), none, 0, skin),
    b(loft(rows([[0.638, 0.0075, 0.038, 0.0545], [0.643, 0.0068, 0.038, 0.0545], [0.658, 0.0035, 0.038, 0.047]]), 'y', flesh, 7), none, 0, skin),
    b(box(0.02, 0.0035, 0.003, 0, 0.6285, 0.0445, { c: [0.55, 0.22, 0.2], rough: 0.5 }), none, 0, own)
  ];
  for (const s of [1, -1]) {
    const L = s > 0;
    const [thigh, shin, arm, fore] = L ? [LIMB.legL, LIMB.shinL, LIMB.armL, LIMB.foreL] : [LIMB.legR, LIMB.shinR, LIMB.armR, LIMB.foreR];
    parts.push(
      b(ball(0.0062, s * 0.0135, 0.6545, 0.0385, { c: [0.94, 0.93, 0.9], rough: 0.2 }, 0.75, 8), none, 0, own),
      b(ball(0.0033, s * 0.0135, 0.6545, 0.0433, { c: [0.1, 0.07, 0.05], rough: 0.1 }, 1, 6), none, 0, own),
      b(box(0.0145, 0.0026, 0.004, s * 0.0135, 0.6645, 0.0425, strand, 0, 0, s * -0.12), none, 0, hair),
      b(ball(0.0085, s * 0.0355, 0.6515, -0.003, flesh, 1.35, 7).scale(1, 1, 1), none, 0, skin),
      b(tube([[s * 0.041, HIP + 0.005, 0], [s * 0.043, 0.27, 0.005], [s * 0.043, KNEE, 0.003]], 0.0405, 0.0285, cloth, 11), thigh, 0, legs),
      b(ball(0.0285, s * 0.043, KNEE, 0.003, cloth, 1, 9), thigh, 0, legs),
      b(tube([[s * 0.043, KNEE + 0.004, 0.002], [s * 0.043, 0.13, -0.004], [s * 0.043, 0.032, -0.002]], 0.029, 0.0235, cloth, 10), shin, 0, legs),
      // A shoe with a sole and a heel.
      b(loft([{ at: -0.026, w: 0.014, lo: 0.008, hi: 0.04 }, { at: -0.012, w: 0.018, lo: 0.006, hi: 0.044 }, { at: 0.02, w: 0.019, lo: 0.006, hi: 0.034 }, { at: 0.052, w: 0.02, lo: 0.006, hi: 0.024 }, { at: 0.073, w: 0.011, lo: 0.008, hi: 0.018 }], 'z', leather, 10).translate(s * 0.043, 0, 0), shin, 0, own),
      b(loft([{ at: -0.028, w: 0.013, lo: 0, hi: 0.008 }, { at: -0.013, w: 0.0195, lo: 0, hi: 0.008 }, { at: 0.02, w: 0.02, lo: 0, hi: 0.007 }, { at: 0.052, w: 0.021, lo: 0, hi: 0.007 }, { at: 0.075, w: 0.012, lo: 0, hi: 0.008 }], 'z', { c: [0.42, 0.4, 0.37], rough: 0.85 }, 10).translate(s * 0.043, 0, 0), shin, 0, own),
      b(ball(0.0265, s * 0.0905, SHOULDER, -0.002, cloth, 0.95, 9), arm, 0, top),
      b(tube([[s * 0.0925, SHOULDER, -0.002], [s * 0.1, 0.5, -0.003], [s * 0.1025, ELBOW, -0.004]], 0.0255, 0.0195, cloth, 9), arm, 0, top),
      b(tube([[s * 0.1025, ELBOW + 0.004, -0.004], [s * 0.1035, 0.385, 0.002], [s * 0.104, 0.336, 0.006]], 0.02, 0.0155, cloth, 9), fore, 0, top),
      // A hand: a palm, the fingers, a thumb.
      b(loft(rows([[0.278, 0.004, 0, 0.012], [0.288, 0.0065, -0.004, 0.018], [0.31, 0.0075, -0.009, 0.021], [0.33, 0.008, -0.006, 0.018], [0.342, 0.0095, -0.004, 0.015]]), 'y', flesh, 8).translate(s * 0.104, 0, 0), fore, 0, skin),
      b(tube([[s * 0.102, 0.326, 0.016], [s * 0.1, 0.309, 0.028]], 0.0052, 0.004, flesh, 5), fore, 0, skin)
    );
  }
  parts.push(
    // Hair and what is on the head.
    b(loft(rows([[0.638, 0.034, -0.05, -0.012], [0.652, 0.0375, -0.052, -0.006], [0.672, 0.0385, -0.052, 0.03], [0.688, 0.0365, -0.049, 0.045], [0.704, 0.027, -0.036, 0.033], [0.713, 0.01, -0.014, 0.012]]), 'y', strand, 14), none, HAS.shortHair, hair),
    b(loft(rows([[0.505, 0.03, -0.062, -0.036], [0.54, 0.043, -0.066, -0.03], [0.6, 0.0425, -0.06, -0.012], [0.645, 0.041, -0.056, -0.002], [0.672, 0.0405, -0.054, 0.032], [0.69, 0.038, -0.05, 0.046], [0.707, 0.027, -0.036, 0.032], [0.716, 0.01, -0.014, 0.01]]), 'y', strand, 14), none, HAS.longHair, hair),
    b(loft(rows([[0.632, 0.033, -0.05, -0.016], [0.655, 0.0375, -0.052, 0.0], [0.676, 0.038, -0.052, 0.036], [0.692, 0.035, -0.047, 0.042], [0.706, 0.025, -0.034, 0.028], [0.713, 0.01, -0.014, 0.01]]), 'y', strand, 14), none, HAS.bun, hair),
    b(ball(0.021, 0, 0.698, -0.055, strand, 0.95, 11), none, HAS.bun, hair),
    // A headscarf: it goes round the face and falls on the shoulders.
    b(loft(rows([[0.505, 0.07, -0.062, 0.062], [0.545, 0.082, -0.06, 0.066], [0.585, 0.056, -0.05, 0.05], [0.607, 0.036, -0.045, 0.036]]), 'y', cloth, 16), none, HAS.scarf, hair),
    b(loft(rows([[0.6, 0.034, -0.046, 0.026], [0.625, 0.04, -0.056, 0.022], [0.655, 0.0425, -0.058, 0.026], [0.682, 0.041, -0.054, 0.043], [0.7, 0.032, -0.044, 0.038], [0.716, 0.012, -0.018, 0.012]]), 'y', cloth, 16), none, HAS.scarf, hair),
    b(loft(rows([[0.668, 0.0395, -0.051, 0.045], [0.684, 0.0395, -0.05, 0.045], [0.702, 0.031, -0.041, 0.036], [0.715, 0.012, -0.018, 0.012]]), 'y', { ...cloth, c: [0.16, 0.24, 0.4] }, 16), none, HAS.cap, own),
    b(loft([{ at: 0.03, w: 0.032, lo: 0.667, hi: 0.675 }, { at: 0.06, w: 0.03, lo: 0.666, hi: 0.671 }, { at: 0.082, w: 0.016, lo: 0.662, hi: 0.666 }], 'z', { ...cloth, c: [0.13, 0.2, 0.34] }, 12), none, HAS.cap, own),
    b(loft(rows([[0.603, 0.013, 0.012, 0.04], [0.612, 0.0235, -0.012, 0.0465], [0.628, 0.0305, -0.012, 0.0475], [0.64, 0.0345, -0.012, 0.035]]), 'y', strand, 12), none, HAS.beard, hair),
    ...[1, -1].flatMap((s) => [b(geo.ring(0.0098, 0.0012, s * 0.0138, 0.6545, 0.0465, P.black, 'z'), none, HAS.glasses, own), b(tube([[s * 0.0235, 0.6555, 0.0455], [s * 0.036, 0.6555, 0.0]], 0.001, 0.001, P.black, 4), none, HAS.glasses, own)]),
    b(rod(0.001, 0.009, 0, 0.6555, 0.0475, 'x', P.black, 5), none, HAS.glasses, own),
    b(loft(rows([[0.405, 0.002, 0.052, 0.058], [0.42, 0.0125, 0.053, 0.0595], [0.47, 0.0115, 0.058, 0.065], [0.51, 0.0095, 0.062, 0.0685], [0.548, 0.0065, 0.058, 0.065], [0.572, 0.0065, 0.046, 0.0555], [0.588, 0.0095, 0.031, 0.043]]), 'y', { ...cloth, c: [0.5, 0.12, 0.14] }, 8), none, HAS.tie, own),
    // An open collar with a white shirt under it, two lapels, and buttons.
    b(loft(rows([[0.36, 0.006, 0.05, 0.0555], [0.44, 0.009, 0.048, 0.055], [0.5, 0.014, 0.056, 0.0635], [0.545, 0.021, 0.05, 0.0595], [0.575, 0.023, 0.034, 0.047], [0.597, 0.021, 0.012, 0.028]]), 'y', { ...cloth, c: [0.93, 0.93, 0.91] }, 10), none, HAS.shirt, own),
    ...[1, -1].map((s) => b(loft([{ at: 0, w: 0.002, lo: 0, hi: 0.004 }, { at: 0.055, w: 0.0135, lo: 0, hi: 0.004 }, { at: 0.075, w: 0.008, lo: 0, hi: 0.004 }, { at: 0.1, w: 0.0095, lo: 0, hi: 0.004 }], 'y', { ...cloth, c: [0.74, 0.74, 0.74] }, 8).rotateX(-0.13).rotateZ(s * -0.17).translate(s * 0.009, 0.486, 0.0625), none, HAS.shirt, top)),
    ...[0.385, 0.415, 0.445].map((y) => b(ball(0.0026, 0.0075, y, 0.0555, P.black, 1, 6), none, HAS.shirt, own)),
    // A rucksack with a pocket and straps.
    b(loft(rows([[0.392, 0.052, -0.1, -0.046], [0.402, 0.06, -0.112, -0.046], [0.5, 0.058, -0.104, -0.046], [0.545, 0.044, -0.088, -0.046]], 4), 'y', { ...cloth, c: [0.72, 0.36, 0.14] }, 14), none, HAS.bag, own),
    b(box(0.082, 0.055, 0.022, 0, 0.435, -0.112, { ...cloth, c: [0.6, 0.29, 0.11] }), none, HAS.bag, own),
    ...[1, -1].map((s) => b(tube([[s * 0.05, 0.405, -0.06], [s * 0.078, 0.425, 0.0], [s * 0.066, 0.455, 0.05], [s * 0.056, 0.51, 0.0625], [s * 0.052, 0.558, 0.053], [s * 0.05, 0.592, 0.008], [s * 0.046, 0.56, -0.05]], 0.0068, 0.0068, { ...cloth, c: [0.36, 0.18, 0.08] }, 5), none, HAS.bag, own)),
    b(loft(rows([[0.085, 0.108, -0.1, 0.1], [0.09, 0.11, -0.102, 0.102], [0.2, 0.092, -0.082, 0.082], [0.31, 0.087, -0.068, 0.063], [0.355, 0.087, -0.066, 0.061], [0.405, 0.077, -0.054, 0.054]]), 'y', cloth, 18), none, HAS.skirt, legs),
    // A wheelchair: hand rims, spokes, casters, footrest, a seat, a back.
    ...[1, -1].flatMap((s) => [
      b(ring(0.118, 0.0085, s * 0.118, 0.126, -0.035, P.rubber, 'x'), none, HAS.chair, own), b(ring(0.104, 0.0035, s * 0.13, 0.126, -0.035, P.chrome, 'x'), none, HAS.chair, own),
      ...Array.from({ length: 6 }, (_, i) => b(box(0.002, 0.22, 0.002, 0, 0, 0, P.chrome).rotateX((i / 6) * Math.PI).translate(s * 0.118, 0.126, -0.035), none, HAS.chair, own)),
      b(ring(0.03, 0.0085, s * 0.09, 0.038, 0.15, P.rubber, 'x'), none, HAS.chair, own),
      b(tube([[s * 0.1, 0.45, -0.1], [s * 0.1, 0.25, -0.08], [s * 0.1, 0.24, 0.1], [s * 0.09, 0.07, 0.15], [s * 0.07, 0.066, 0.22]], 0.0068, 0.0068, P.steelDark, 6), none, HAS.chair, own),
      b(box(0.022, 0.012, 0.14, s * 0.108, 0.318, 0.0, P.black), none, HAS.chair, own), b(rod(0.009, 0.04, s * 0.1, 0.45, -0.115, 'z', P.rubber, 8), none, HAS.chair, own),
      b(box(0.05, 0.006, 0.05, s * 0.043, 0.066, 0.235, P.steelDark), none, HAS.chair, own)
    ]),
    b(box(0.19, 0.02, 0.19, 0, 0.243, 0.0, { ...cloth, c: [0.08, 0.09, 0.12] }), none, HAS.chair, own), b(box(0.19, 0.19, 0.012, 0, 0.35, -0.09, { ...cloth, c: [0.08, 0.09, 0.12] }), none, HAS.chair, own)
  );
  if (!far) return merge(parts);
  const size = new Vector3();
  return merge(parts.filter((g) => { g.computeBoundingBox(); g.boundingBox!.getSize(size); return Math.max(size.x, size.y, size.z) > (figure === 'speck' ? 0.12 : 0.03); }));
}

export const POSE = { walk: 0, stand: 1, sit: 2, talk: 3 } as const;

const PARS = /* glsl */ `
  attribute vec3 bone;
  attribute vec4 iLook;  // colours: skin, top, legs, hair
  attribute vec4 iState; // things, pose, step phase, fade
  uniform vec3 uPalette[${PALETTE.length}];
  vec3 aboutX(vec3 p, float y, float a) {
    float c = cos(a), s = sin(a);
    p.y -= y;
    return vec3(p.x, p.y * c - p.z * s + y, p.y * s + p.z * c);
  }
  // Turn a point or a direction with its limb. 'origin' is 1 for a point and 0 for a direction.
  vec3 posed(vec3 p, float origin) {
    float b = bone.x;
    if (b < 0.5) return p;
    float pose = iState.y, t = iState.z;
    bool chair = (int(iState.x) & ${HAS.chair}) != 0;
    bool sit = chair || (pose > 1.5 && pose < 2.5);
    bool left = b == 1.0 || b == 3.0 || b == 5.0 || b == 7.0;
    float s = left ? 1.0 : -1.0;
    float go = pose < 0.5 && !sit ? 1.0 : 0.0;
    if (b == 1.0 || b == 2.0 || b == 5.0 || b == 6.0) {
      // The knee bends while the leg swings forward, so the foot clears the ground.
      float hip = sit ? -1.5 : -0.46 * s * sin(t) * go;
      float knee = sit ? 1.45 : (0.06 + 0.95 * pow(max(0.0, s * cos(t)), 1.4)) * go;
      if (b > 4.5) p = aboutX(p, ${KNEE.toFixed(3)} * origin, knee);
      return aboutX(p, ${HIP.toFixed(3)} * origin, hip);
    }
    float arm = sit ? -0.55 : 0.42 * s * sin(t) * go;
    float elbow = sit ? -0.95 : -0.16 - (0.22 + 0.2 * max(0.0, -s * sin(t))) * go;
    if (pose > 2.5 && !chair) { arm = left ? -0.5 - 0.12 * sin(t) : -0.1; elbow = left ? -1.45 - 0.3 * sin(t * 1.7) : -0.7; }
    if (b > 6.5) p = aboutX(p, ${ELBOW.toFixed(3)} * origin, elbow);
    return aboutX(p, ${SHOULDER.toFixed(3)} * origin, arm);
  }
`;
const HIDE = `(bone.y > 0.5 && (int(iState.x) & int(bone.y)) == 0)`;

const POSED = /* glsl */ `
    if (${HIDE}) transformed = vec3(0.0, 0.3, 0.0);
    else {
      transformed = posed(transformed, 1.0);
      if (iState.y < 0.5 && (int(iState.x) & ${HAS.chair}) == 0) transformed.y += abs(cos(iState.z)) * 0.011 - 0.006;
      if (int(bone.y) != ${HAS.chair} && (int(iState.x) & ${HAS.chair}) != 0) transformed.y -= 0.075; // the person, with hair and glasses, sits down into the seat
    }`;

export function makePeople(uniforms: Uniforms, max: number, figure: Figure = 'near') {
  const material = propMaterial(uniforms, {
    pars: PARS,
    normal: `objectNormal = posed(objectNormal, 0.0);`,
    vertex: POSED,
    color: /* glsl */ `
      if (bone.z > 0.5) {
        int slot = int(bone.z) - 1;
        vColor.rgb = color / 0.92 * uPalette[int(slot == 0 ? iLook.x : slot == 1 ? iLook.y : slot == 2 ? iLook.z : iLook.w)];
      }
      vFade = iState.w;`
  });
  const compile = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.uPalette = { value: PALETTE.map((c) => new Vector3(...c)) };
  };
  const body = personGeometry(figure);
  const look = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
  const state = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
  body.setAttribute('iLook', look);
  body.setAttribute('iState', state);
  const mesh = new InstancedMesh(body, material, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  // The shadow must have the same pose and the same hidden parts, or each person casts the shadow of a wheelchair.
  const shadow = new MeshDepthMaterial({ side: DoubleSide });
  shadow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSED}`);
  };
  mesh.customDepthMaterial = shadow;
  material.addEventListener('dispose', () => shadow.dispose());
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const at = new Vector3();
  const scale = new Vector3();
  return {
    mesh,
    dress(i: number, l: Look) {
      look.setXYZW(i, l.skin, l.top, l.legs, l.hair);
      state.setX(i, l.has);
      look.needsUpdate = state.needsUpdate = true;
    },
    /** Put person `i` somewhere. `phase` moves the legs: a person who walks one step adds pi. */
    pose(i: number, x: number, y: number, z: number, yaw: number, size: number, pose: number, phase: number, fade = 0) {
      mesh.setMatrixAt(i, m.compose(at.set(x, y, z), q.setFromAxisAngle(up, yaw), scale.setScalar(size)));
      state.setY(i, pose);
      state.setZ(i, phase);
      state.setW(i, fade);
    },
    commit(count: number) {
      mesh.count = Math.min(count, max);
      mesh.instanceMatrix.needsUpdate = true;
      state.needsUpdate = true;
      mesh.boundingSphere = null;
    }
  };
}
