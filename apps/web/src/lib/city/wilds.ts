/**
 * The land without an end. A net of country roads goes on in every direction, and between the roads there are forests,
 * villages, farms, lakes, mountains, wind, and sun. Each piece of land comes from its own numbers, so it is the same every
 * time you come back. Only the pieces near you exist. Pure and deterministic: it never reads an answer (ADR-0020).
 */
import type { Placed } from '../world/batch';
import type { ModelName } from '../world/catalog';
import { ROAD, h2, type RGB } from '../world/units';
import { dry, riverAt, type Outskirts } from './outskirts';
import type { Rect, Way } from './suburbs';

/** From one road of the net to the next. */
export const NET = 320;
/** The edge of the world, in units from the city: 10 km. Farther away, the numbers of a graphics card are not exact enough. */
export const WORLD = 4000;
const PIECE = 160;

/** The roads of the net go round this rectangle: the city, its village, and its industry. */
export interface Core extends Rect { river: Outskirts['river'] }
export function coreOf(land: Outskirts, city: { w: number; d: number }): Core {
  const reach = 6 * 32 + 30;
  return { x0: Math.min(-reach, land.river.x - 120), x1: Math.max(city.w * 32 + reach + 60, land.lake.x + land.lake.r + 60), z0: Math.min(-reach, land.rail.z - 90), z1: land.south.z + 100, river: land.river };
}

/** The strip number `i` of the net: 0 is the core, 1 is the first one after it, and -1 the first one before it. */
export const strip = (i: number, lo: number, hi: number): [number, number] => (i === 0 ? [lo, hi] : i > 0 ? [hi + (i - 1) * NET, hi + i * NET] : [lo + i * NET, lo + (i + 1) * NET]);
export const stripAt = (v: number, lo: number, hi: number) => (v < lo ? Math.floor((v - lo) / NET) : v > hi ? Math.floor((v - hi) / NET) + 1 : 0);
/** How far a place is from the nearest road of the net, and where that road is. The ground shader has the same rule. */
export function netRoad(v: number, lo: number, hi: number): number {
  if (v >= lo && v <= hi) return v - lo < hi - v ? lo : hi;
  return v > hi ? hi + Math.round((v - hi) / NET) * NET : lo + Math.round((v - lo) / NET) * NET;
}

export type Kind = 'forest' | 'meadow' | 'village' | 'town' | 'farm' | 'lake' | 'mountains' | 'energy';
export interface Pool { x: number; z: number; r: number }
export interface Piece { key: string; kind: Kind; props: Placed[]; ways: Way[]; lake?: Pool }

/** Wide, soft regions: a value from 0 to 1 that changes slowly from place to place. */
function region(x: number, z: number, salt: number) {
  const [u, v] = [x / 900, z / 900];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const s = (t: number) => t * t * (3 - 2 * t);
  const [a, b] = [s(u - i), s(v - j)];
  return (h2(i, j, salt) * (1 - a) + h2(i + 1, j, salt) * a) * (1 - b) + (h2(i, j + 1, salt) * (1 - a) + h2(i + 1, j + 1, salt) * a) * b;
}
function kindOf(x: number, z: number, i: number, j: number): Kind {
  const [wild, high, t] = [region(x, z, 1201), region(x, z, 1202), h2(i, j, 1203)];
  if (high > 0.74) return t < 0.62 ? 'mountains' : 'forest';
  if (wild > 0.6) return t < 0.66 ? 'forest' : t < 0.82 ? 'lake' : 'meadow';
  return t < 0.3 ? 'village' : t < 0.4 ? 'town' : t < 0.68 ? 'farm' : t < 0.78 ? 'lake' : t < 0.88 ? 'energy' : t < 0.95 ? 'forest' : 'meadow';
}

const WALLS: RGB[] = [[0.86, 0.8, 0.68], [0.84, 0.72, 0.65], [0.68, 0.76, 0.8], [0.72, 0.77, 0.66], [0.85, 0.74, 0.52], [0.8, 0.79, 0.76]];
const PAINT: RGB[] = [[0.75, 0.2, 0.16], [0.85, 0.86, 0.87], [0.2, 0.34, 0.5], [0.4, 0.46, 0.42]];
type Lot = [model: ModelName, width: number, depth: number, yard?: boolean];
const HOMES: Lot[] = [['house.cottage', 5, 5.4], ['house.family', 6.4, 5.4], ['house.terrace', 6.6, 5.4], ['house.cabin', 5, 5.4], ['house.tiny', 3.6, 5.4], ['house.modern', 5.6, 5.4], ['shop', 5, 5.4]];
const TOWN: Lot[] = [['house.flats', 7.4, 6], ['church', 6, 8], ['shop', 5, 5.4], ['school', 11, 7], ['house.terrace', 6.6, 5.4], ['mosque', 7, 7], ['supermarket', 10, 9, true], ['fire.station', 8, 6], ['hospital', 12, 8, true], ['fuel.station', 9, 7, true], ['stadium', 17, 13], ['house.flats', 7.4, 6]];
const green = (t: number, model: ModelName, autumn: boolean): RGB => {
  const deep = model === 'tree.pine' || model === 'tree.cypress';
  if (autumn && !deep) return t < 0.4 ? [0.72, 0.52, 0.12] : t < 0.75 ? [0.74, 0.36, 0.08] : [0.56, 0.15, 0.07];
  return deep ? [0.13 + 0.06 * t, 0.24 + 0.07 * t, 0.13 + 0.03 * t] : [0.27 + 0.14 * t, 0.4 + 0.08 * t, 0.13 + 0.05 * (1 - t)];
};

/** Trees stand in groups, and between them bushes, flowers, and rocks. */
function grow(r: Rect, kind: Kind, many: number, kinds: ModelName[], rand: (n: number, salt: number) => number, open: (x: number, z: number) => boolean, autumn: boolean): Placed[] {
  const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
  const out: Placed[] = [];
  for (let n = 0; n < many; n++) {
    const group = Math.floor(n / 7);
    const loose = kind === 'forest' || rand(n, 60) < 0.4;
    const x = loose ? r.x0 + rand(n, 61) * w : r.x0 + 10 + rand(group, 62) * (w - 20) + (rand(n, 63) - 0.5) * 22;
    const z = loose ? r.z0 + rand(n, 64) * d : r.z0 + 10 + rand(group, 65) * (d - 20) + (rand(n, 66) - 0.5) * 22;
    if (!open(x, z)) continue;
    const pick = rand(n, 67);
    const model: ModelName = pick < 0.8 ? kinds[Math.floor((pick / 0.8) * kinds.length)] : pick < 0.93 ? 'bush' : pick < 0.97 ? 'rock' : 'flowers';
    const tone = rand(n, 68);
    out.push({ model, x, z, ry: tone * 6.3, s: (kind === 'forest' ? 1.25 : 1) + tone * 0.75, ...(/^(tree|bush)/.test(model) ? { tint: green(tone, model, autumn) } : {}) });
  }
  return out;
}

/** One piece of land. `r` is its rectangle, and `road` says on which of its two long sides a road of the net runs. */
function makePiece(key: string, r: Rect, i: number, j: number, road: { north: boolean; south: boolean }, free: (x: number, z: number, m?: number) => boolean, trees: number, autumn: boolean): Piece {
  const rand = (n: number, salt: number) => h2(i * 131 + n, j * 137 + salt, 1300 + salt);
  const [cx, cz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
  const kind = kindOf(cx, cz, i, j);
  const props: Placed[] = [];
  const ways: Way[] = [];
  const taken: Rect[] = [];
  const open = (x: number, z: number, m = 2) => free(x, z, m) && !taken.some((t) => x > t.x0 - m && x < t.x1 + m && z > t.z0 - m && z < t.z1 + m);
  const clear = (t: Rect) => [t.x0, (t.x0 + t.x1) / 2, t.x1].every((x) => [t.z0, (t.z0 + t.z1) / 2, t.z1].every((z) => open(x, z, 0.5)));

  /** Lots along the roads of this piece. The front of each building looks at its road. */
  const street = (lots: Lot[], much: number) => {
    for (const [is, line, side] of [[road.north, r.z0, 1], [road.south, r.z1, -1]] as const) {
      if (!is) continue;
      let x = r.x0 + 10;
      for (let n = 0; x < r.x1 - 12; n++) {
        const [model, lw, ld, yard] = lots[Math.floor(rand(n, side > 0 ? 3 : 4) * lots.length)];
        const mid = x + lw / 2;
        x += lw + 1.2 + rand(n, 5) * 4;
        const [near, far] = [line + side * (ROAD + 2.2), line + side * (ROAD + 2.2 + ld)];
        const lot = { x0: mid - lw / 2, x1: mid + lw / 2, z0: Math.min(near, far), z1: Math.max(near, far) };
        if (rand(n, 6) > much || !clear(lot)) continue;
        taken.push(lot);
        const z = line + side * (ROAD + 2.2 + ld * (yard ? 0.5 : 0.56));
        const ry = side > 0 ? Math.PI : 0;
        props.push({ model, x: mid, z, ry, tint: WALLS[Math.floor(rand(n, 7) * WALLS.length)] });
        ways.push({ kind: yard ? 'yard' : 'lawn', a: [mid, lot.z0], b: [mid, lot.z1], half: lw / 2 }, { kind: 'drive', a: [mid, line + side * (ROAD - 0.3)], b: [mid, z - side * 0.5], half: yard ? 1.5 : 0.42 });
        if (!yard && lw > 5 && rand(n, 8) < 0.5) props.push({ model: rand(n, 9) < 0.5 ? 'car.suv' : 'car.sedan', x: mid + lw * 0.38, z: line + side * (ROAD + 3.2), ry: rand(n, 10) < 0.5 ? 0 : Math.PI, tint: PAINT[Math.floor(rand(n, 11) * 4)] });
      }
    }
  };
  /** Something large, near the middle of the piece. */
  const put = (model: ModelName, dx: number, dz: number, size: number, more: Partial<Placed> = {}) => {
    const [x, z] = [cx + dx, cz + dz];
    const lot = { x0: x - size, x1: x + size, z0: z - size, z1: z + size };
    if (!clear(lot)) return;
    taken.push(lot);
    props.push({ model, x, z, ...more });
  };

  let lake: Pool | undefined;
  let [plants, kinds]: [number, ModelName[]] = [12, ['tree.broadleaf', 'tree.oak', 'tree.round', 'tree.birch']];
  if (kind === 'village') { street(HOMES, 0.86); plants = 20; }
  else if (kind === 'town') { street(TOWN, 0.95); put('water.tower', 30, 12, 3, { tint: [0.7, 0.74, 0.76] }); plants = 14; }
  else if (kind === 'farm') {
    const turn = Math.floor(rand(0, 20) * 4) * (Math.PI / 2);
    put('barn', -14, 4, 4.5, { ry: turn, tint: WALLS[Math.floor(rand(1, 20) * 6)] });
    put('silo', -7, 0, 2.4); put('house.cottage', -24, 10, 3.4, { tint: WALLS[Math.floor(rand(2, 20) * 6)] });
    for (let n = 0; n < 3; n++) put('greenhouse', 10 + n * 5, 8, 2.2);
    if (rand(3, 20) < 0.4) put('mill', 34, -20, 3);
    plants = 10;
  } else if (kind === 'lake') {
    const size = Math.min(w, d) * (0.22 + 0.13 * rand(0, 30));
    const all = Array.from({ length: 24 }, (_, n) => [cx + Math.cos(n / 3.82) * size * 1.15, cz + Math.sin(n / 3.82) * size * 1.15] as const);
    if (all.every(([x, z]) => free(x, z, 1))) {
      lake = { x: cx, z: cz, r: size };
      taken.push({ x0: cx - size, x1: cx + size, z0: cz - size, z1: cz + size });
      for (let n = 0; n < 26; n++) {
        const a = n * 0.2417 + rand(n, 31) * 0.1;
        props.push({ model: 'reeds', x: cx + Math.cos(a) * size * 1.0, z: cz + Math.sin(a) * size * 1.0, s: 1.4 });
      }
      props.push({ model: 'pier', x: cx - size * 0.97, z: cz, ry: Math.PI / 2 }, { model: 'rowboat', x: cx - size * 0.97 + 4, y: 0.02, z: cz + 1.7, ry: 0.2, tint: PAINT[0] }, { model: 'sailboat', x: cx + size * 0.3, y: 0.02, z: cz - size * 0.2, ry: rand(0, 32) * 6, tint: PAINT[1] });
    }
    plants = 26;
  } else if (kind === 'mountains') {
    for (let n = 0; n < 4; n++) {
      const s = 26 + rand(n, 40) * 30;
      put('mountain', (rand(n, 41) - 0.5) * (w - s * 2), (rand(n, 42) - 0.5) * (d - s * 2), s * 0.95, { ry: rand(n, 43) * 6.3, s: [s, s * (0.75 + 0.5 * rand(n, 44)), s] });
    }
    [plants, kinds] = [30, ['tree.pine', 'tree.pine', 'tree.birch']];
  } else if (kind === 'energy') {
    if (rand(0, 50) < 0.5) for (let n = 0; n < 5; n++) {
      const before = props.length;
      put('turbine.mast', -60 + n * 30, (rand(n, 51) - 0.5) * 60, 2);
      if (props.length > before) props.push({ model: 'turbine.rotor', x: cx - 60 + n * 30, y: 14.18, z: props[before].z + 0.72, rz: rand(n, 52) * 6 });
    }
    else for (let n = 0; n < 24; n++) props.push({ model: 'solar.row', x: cx - 20 + (n % 6) * 6.6, z: cz - 6 + Math.floor(n / 6) * 3 });
    if (props[0]?.model === 'solar.row') taken.push({ x0: cx - 24, x1: cx + 17, z0: cz - 8, z1: cz + 5 });
  } else if (kind === 'forest') [plants, kinds] = [95, h2(i, j, 1204) < 0.5 ? ['tree.pine', 'tree.pine', 'tree.birch', 'tree.pine'] : ['tree.broadleaf', 'tree.oak', 'tree.round', 'tree.birch', 'tree.pine']];

  // What grows here covers the fields of the farms. A river cuts through a piece, so there the fields stay.
  if (kind !== 'farm' && kind !== 'lake') {
    const edge = ROAD + 5;
    const [z0, z1] = [r.z0 + (road.north ? edge : 0), r.z1 - (road.south ? edge : 0)];
    const dryLand = [0, 0.25, 0.5, 0.75, 1].every((k) => [0, 0.5, 1].every((q) => free(r.x0 + edge + (w - 2 * edge) * q, z0 + (z1 - z0) * k, 1)));
    if (dryLand) ways.unshift({ kind: kind === 'forest' || kind === 'mountains' ? 'wood' : 'meadow', a: [cx, z0], b: [cx, z1], half: w / 2 - edge + 2 });
  }

  props.push(...grow(r, kind, Math.round((plants * trees * w * d) / PIECE ** 2), kinds, rand, open, autumn));
  return { key, kind, props, ways, lake };
}

export interface Wilds {
  core: Core;
  /** Every piece of land with a part nearer than `reach` to a place. */
  near(x: number, z: number, reach: number): Piece[];
  /** Where a road of the net crosses the river, and where one crosses the rails. */
  crossings(x: number, z: number, reach: number): Placed[];
}

export function planWilds(land: Outskirts, city: { w: number; d: number }, trees = 1, autumn = false): Wilds {
  const core = coreOf(land, city);
  const made = new Map<string, Piece>();
  const onNet = (x: number, z: number, m: number) => Math.abs(x - netRoad(x, core.x0, core.x1)) < ROAD + 1.4 + m || Math.abs(z - netRoad(z, core.z0, core.z1)) < ROAD + 1.4 + m;
  const south = (z: number, m: number) => Math.abs(z - land.south.z) < ROAD + 1.4 + m;
  const free = (x: number, z: number, m = 2) => !onNet(x, z, m) && !south(z, m) && dry(land, x, z, m);
  return {
    core,
    near(x, z, reach) {
      const out: Piece[] = [];
      const strips = (v: number, lo: number, hi: number) => { const [a, b] = [stripAt(v - reach, lo, hi), stripAt(v + reach, lo, hi)]; return Array.from({ length: b - a + 1 }, (_, k) => a + k); };
      for (const j of strips(z, core.z0, core.z1)) for (const i of strips(x, core.x0, core.x1)) {
        if (i === 0 && j === 0) continue; // the city and what belongs to it
        const [x0, x1] = strip(i, core.x0, core.x1);
        const [z0, z1] = strip(j, core.z0, core.z1);
        const [n, m] = [Math.max(1, Math.round((x1 - x0) / PIECE)), Math.max(1, Math.round((z1 - z0) / PIECE))];
        const [w, d] = [(x1 - x0) / n, (z1 - z0) / m];
        for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) {
          const r = { x0: x0 + a * w, x1: x0 + (a + 1) * w, z0: z0 + b * d, z1: z0 + (b + 1) * d };
          if (Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)) > reach || Math.abs(r.x0) > WORLD + 600 || Math.abs(r.z0) > WORLD + 600) continue;
          const key = `${i},${j},${a},${b}`;
          let p = made.get(key);
          if (!p) made.set(key, (p = makePiece(key, r, i * 16 + a, j * 16 + b, { north: b === 0, south: b === m - 1 }, free, trees, autumn)));
          out.push(p);
        }
      }
      if (made.size > 400) { const keep = new Set(out.map((p) => p.key)); for (const k of made.keys()) if (!keep.has(k)) made.delete(k); }
      return out;
    },
    crossings(x, z, reach) {
      const out: Placed[] = [];
      for (let j = stripAt(z - reach, core.z0, core.z1); j <= stripAt(z + reach, core.z0, core.z1) + 1; j++) {
        const line = j > 0 ? core.z1 + (j - 1) * NET : core.z0 + j * NET;
        const at = riverAt(land.river, line);
        if (Math.abs(line - z) < reach && Math.abs(at - x) < reach) out.push({ model: 'bridge.road', x: at, z: line, tint: [0.36, 0.45, 0.5] });
      }
      if (Math.abs(land.rail.z - z) < reach)
        for (let i = stripAt(x - reach, core.x0, core.x1); i <= stripAt(x + reach, core.x0, core.x1) + 1; i++) {
          const line = i > 0 ? core.x1 + (i - 1) * NET : core.x0 + i * NET;
          if (Math.abs(line - x) < reach) out.push({ model: 'rail.crossing', x: line, z: land.rail.z, ry: Math.PI / 2 });
        }
      return out;
    }
  };
}
