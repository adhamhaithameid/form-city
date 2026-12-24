/**
 * What you hear at one place. It gets the things that make noise, and the ear: where it is, how high, and how fast. It gives
 * the few voices that matter most there, how loud the sounds all round are, and the short sounds of the next moment.
 * Pure, so tests can stand anywhere in the city and listen.
 */
import type { LoopKind, ShotKind } from './synth';

export interface Source { id: string; kind: LoopKind; x: number; y: number; z: number; /** 0 to 1. */ level: number; /** Pitch and speed: 1 is normal. */ rate?: number }
export interface Ear { x: number; y: number; z: number; /** Unit vectors. */ ahead: [number, number, number]; up: [number, number, number] }
export interface Moment {
  ear: Ear;
  sources: Source[];
  /** 1 is day, and 0 is night. */
  day: number;
  weather: 'clear' | 'rain' | 'snow' | 'autumn';
  /** In a room of a building. */
  inside: boolean;
  /** How fast the ear moves, in units each second. */
  speed: number;
  /** Things that make a short sound now and then. */
  birds: readonly { x: number; z: number }[];
  dogs: readonly { x: number; z: number }[];
  /** The people near the ear who walk: a number for their steps, and their place. */
  walkers: readonly { x: number; z: number; step: number; id: number }[];
}

/**
 * How each kind sounds in space. `near` is the distance, in units of 2.5 m, at which it has its full level. After that it
 * gets half as loud each time the distance doubles, or faster with a larger `fall`. `loud` compares it with the others.
 */
export const REACH: Record<LoopKind, { near: number; fall: number; loud: number }> = {
  car: { near: 2.2, fall: 1.3, loud: 0.5 }, truck: { near: 3, fall: 1.2, loud: 0.7 }, digger: { near: 4, fall: 1.1, loud: 0.8 }, bulldozer: { near: 4, fall: 1.1, loud: 0.8 },
  mixer: { near: 3.5, fall: 1.2, loud: 0.65 }, reverse: { near: 4, fall: 1.1, loud: 0.35 }, crane: { near: 5, fall: 1.2, loud: 0.3 }, hammer: { near: 4, fall: 1, loud: 0.7 },
  water: { near: 2, fall: 1.4, loud: 0.45 }, talk: { near: 2.4, fall: 1.5, loud: 0.5 }, train: { near: 7, fall: 1.1, loud: 0.9 }, tram: { near: 4, fall: 1.2, loud: 0.6 },
  plane: { near: 9, fall: 1.1, loud: 0.5 }, turbine: { near: 7, fall: 1.2, loud: 0.5 }, fans: { near: 6, fall: 1.3, loud: 0.5 }, factory: { near: 6, fall: 1.2, loud: 0.6 },
  wind: { near: 1, fall: 0, loud: 0.5 }, hum: { near: 1, fall: 0, loud: 0.6 }, rain: { near: 1, fall: 0, loud: 0.5 }, crickets: { near: 1, fall: 0, loud: 0.14 }, room: { near: 1, fall: 0, loud: 0.3 }
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const distance = (e: Ear, s: { x: number; y?: number; z: number }) => Math.hypot(s.x - e.x, (s.y ?? 0.7) - e.y, s.z - e.z);
/** How loud a source is at a distance, from 0 to 1. The panner of the browser uses the same rule. */
export const heard = (kind: LoopKind, far: number, level = 1) => { const { near, fall, loud } = REACH[kind]; return level * loud * (near / Math.max(near, far)) ** fall; };

/** What a person can turn off in the settings. */
export const GROUPS = ['traffic', 'people', 'nature', 'machines', 'steps'] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_OF: Record<LoopKind | ShotKind, Group | null> = {
  car: 'traffic', truck: 'traffic', train: 'traffic', tram: 'traffic', plane: 'traffic', hum: 'traffic', bell: 'traffic', horn: 'traffic',
  talk: 'people', room: 'people',
  wind: 'nature', water: 'nature', rain: 'nature', crickets: 'nature', bird: 'nature', dog: 'nature',
  digger: 'machines', bulldozer: 'machines', mixer: 'machines', reverse: 'machines', crane: 'machines', hammer: 'machines', turbine: 'machines', fans: 'machines', factory: 'machines',
  step: 'steps', grass: 'steps', click: null
};
export const VOICES = 14;
const QUIET = 0.004;
/**
 * The loudest sources here. At most `each` of one kind, so ten cars do not hide the hammer. A voice that plays already stays
 * until another one is clearly louder, or two cars at the same distance would take turns.
 */
export function chosen(m: Pick<Moment, 'ear' | 'sources'>, plays: (id: string) => boolean = () => false, voices = VOICES, each = 4): (Source & { gain: number })[] {
  const rank = (s: { id: string; gain: number }) => s.gain * (plays(s.id) ? 1.5 : 1);
  const count = new Map<string, number>();
  return m.sources
    .map((s) => ({ ...s, gain: heard(s.kind, distance(m.ear, s), s.level) }))
    .filter((s) => s.gain > QUIET)
    .sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1))
    .filter((s) => { const n = (count.get(s.kind) ?? 0) + 1; count.set(s.kind, n); return n <= each; })
    .slice(0, voices);
}

export type Bed = 'wind' | 'hum' | 'rain' | 'crickets' | 'room';
/** The sounds all round, from 0 to 1. High up there is wind, and the city is one soft hum. On the street that hum is gone. */
export function beds(m: Pick<Moment, 'ear' | 'day' | 'weather' | 'inside' | 'speed'>): Record<Bed, number> {
  const out = m.inside ? 0.12 : 1; // walls keep most of it away
  const high = smooth(4, 70, m.ear.y);
  return {
    wind: out * clamp(0.1 + 0.62 * high + 0.5 * smooth(4, 26, m.speed) + (m.weather === 'autumn' || m.weather === 'rain' ? 0.14 : 0)) * (m.weather === 'snow' ? 0.7 : 1),
    hum: out * (0.14 + 0.5 * smooth(6, 45, m.ear.y) * (1 - 0.55 * smooth(90, 320, m.ear.y))) * (0.55 + 0.45 * m.day),
    rain: m.weather === 'rain' ? (m.inside ? 0.25 : 1 - 0.45 * high) : 0,
    crickets: out * (1 - m.day) * (1 - high) * (m.weather === 'clear' || m.weather === 'autumn' ? 1 : 0),
    room: m.inside ? 1 : 0
  };
}

const BESIDE = 3.2; // units
const CROWD = 3; // more people than this, and no single step can be heard

export interface Shot { kind: ShotKind; variant: number; x: number; y: number; z: number; gain: number }
/**
 * The short sounds of the next `dt` seconds. `chance` gives numbers from 0 to 1. Birds sing by day and not in the rain, from
 * the trees near you. `steps` remembers the last step of each walker.
 */
export function shots(m: Moment, dt: number, chance: () => number, steps: Map<number, number>): Shot[] {
  if (m.inside) return [];
  const out: Shot[] = [];
  const near = <T extends { x: number; z: number }>(list: readonly T[], reach: number) => list.filter((p) => distance(m.ear, p) < reach);
  const trees = near(m.birds, 46);
  const sing = m.day * (m.weather === 'rain' ? 0.1 : m.weather === 'snow' ? 0.25 : 1) * clamp(trees.length / 12);
  if (trees.length && chance() < sing * dt * 0.9) {
    const t = trees[Math.floor(chance() * trees.length) % trees.length];
    out.push({ kind: 'bird', variant: Math.floor(chance() * 12), x: t.x, y: 3 + chance() * 3, z: t.z, gain: 0.5 });
  }
  const dogs = near(m.dogs, 34);
  if (dogs.length && chance() < dt * 0.05 * (0.4 + 0.6 * m.day)) out.push({ kind: 'dog', variant: Math.floor(chance() * 3), x: dogs[0].x, y: 0.4, z: dogs[0].z, gain: 0.5 });
  // Only the person beside you has steps. A crowd is one murmur, as in a real street.
  let beside: Moment['walkers'][number] | undefined;
  for (const w of m.walkers) {
    const last = steps.get(w.id);
    if (last !== undefined && Math.floor(w.step) !== Math.floor(last) && distance(m.ear, w) < (beside ? distance(m.ear, beside) : BESIDE)) beside = w;
    steps.set(w.id, w.step);
  }
  if (beside && m.walkers.filter((w) => distance(m.ear, w) < BESIDE * 2).length <= CROWD) out.push({ kind: 'step', variant: beside.id % 6, x: beside.x, y: 0.1, z: beside.z, gain: 0.1 });
  return out.slice(0, 5);
}
