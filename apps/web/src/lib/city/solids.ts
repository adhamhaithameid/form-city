/**
 * What you cannot walk, drive, or fly through. Every model gives its own solid parts, read from its triangles: a gate is two
 * pillars with a way between them, and a tree is its trunk. Pure.
 */
import type { Placed } from '../world/batch';
import { model, type ModelName } from '../world/catalog';
import type { Solid } from './camera/explore';

/** You step over these, walk on them, or push them aside. The bridges and the rails have a height of their own (terrain.ts). */
const SOFT = /^(grass|flowers|reeds|pigeon|bird$|gull\.|cat$|rug|rail\.|tram\.track|bridge\.|platform|steps|lot$|balloon|biplane|lamp\.ceiling|cockpit|crane\.(cable|hook|load|jib|head)|site\.(slab|pit)|soil|mill\.sails|turbine\.rotor|car\.(body|wheel|door|gap))/;
/** A person is about 0.7 units tall: only what stands between these heights is in the way. */
const STEP = 0.14;
const HEAD = 0.95;
const GAP = 0.55; // a person fits through this

type Part = Omit<Solid, 'turn'>;
const parts = new Map<ModelName, Part[]>();

/** Put intervals that touch, or nearly touch, together. */
function clusters(list: { lo: number; hi: number; i: number }[]) {
  const out: { hi: number; items: number[] }[] = [];
  for (const { lo, hi, i } of list.sort((a, b) => a.lo - b.lo)) {
    const last = out.at(-1);
    if (last && lo - last.hi < GAP) { last.hi = Math.max(last.hi, hi); last.items.push(i); }
    else out.push({ hi, items: [i] });
  }
  return out.map((c) => c.items);
}

/** The solid parts of a model, in its own space. */
export function partsOf(name: ModelName): Part[] {
  const known = parts.get(name);
  if (known) return known;
  const g = model(name);
  const box = g.boundingBox!;
  let made: Part[];
  if (SOFT.test(name)) made = [];
  else if (name === 'mountain') made = [{ x0: -0.62, x1: 0.62, z0: -0.62, z1: 0.62, h: 0.75 }];
  else if (name.startsWith('tree.')) { const r = name === 'tree.oak' ? 0.2 : 0.13; made = [{ x0: -r, x1: r, z0: -r, z1: r, h: box.max.y * 0.9 }]; }
  else {
    const p = g.attributes.position.array;
    const n = g.attributes.position.count / 3;
    const range = (t: number, axis: number) => { const [a, b, c] = [p[t * 9 + axis], p[t * 9 + 3 + axis], p[t * 9 + 6 + axis]]; return { lo: Math.min(a, b, c), hi: Math.max(a, b, c), i: t }; };
    const low = Array.from({ length: n }, (_, t) => t).filter((t) => { const y = range(t, 1); return y.hi > STEP && y.lo < HEAD; });
    made = clusters(low.map((t) => range(t, 0))).flatMap((byX) => clusters(byX.map((t) => range(t, 2)))).map((ts) => {
      const [x, y, z] = [0, 1, 2].map((axis) => ts.map((t) => range(t, axis)));
      const least = (r: { lo: number }[]) => r.reduce((a, b) => Math.min(a, b.lo), Infinity);
      const most = (r: { hi: number }[]) => r.reduce((a, b) => Math.max(a, b.hi), -Infinity);
      return { x0: least(x), x1: most(x), z0: least(z), z1: most(z), h: most(y) };
    });
  }
  parts.set(name, made);
  return made;
}

/** The solid parts of one thing in the city. */
export function solidsOf(p: Placed): Solid[] {
  const [sx, sy, sz] = typeof p.s === 'object' ? p.s : [p.s ?? 1, p.s ?? 1, p.s ?? 1];
  const y = p.y ?? 0;
  const turn: Solid['turn'] = [p.x, p.z, Math.cos(p.ry ?? 0), Math.sin(p.ry ?? 0)];
  return partsOf(p.model).map((b) => ({ x0: b.x0 * sx, x1: b.x1 * sx, z0: b.z0 * sz, z1: b.z1 * sz, h: y + b.h * sy, low: y, turn }));
}

const CELL = 8;
/** Many solids, and a quick answer to "what is near this place?". */
export function makeField(solids: readonly Solid[]) {
  const cells = new Map<string, Solid[]>();
  for (const s of solids) {
    const r = Math.hypot(Math.max(-s.x0, s.x1), Math.max(-s.z0, s.z1));
    const [x0, x1, z0, z1] = s.turn ? [s.turn[0] - r, s.turn[0] + r, s.turn[1] - r, s.turn[1] + r] : [s.x0, s.x1, s.z0, s.z1];
    // One cell more on each side, so a body near a border finds its neighbours.
    for (let i = Math.floor((x0 - 2) / CELL); i <= Math.floor((x1 + 2) / CELL); i++)
      for (let j = Math.floor((z0 - 2) / CELL); j <= Math.floor((z1 + 2) / CELL); j++) {
        const key = `${i},${j}`;
        const list = cells.get(key);
        if (list) list.push(s);
        else cells.set(key, [s]);
      }
  }
  const none: Solid[] = [];
  return (x: number, z: number): readonly Solid[] => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? none;
}
