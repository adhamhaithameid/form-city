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
import { ROOF_H, styleOf } from './styles';

export interface AnswerInfo {
  label: string;
  share: number;
  count: number;
  isOther?: boolean;
}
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

/** The parts on the walls and on the roof of one answer. */
function dressAnswer(family: Family, s: Slot, rand: () => number, tint: RGB, dark: RGB, faded: boolean): Placed[] {
  const out: Placed[] = [];
  const add = (p: Placed) => out.push({ faded, ...p });
  if (s.floors <= 0) {
    add({ model: 'lot', x: s.x, z: s.z, s: Math.min(1, s.width / 2.6) });
    return out;
  }
  const style = styleOf(s.model);
  const parts = segments(s.floors, style.growth);
  const widthAt = (floor: number) => s.width * (parts.find(([from, to]) => floor >= from && floor < to)?.[2] ?? 1);
  const top = s.floors * FLOOR_H;
  const topW = s.width * parts[parts.length - 1][2];
  const front = (w: number) => s.z + w / 2;
  const right = (w: number) => s.x + w / 2;
  const roof = style.roof ?? 'parapet';
  add({ model: roof, x: s.x, y: top, z: s.z, s: [topW, ROOF_H[roof], topW], tint: roof === 'parapet' ? tint : dark });
  const flat = roof === 'parapet';
  const onRoof = (model: Placed['model'], dx: number, dz: number, size = 1, t?: RGB) => add({ model, x: s.x + dx * topW, y: top, z: s.z + dz * topW, s: size, ry: Math.floor(rand() * 4) * (Math.PI / 2), ...(t ? { tint: t } : {}) });
  const wide = s.width > 2.4;

  if (family === 'residential') {
    if (s.floors <= 3) {
      if (wide) add({ model: 'porch', x: s.x, z: front(s.width), s: Math.min(1, s.width / 4), tint: dark });
      add({ model: 'chimney', x: s.x + topW * 0.24, y: top + ROOF_H['roof.gable'] * 0.35, z: s.z - topW * 0.2, s: Math.min(1.2, s.width / 3.4) });
    } else {
      // A balcony for each home in front, and on every second floor at the side.
      for (let f = 1; f < s.floors; f++) {
        const w = widthAt(f);
        if (s.floors <= 16) add({ model: 'balcony', x: s.x, y: f * FLOOR_H, z: front(w), s: [w * 0.62, 1, 0.85] });
        if (s.floors <= 16 && f % 2) add({ model: 'balcony', x: right(w), y: f * FLOOR_H, z: s.z, ry: Math.PI / 2, s: [w * 0.5, 1, 0.8] });
      }
      if (wide) add({ model: 'canopy', x: s.x, y: FLOOR_H * 0.92, z: front(s.width), s: [s.width * 0.34, 1, 0.9], tint: dark });
    }
  }
  if (family === 'commercial') {
    const cloth = CLOTH[Math.floor(rand() * CLOTH.length)];
    add({ model: 'awning', x: s.x, y: FLOOR_H * 0.86, z: front(s.width), s: [s.width * 0.96, 1, 1], tint: cloth });
    add({ model: 'awning', x: right(s.width), y: FLOOR_H * 0.86, z: s.z, ry: Math.PI / 2, s: [s.width * 0.96, 1, 1], tint: cloth });
  }
  if (family === 'civic') {
    if (wide) add({ model: 'columns', x: s.x, z: front(s.width), s: [s.width * 0.96, FLOOR_H / 1.29, 1] });
    if (flat && wide) add({ model: 'pediment', x: s.x, y: top, z: front(topW) - 0.72, s: [topW * 0.96, 1.6, 1], tint: dark });
  }
  if (family === 'industrial') {
    if (s.floors <= 3) add({ model: 'dock', x: s.x, z: front(s.width), s: [s.width * 0.42, 1, 1] });
    else add({ model: 'ladder', x: s.x, z: front(s.width) - 0.03, s: [1.6, top, 1.6] });
  }
  if (family === 'transit' && wide) add({ model: 'canopy', x: s.x, y: FLOOR_H * 0.92, z: front(s.width), s: [s.width * 0.8, 1, 1.1], tint: dark });

  if (flat && wide) {
    onRoof('ac', -0.24, -0.2, 1.1);
    if (rand() < 0.5) onRoof('ac', 0.05, -0.27, 0.9);
    if (rand() < 0.55) onRoof('tank', 0.26, -0.24, 1.15);
    else onRoof('solar', 0.22, 0.05, 1.1);
    if (rand() < 0.35) onRoof('dish', -0.3, 0.22, 1.2);
  }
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

export function dressCity(city: CitySpec, sel: Selection, infoOf: InfoOf, titleOf: (questionId: string) => string, opts: { numbers: boolean; full?: CitySpec }): Dressed {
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
      const dark = tint.map((c) => c * 0.72) as RGB;
      props.push(...dressAnswer(family, s, rand, tint, dark, faded));
      if (!info || s.floors <= 0) continue;
      // Over the open building: every answer with its share. Over the others: only the share of the top answer.
      const y = s.floors * FLOOR_H + ROOF_H[styleOf(s.model).roof ?? 'parapet'];
      if (open) labels.push({ text: `${info.label} ${pct(info.share)}`, x: s.x, y: y + 2.2, z: s.z, width: Math.min(6.4, s.pitch * 0.98), facing: true, lines: 2, ink: '#1c1917', paper: '#fffdf8' });
      else if (opts.numbers && !faded && s === best) labels.push({ text: pct(info.share), x: s.x, y: y + 2.1, z: s.z, width: 3.4, facing: true, ink: '#1c1917', paper: '#fffdf8' });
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
  return { props, labels };
}
