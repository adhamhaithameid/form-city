/**
 * What makes a body look like a building: roofs, balconies, shop fronts, and the things on its site. And all the signs.
 * Pure. It places models of the library; it never changes a height (ADR-0008). Variants come from the seed of the building.
 */
import { FAMILY_OF, TIER_NAMES, mulberry32, type BuildingSpec, type CitySpec, type Family, type Tier } from '@form-city/city';
import type { Placed } from '../world/batch';
import type { Label } from '../world/signs';
import { ROAD, hexToRgb, type RGB } from '../world/units';
import type { Selection } from '../explorer/explorer';
import { FLOOR_H, INNER, LOT, PODIUM_H, hslToHex, huesOf, segments, slotsOf, type Slot } from './boxes';
import { ROOF_H, TOP_H, isFlat, lookOf, styleOf, topOf } from './styles';

export interface AnswerInfo {
  label: string;
  share: number;
  count: number;
  isOther?: boolean;
}
/** Fired clay and pale stone: the colours that real roofs and walls have under the colour of the district. */
const CLAY: RGB = [0.42, 0.29, 0.24];
const STONE: RGB = [0.78, 0.73, 0.65];
const blend = (a: RGB, b: RGB, k: number) => a.map((v, i) => v + (b[i] - v) * k) as RGB;
export type InfoOf = (questionId: string, optionId: string) => AnswerInfo | undefined;

/** The colour of a merged "Other" answer: grey, because it is not one answer. */
export const OTHER_COLOR = '#a7abb3';
const TIERS: Tier[] = ['S', 'M', 'L', 'XL'];
/** 0 to 3: how big the question is. It changes only what stands on the site. */
const tierRank = (b: BuildingSpec) => {
  const family = FAMILY_OF[b.kind];
  return Math.max(0, TIERS.findIndex((t) => b.archetype === `${family}.${TIER_NAMES[family][t]}`));
};

const CLOTH: RGB[] = [[0.82, 0.32, 0.26], [0.24, 0.48, 0.66], [0.9, 0.68, 0.28], [0.34, 0.58, 0.44], [0.66, 0.44, 0.62]];
const LEAVES: RGB = [0.31, 0.43, 0.15];
const AUTUMN: RGB[] = [[0.74, 0.36, 0.08], [0.74, 0.54, 0.12], [0.58, 0.15, 0.07]];

/** Free places on a lot: the empty cells of the grid, and the two front corners when the square in front is deep. */
function freeSpots(b: BuildingSpec, slots: Slot[]): { x: number; z: number; r: number }[] {
  const [cx, cz] = [b.x * LOT, b.z * LOT];
  if (slots.length === 0) return [-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: cx + i * 5.4, z: cz + j * 5.4, r: 4.6 })));
  const { pitch } = slots[0];
  const side = Math.max(1, Math.ceil(Math.sqrt(slots.length)));
  const spots: { x: number; z: number; r: number }[] = [];
  const last = slots.length % side;
  if (last) for (let i = last; i < side; i++) spots.push({ x: cx + (i - (side - 1) / 2) * pitch, z: slots[slots.length - 1].z, r: pitch / 2 - 0.3 });
  const front = cz + INNER / 2 - Math.max(...slots.map((s) => s.z)) - pitch / 2;
  if (front > 2) for (const s of [-1, 1]) spots.push({ x: cx + s * (INNER / 2 - 2.6), z: cz + INNER / 2 - front / 2 - 0.2, r: Math.min(2.4, front / 2) });
  return spots;
}

/** What the parts of one answer need to know about its body. */
interface Shell {
  s: Slot;
  look: number;
  /** Width of the body at a floor. */
  widthAt: (floor: number) => number;
  top: number;
  topW: number;
  /** Is there room for details? */
  wide: boolean;
  tint: RGB;
  dark: RGB;
  rand: () => number;
  add: (p: Placed) => void;
}
/** Something at the middle of the front wall, or of the right wall, or of any of the four. */
const onWall = ({ s }: Shell, side: number, w: number, across = 0) => {
  const a = side * (Math.PI / 2);
  return { x: s.x + Math.sin(a) * (w / 2) + Math.cos(a) * across, z: s.z + Math.cos(a) * (w / 2) - Math.sin(a) * across, ry: a };
};

/** Balconies, fire escapes, and air conditioners: what people add to a block of flats. */
function dressFlats(h: Shell) {
  const { s, look, add, wide, dark, widthAt } = h;
  if (s.floors <= 3) {
    if (wide) add({ model: 'porch', x: s.x, z: s.z + s.width / 2, s: Math.min(1, s.width / 4), tint: dark });
    if (s.roof !== 'roof.mansard') add({ model: 'chimney', x: s.x + h.topW * 0.24, y: h.top + ROOF_H['roof.gable'] * 0.35, z: s.z - h.topW * 0.2, s: Math.min(1.2, s.width / 3.4) });
    return;
  }
  const iron = look === 0 && wide; // brick blocks have fire escapes, the others have balconies
  for (let f = 1; f < Math.min(s.floors, 17); f++) {
    const w = widthAt(f);
    const y = f * FLOOR_H;
    if (iron) {
      if (f + 1 < s.floors) add({ model: 'fire.escape', ...onWall(h, 0, w, -w * 0.2), y: y + 0.02, s: [Math.min(1, w / 5), 1, 1] });
      if (f % 2) add({ model: 'balcony', ...onWall(h, 1, w), y, s: [w * 0.4, 1, 0.7] });
    } else {
      add({ model: 'balcony', ...onWall(h, 0, w), y, s: [w * 0.62, 1, 0.85] });
      if (f % 2) add({ model: 'balcony', ...onWall(h, 1, w), y, s: [w * 0.5, 1, 0.8] });
    }
    // A few homes have an air conditioner outside.
    if (wide && h.rand() < 0.4) add({ model: 'ac.wall', ...onWall(h, h.rand() < 0.5 ? 1 : 3, w, w * (h.rand() < 0.5 ? -0.42 : 0.42)), y: y + 0.35 });
  }
  if (!wide) return;
  if (iron) add({ model: 'stoop', ...onWall(h, 0, s.width, s.width * 0.3), s: Math.min(1, s.width / 4.4) });
  else add({ model: 'canopy', ...onWall(h, 0, s.width), y: FLOOR_H * 0.92, s: [s.width * 0.34, 1, 0.9], tint: dark });
}

/** The parts on the walls, for each family. */
const WALLS: Record<Family, (h: Shell) => void> = {
  residential: dressFlats,
  commercial(h) {
    const cloth = CLOTH[Math.floor(h.rand() * CLOTH.length)];
    const { s, add } = h;
    for (const side of [0, 1]) add({ model: 'awning', ...onWall(h, side, s.width), y: FLOOR_H * 0.86, s: [s.width * 0.96, 1, 1], tint: cloth });
    if (h.wide && s.floors > 1) for (const k of [-0.46, 0.46]) add({ model: 'sign.shop', ...onWall(h, 0, s.width, s.width * k), y: FLOOR_H * 1.45, tint: cloth });
  },
  civic(h) {
    const { s, add, wide } = h;
    if (wide) add({ model: 'columns', ...onWall(h, 0, s.width), s: [s.width * 0.96, FLOOR_H / 1.29, 1] });
    if (wide && s.floors <= 3 && s.roof === 'parapet') add({ model: 'pediment', x: s.x, y: h.top, z: s.z + h.topW / 2 - 0.72, s: [h.topW * 0.96, 1.6, 1], tint: h.dark });
  },
  industrial(h) {
    const { s, add, wide } = h;
    if (s.floors <= 3) return add({ model: 'dock', ...onWall(h, 0, s.width), s: [s.width * 0.42, 1, 1] });
    if (wide) for (let f = 0; f < s.floors; f++) add({ model: 'stair.round', x: s.x, y: f * FLOOR_H, z: s.z, ry: (f * Math.PI) / 2, s: [s.width, 1, s.width] });
    else add({ model: 'ladder', x: s.x, z: s.z + s.width / 2 - 0.03, s: [1.6, h.top, 1.6] });
  },
  public({ s, add }) {
    for (let f = 1; f < s.floors; f++) add({ model: 'balcony.ring', x: s.x, y: f * FLOOR_H, z: s.z, ry: f * 0.9, s: [s.width, 1, s.width], tint: LEAVES });
  },
  transit(h) {
    if (h.wide) h.add({ model: 'canopy', ...onWall(h, 0, h.s.width), y: FLOOR_H * 0.92, s: [h.s.width * 0.8, 1, 1.1], tint: h.dark });
  }
};

/** Is there room on this roof for a full set? */
const hasTop = (s: Slot, topW: number) => isFlat(s.roof) && topW > 2.2;
const topScale = (s: Slot, topW: number) => (topW * (s.roof === 'roof.rim' ? 0.7 : 0.94)) / 5;
/** From the roof edge to the top of what stands on the roof. A sign must stay over it. */
function clearance(family: Family, s: Slot): number {
  const parts = segments(s.floors, styleOf(s.model).growth);
  const topW = s.width * (parts.at(-1)?.[2] ?? 1);
  return hasTop(s, topW) && !lowPediment(family, s) ? Math.max(ROOF_H[s.roof], TOP_H[topOf(family, s.floors, s.turn)] * topScale(s, topW)) : ROOF_H[s.roof];
}
/** A small hall with a pediment has nothing else on its roof. */
const lowPediment = (family: Family, s: Slot) => family === 'civic' && s.floors <= 3 && s.roof === 'parapet';

/** The roof, and what people put on a flat one. */
function dressRoof(family: Family, h: Shell) {
  const { s, top, topW, add, rand } = h;
  add({ model: s.roof, x: s.x, y: top, z: s.z, s: [topW, ROOF_H[s.roof], topW], tint: isFlat(s.roof) ? blend(h.tint, STONE, 0.5) : h.dark });
  const facade = styleOf(s.model).facade;
  if (h.wide && (facade === 'stone' || (facade === 'flats' && h.look < 2))) {
    if (s.roof === 'parapet') add({ model: 'cornice', x: s.x, y: top - 0.2, z: s.z, s: [topW, 0.8, topW] });
    if (s.floors > 2) add({ model: 'band', x: s.x, y: FLOOR_H, z: s.z, s: [s.width, 1, s.width] });
  }
  if (!isFlat(s.roof) || lowPediment(family, s)) return;
  if (!hasTop(s, topW)) {
    if (topW > 1) add({ model: 'ac', x: s.x, y: top, z: s.z, s: topW * 0.35, ry: Math.floor(rand() * 4) * (Math.PI / 2) });
    return;
  }
  const model = topOf(family, s.floors, s.turn);
  const k = topScale(s, topW);
  // The front stays the front, so that a door or a billboard looks at the street. A round roof has no front.
  add({ model, x: s.x, y: top + 0.01, z: s.z, s: k, ry: s.roof === 'roof.rim' ? (s.turn % 4) * 0.4 : 0, tint: h.tint });
  if (model === 'top.helipad' && s.turn % 2 === 0) add({ model: 'helicopter', x: s.x, y: top + 0.76 * k, z: s.z, s: k * 0.95, ry: 0.6 + rand() * 2, tint: [0.78, 0.16, 0.13] });
}

/** The parts on the walls and on the roof of one answer. */
function dressAnswer(family: Family, s: Slot, rand: () => number, tint: RGB, dark: RGB, faded: boolean): Placed[] {
  const out: Placed[] = [];
  const add = (p: Placed) => void out.push({ faded, ...p });
  if (s.floors <= 0) {
    add({ model: 'lot', x: s.x, z: s.z, s: Math.min(1, s.width / 2.6) });
    return out;
  }
  const parts = segments(s.floors, styleOf(s.model).growth);
  const widthAt = (floor: number) => s.width * (parts.find(([from, to]) => floor >= from && floor < to)?.[2] ?? 1);
  const h: Shell = { s, look: lookOf(s.model, s.turn), widthAt, top: s.floors * FLOOR_H, topW: s.width * parts[parts.length - 1][2], wide: s.width > 2.4, tint, dark, rand, add };
  WALLS[family](h);
  dressRoof(family, h);
  return out;
}

/** One free place on a lot, with what its things need to know. */
interface Site {
  r: number;
  /** Is there room for something large? */
  big: boolean;
  /** Its number on the lot, from 0. */
  k: number;
  rank: number;
  tint: RGB;
  add: (model: Placed['model'], dx: number, dz: number, more?: Partial<Placed>) => void;
  tree: (dx: number, dz: number, s?: number) => void;
}
const cloth = (k: number) => CLOTH[k % CLOTH.length];

/** What stands on a free place, for each family. */
const SITE: Record<Family, (s: Site) => void> = {
  residential({ r, big, k, add, tree }) {
    if (big && k % 2 === 0) add('tree.oak', 0, -r * 0.2, { s: 1.15, tint: LEAVES });
    else tree(0, 0, 1);
    add('flowerbed', -r * 0.45, r * 0.6);
    add('bench', r * 0.4, r * 0.55, { s: 1.1 });
    if (!big) return;
    add('fence', 0, r * 0.98, { s: 1.2 });
    for (const s of [-1, 1]) add('hedge', s * r * 0.8, -r * 0.1, { ry: Math.PI / 2, tint: LEAVES });
  },
  commercial({ r, big, k, rank, tint, add }) {
    if (big && k === 0 && rank > 0) add('newsstand', -r * 0.5, -r * 0.55, { s: 1.4, tint });
    for (const [i, j] of big ? ([[0.45, -0.4], [-0.35, 0.35], [0.5, 0.45]] as const) : ([[0, 0]] as const)) add('cafe.table', i * r, j * r, { s: 1.25, tint: cloth(k + (i > 0 ? 1 : 0)) });
    if (big) add('planter', -r * 0.8, -r * 0.05, { s: 1.2 });
    if (big) for (const i of [0, 1]) add('scooter', r * 0.1 + i * 0.5, r * 0.92, { ry: 0.35, tint: cloth(k + i + 2) });
    add('bin', r * 0.8, r * 0.05);
  },
  civic({ r, big, k, rank, tint, add }) {
    if (big && k === 0) add('statue', 0, 0, { s: 1.5 });
    else add('flag', 0, 0, { s: 1.5, tint });
    if (big) for (const s of [-1, 1]) add('flag', s * r * 0.75, r * 0.5, { s: 1.4, tint });
    if (rank === 3 && big) add('floodlight', r * 0.7, -r * 0.7, { s: 1.1 });
    add('planter', -r * 0.5, -r * 0.6);
  },
  industrial({ r, big, k, rank, tint, add }) {
    if (!big) return add('cone', 0, 0);
    if (k === 0 && rank >= 2) add('smokestack', -r * 0.4, -r * 0.4);
    else if (k === 1 && rank === 3) add('crane.harbor', 0, -r * 0.3, { s: 0.8, tint });
    else add('containers', 0, 0);
    add('truck', r * 0.72, r * 0.2, { tint });
  },
  public({ r, big, k, rank, tint, add, tree }) {
    if (big && k === 0) add('fountain', 0, 0, { s: Math.min(1.2, r / 2.2) });
    else if (big && k === 1 && rank === 3) add('stage', 0, 0, { tint });
    else if (big) for (const i of [-1, 1]) add('stall', i * r * 0.46, 0, { s: 1.35, tint: cloth(k + i + 5) });
    for (const i of [-1, 1]) tree(i * r * 0.72, i * r * 0.72, 0.8);
    add('bench', 0, r * 0.85, { s: 1.1 });
  },
  transit({ r, big, k, rank, tint, add }) {
    if (big && k === 0) add('clock', 0, 0, { s: 1.25, tint });
    else if (big && rank === 3) add('airplane', 0, 0, { s: 0.62, ry: 0.6, tint });
    else if (big && rank >= 1) {
      add('platform', 0, -r * 0.35, { s: 1.05, tint });
      add('bus', 0, r * 0.45, { ry: Math.PI / 2, tint });
    } else add('bus.shelter', 0, 0, { s: 1.3, tint });
  }
};

/** A small group of things for one free place. `r` is how much room there is. */
function dressSpot(family: Family, k: number, rank: number, spot: { x: number; z: number; r: number }, rand: () => number, tint: RGB, faded: boolean): Placed[] {
  const out: Placed[] = [];
  const { x, z, r } = spot;
  if (r < 1) return out;
  const add: Site['add'] = (model, dx, dz, more = {}) => void out.push({ model, x: x + dx, z: z + dz, faded, ...more });
  const tree: Site['tree'] = (dx, dz, s = 0.9) => add(rand() < 0.5 ? 'tree.round' : 'tree.birch', dx, dz, { s, tint: LEAVES });
  SITE[family]({ r, big: r > 2.6, k, rank, tint, add, tree });
  return out;
}

/** During a replay: scaffold round every answer that still grows, and one crane until the last floor stands. */
function construction(slots: Slot[], full: BuildingSpec | undefined, b: BuildingSpec, faded: boolean): Placed[] {
  const out: Placed[] = [];
  let tallest = 0;
  slots.forEach((s, i) => {
    const goal = full?.units[i]?.floors ?? s.floors;
    if (s.floors >= goal) return;
    tallest = Math.max(tallest, goal);
    const y = Math.max(0, s.floors - 1) * FLOOR_H;
    for (const ry of [0, Math.PI / 2]) out.push({ model: 'scaffold', x: s.x, y, z: s.z, ry, s: [s.width, FLOOR_H * 1.5, s.width], faded });
  });
  if (tallest === 0) return out;
  const k = (tallest * FLOOR_H + 7) / 24;
  const [x, z] = [b.x * LOT - INNER / 2 + 0.9, b.z * LOT - INNER / 2 + 0.9];
  const turn = slots.reduce((n, s) => n + s.floors, 0) * 0.21 - 0.7;
  out.push({ model: 'crane.mast', x, z, s: [0.9, k, 0.9], faded }, { model: 'crane.head', x, y: 24 * k, z, ry: turn, s: 0.9, faded });
  out.push({ model: 'soil', x: x + 1.9, z, faded }, { model: 'cone', x: x + 3.2, z: z + 0.3, faded }, { model: 'cone', x: x + 0.4, z: z + 2, faded });
  return out;
}

export interface Dressed {
  props: Placed[];
  labels: Label[];
}

export function dressCity(city: CitySpec, sel: Selection, infoOf: InfoOf, titleOf: (questionId: string) => string, opts: { numbers: boolean; full?: CitySpec; autumn?: boolean }): Dressed {
  const props: Placed[] = [];
  const labels: Label[] = [];
  const hues = huesOf(city);
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  for (const b of city.buildings) {
    const family = FAMILY_OF[b.kind];
    const rank = tierRank(b);
    const hue = hues.get(b.districtId) ?? 0;
    const faded = sel.questionId ? b.questionId !== sel.questionId : sel.districtId ? b.districtId !== sel.districtId : false;
    const open = b.questionId === sel.questionId;
    const rand = mulberry32(b.seed);
    const slots = slotsOf(b, hue);
    const best = slots.reduce<Slot | undefined>((a, s) => (s.floors > (a?.floors ?? 0) ? s : a), undefined);
    for (const s of slots) {
      const info = infoOf(b.questionId, s.optionId);
      const tint = hexToRgb(info?.isOther ? OTHER_COLOR : s.color);
      const dark = blend(tint, CLAY, 0.42);
      props.push(...dressAnswer(family, s, rand, tint, dark, faded));
      if (!info || s.floors <= 0) continue;
      // Over the open building: every answer with its share. Over the others: only the share of the top answer.
      const y = s.floors * FLOOR_H + Math.max(1.4, clearance(family, s));
      if (open) labels.push({ text: `${info.label} ${pct(info.share)}`, x: s.x, y: y + 0.95, z: s.z, width: Math.min(6.4, s.pitch * 0.98), facing: true, lines: 2, ink: '#1c1917', paper: '#fffdf8' });
      else if (opts.numbers && !faded && s === best) labels.push({ text: pct(info.share), x: s.x, y: y + 0.9, z: s.z, width: 3.4, facing: true, ink: '#1c1917', paper: '#fffdf8' });
    }
    const site = hexToRgb(hslToHex(hue, 45, 52));
    if (opts.full) props.push(...construction(slots, opts.full.buildings.find((x) => x.questionId === b.questionId), b, faded));
    freeSpots(b, slots).forEach((spot, k) => props.push(...dressSpot(family, k, rank, spot, rand, site, faded).map((p) => ({ ...p, y: (p.y ?? 0) + PODIUM_H }))));

    // The question stands on a board at the front edge of its lot.
    const [sx, sz] = [b.x * LOT, b.z * LOT + INNER / 2 + 0.9];
    props.push({ model: 'sign.board', x: sx, z: sz, tint: hexToRgb(hslToHex(hue, 38, 30)), faded });
    labels.push({ text: titleOf(b.questionId), x: sx, y: 1.4, z: sz - 0.02, width: 7.9, tilt: 0.45, lines: 2, ink: '#ffffff', fade: faded ? 1 : 0 });
  }

  for (const d of city.districts) {
    const hue = hues.get(d.id) ?? 0;
    const faded = !!sel.districtId && sel.districtId !== d.id;
    // A gate at the south end of the street in the middle of the district.
    const x = (d.x + (d.w - 1) / 2) * LOT;
    const z = (d.z + d.d - 0.5) * LOT + ROAD + 2.4;
    props.push({ model: 'gate', x, z, tint: hexToRgb(hslToHex(hue, 45, 36)), faded });
    for (const back of [0, 1]) labels.push({ text: d.title, x, y: 4.25, z: z + (back ? -0.09 : 0.09), width: 12, yaw: back * Math.PI, ink: '#ffffff', fade: faded ? 1 : 0, weight: 750 });
  }
  // In autumn the trees of the squares turn too.
  if (opts.autumn) for (const p of props) if (p.model.startsWith('tree')) p.tint = AUTUMN[Math.floor(Math.abs(p.x * 7 + p.z * 3)) % AUTUMN.length];
  return { props, labels };
}
