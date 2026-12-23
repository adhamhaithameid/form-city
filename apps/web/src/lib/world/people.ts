/**
 * People. Every person is the same mesh with all the clothes and hair in it, and each instance shows only some of them.
 * So a crowd of many different people is one draw call. The shader moves the arms and the legs.
 */
import { BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { P, ball, box, cone, cyl, dome, merge, ring, type Paint } from './geo';
import { propMaterial } from './material';
import type { RGB, Uniforms } from './units';

/** Which limb a part belongs to. The shader turns legs at the hip and arms at the shoulder. */
const LIMB = { none: 0, legL: 1, legR: 2, armL: 3, armR: 4 };
/** Colour slots of a person. 0 keeps the colour of the part. */
const SLOT = { own: 0, skin: 1, top: 2, legs: 3, hair: 4 };
/** Things a person may have. A person is a sum of these. */
export const HAS = { shortHair: 1, longHair: 2, scarf: 4, cap: 8, bag: 16, skirt: 32, chair: 64, beard: 128, glasses: 256, bun: 512, tie: 1024 } as const;

const PALETTE: RGB[] = [
  // skin 0-5
  [0.95, 0.79, 0.66], [0.87, 0.67, 0.52], [0.78, 0.57, 0.42], [0.62, 0.43, 0.3], [0.45, 0.31, 0.22], [0.33, 0.23, 0.17],
  // tops 6-17
  [0.86, 0.3, 0.26], [0.95, 0.66, 0.24], [0.26, 0.5, 0.72], [0.2, 0.3, 0.46], [0.34, 0.58, 0.46], [0.93, 0.92, 0.88], [0.55, 0.38, 0.6], [0.88, 0.55, 0.6], [0.25, 0.26, 0.3], [0.7, 0.62, 0.48], [0.4, 0.66, 0.74], [0.6, 0.2, 0.3],
  // trousers 18-23
  [0.18, 0.23, 0.36], [0.13, 0.13, 0.15], [0.44, 0.38, 0.3], [0.38, 0.4, 0.44], [0.3, 0.4, 0.58], [0.62, 0.56, 0.46],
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
  if (hair === HAS.shortHair && rand() < 0.12) has |= HAS.tie;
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
const W = P.white;
const shoe: Paint = { c: [0.16, 0.14, 0.14] };

function personGeometry() {
  const b = (g: BufferGeometry, limb: number, has: number, slot: number) => bone(g, [limb, has, slot]);
  const { none, legL, legR, armL, armR } = LIMB;
  const { own, skin, top, legs, hair } = SLOT;
  return merge([
    // body
    b(cyl(0.1, 0.082, 0.27, 0, 0.3, 0, W, 9).scale(1, 1, 0.68), none, 0, top),
    b(dome(0.104, 0, 0.57, 0, W, 0.55, 9).scale(1.05, 1, 0.68), none, 0, top),
    b(cyl(0.083, 0.086, 0.05, 0, 0.27, 0, W, 9).scale(1, 1, 0.72), none, 0, legs),
    b(cyl(0.03, 0.034, 0.06, 0, 0.6, 0, W, 7), none, 0, skin),
    b(ball(0.074, 0, 0.705, 0, W, 1.12, 10), none, 0, skin),
    b(box(0.016, 0.022, 0.02, 0, 0.695, 0.074, W), none, 0, skin),
    ...[1, -1].flatMap((s) => [b(box(0.013, 0.015, 0.008, s * 0.026, 0.716, 0.07, P.black), none, 0, own), b(ball(0.015, s * 0.072, 0.7, 0, W, 1, 5), none, 0, skin)]),
    // legs and arms, one of each side
    ...[[legL, 1], [legR, -1]].flatMap(([l, s]) => [b(cyl(0.044, 0.032, 0.27, s * 0.046, 0.03, 0, W, 7), l, 0, legs), b(box(0.062, 0.045, 0.125, s * 0.046, 0.022, 0.024, shoe), l, 0, own)]),
    ...[[armL, 1], [armR, -1]].flatMap(([l, s]) => [b(cyl(0.032, 0.024, 0.22, s * 0.128, 0.36, 0, W, 6), l, 0, top), b(ball(0.028, s * 0.128, 0.345, 0, W, 1.1, 5), l, 0, skin)]),
    // hair and what is on the head
    b(dome(0.084, 0, 0.71, -0.008, W, 1.05, 10), none, HAS.shortHair, hair),
    b(box(0.13, 0.07, 0.05, 0, 0.7, -0.055, W), none, HAS.shortHair, hair),
    b(dome(0.086, 0, 0.71, -0.006, W, 1.08, 10), none, HAS.longHair, hair),
    b(box(0.15, 0.2, 0.05, 0, 0.64, -0.062, W), none, HAS.longHair, hair),
    b(dome(0.083, 0, 0.712, -0.006, W, 1.02, 10), none, HAS.bun, hair),
    b(ball(0.042, 0, 0.79, -0.05, W, 1, 7), none, HAS.bun, hair),
    b(ball(0.092, 0, 0.71, -0.014, W, 1.12, 10), none, HAS.scarf, hair),
    b(cone(0.125, 0.16, 0, 0.53, 0, W, 9), none, HAS.scarf, hair),
    b(ball(0.066, 0, 0.7, 0.024, W, 1.08, 9), none, HAS.scarf, skin),
    b(dome(0.09, 0, 0.735, 0, P.blue, 0.85, 9), none, HAS.cap, own),
    b(box(0.1, 0.014, 0.08, 0, 0.742, 0.1, P.blue), none, HAS.cap, own),
    b(box(0.09, 0.05, 0.03, 0, 0.655, 0.056, W), none, HAS.beard, hair),
    ...[1, -1].map((s) => b(ring(0.02, 0.004, s * 0.027, 0.716, 0.08, P.black, 'z'), none, HAS.glasses, own)),
    b(box(0.02, 0.14, 0.012, 0, 0.5, 0.072, P.red), none, HAS.tie, own),
    // what people carry and wear
    b(box(0.15, 0.19, 0.085, 0, 0.46, -0.11, P.orange), none, HAS.bag, own),
    b(box(0.11, 0.075, 0.03, 0, 0.42, -0.162, P.yellow), none, HAS.bag, own),
    b(cone(0.15, 0.3, 0, 0.07, 0, W, 10), none, HAS.skirt, legs),
    // a wheelchair
    ...[1, -1].flatMap((s) => [b(ring(0.16, 0.014, s * 0.16, 0.17, -0.02, P.black, 'x'), none, HAS.chair, own), b(ring(0.05, 0.014, s * 0.13, 0.055, 0.2, P.black, 'x'), none, HAS.chair, own), b(box(0.02, 0.02, 0.24, s * 0.13, 0.36, 0, P.steelDark), none, HAS.chair, own)]),
    b(box(0.26, 0.035, 0.24, 0, 0.215, 0, P.steelDark), none, HAS.chair, own),
    b(box(0.26, 0.25, 0.03, 0, 0.35, -0.13, P.blue), none, HAS.chair, own),
    b(box(0.18, 0.02, 0.08, 0, 0.05, 0.22, P.steelDark), none, HAS.chair, own)
  ]);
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
  float limbAngle() {
    float pose = iState.y;
    bool sitting = pose > 1.5 && pose < 2.5 || (int(iState.x) & ${HAS.chair}) != 0;
    float swing = sin(iState.z) * (pose < 0.5 ? 0.62 : 0.0);
    if (bone.x < 0.5) return 0.0;
    if (bone.x < 2.5) return sitting ? -1.45 : (bone.x < 1.5 ? swing : -swing);
    float arm = bone.x < 3.5 ? -swing : swing;
    if (pose > 2.5) return bone.x < 3.5 ? -1.1 + 0.35 * sin(iState.z) : -0.25;
    return sitting ? -0.6 : arm * 0.85;
  }
`;
const HIDE = `(bone.y > 0.5 && (int(iState.x) & int(bone.y)) == 0)`;

export function makePeople(uniforms: Uniforms, max: number) {
  const material = propMaterial(uniforms, {
    pars: PARS,
    normal: `if (bone.x > 0.5) objectNormal = aboutX(objectNormal, 0.0, limbAngle());`,
    vertex: /* glsl */ `
      if (${HIDE}) transformed = vec3(0.0, 0.3, 0.0);
      else {
        if (bone.x > 0.5) transformed = aboutX(transformed, bone.x < 2.5 ? 0.3 : 0.55, limbAngle());
        bool seat = iState.y > 1.5 && iState.y < 2.5;
        if (seat) transformed.y -= 0.06;
        if (iState.y < 0.5 && (int(iState.x) & ${HAS.chair}) == 0) transformed.y += abs(cos(iState.z)) * 0.016;
      }`,
    color: /* glsl */ `
      if (bone.z > 0.5) {
        int slot = int(bone.z) - 1;
        vColor.rgb = color / 0.92 * uPalette[int(slot == 0 ? iLook.x : slot == 1 ? iLook.y : slot == 2 ? iLook.z : iLook.w)];
      }
      vFade = iState.w;`
  });
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.uPalette = { value: PALETTE.map((c) => new Vector3(...c)) };
  };
  const geo = personGeometry();
  const look = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
  const state = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
  geo.setAttribute('iLook', look);
  geo.setAttribute('iState', state);
  const mesh = new InstancedMesh(geo, material, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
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
export type People = ReturnType<typeof makePeople>;
