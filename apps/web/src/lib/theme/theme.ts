/** One setting drives both the page theme and the sky (PLAN 7.3). */
export type Mode = 'system' | 'day' | 'night';
export type Resolved = 'day' | 'night';
const MODES: Mode[] = ['system', 'day', 'night'];
export const STORAGE_KEY = 'formcity.theme';

export const isMode = (v: unknown): v is Mode => v === 'system' || v === 'day' || v === 'night';

/** "system" follows the operating system. */
export const resolve = (mode: Mode, prefersDark: boolean): Resolved => (mode === 'system' ? (prefersDark ? 'night' : 'day') : mode);

/** The next mode when the user presses the button: system, day, night, system. */
export const nextMode = (mode: Mode): Mode => MODES[(MODES.indexOf(mode) + 1) % MODES.length];

/** A saved value from storage, or "system". Anything unknown is ignored. */
export const readMode = (raw: string | null): Mode => (isMode(raw) ? raw : 'system');

/** Everything the scene needs to look like day or night. `phase` 0 is day, 1 is night. */
export interface Atmosphere {
  skyTop: string;
  skyBottom: string;
  ground: string;
  ambientSky: string;
  ambientGround: string;
  ambient: number;
  /** The sun by day and the moon by night. */
  light: string;
  lightIntensity: number;
  /** Warm glow in the towers at night. */
  emissive: string;
  emissiveIntensity: number;
  /** 0 to 1: how many stars. */
  stars: number;
}

const DAY: Atmosphere = {
  skyTop: '#cfe3f7', skyBottom: '#f6f9fc', ground: '#d9dde3',
  ambientSky: '#ffffff', ambientGround: '#8892a6', ambient: 1.1,
  light: '#fff1d6', lightIntensity: 1.6, emissive: '#000000', emissiveIntensity: 0, stars: 0
};
const NIGHT: Atmosphere = {
  skyTop: '#060b1f', skyBottom: '#1b2745', ground: '#2a3347',
  ambientSky: '#7f93c4', ambientGround: '#26304a', ambient: 1.0,
  light: '#b9ccff', lightIntensity: 1.1, emissive: '#ffd9a0', emissiveIntensity: 0.1, stars: 1
};

const hex = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
const mixColor = (a: string, b: string, t: number) =>
  '#' + [0, 1, 2].map((i) => Math.round(hex(a, i) + (hex(b, i) - hex(a, i)) * t).toString(16).padStart(2, '0')).join('');
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The look at any point between day (0) and night (1). Dusk is just the values in between. */
export function atmosphere(phase: number): Atmosphere {
  const t = Math.min(1, Math.max(0, phase));
  const out = {} as Record<string, string | number>;
  for (const k of Object.keys(DAY) as (keyof Atmosphere)[]) {
    const a = DAY[k];
    const b = NIGHT[k];
    out[k] = typeof a === 'number' ? mix(a, b as number, t) : mixColor(a, b as string, t);
  }
  return out as unknown as Atmosphere;
}

/**
 * Move `phase` toward its target. `dt` is in seconds. Dusk takes about a second.
 * It jumps with reduced motion, and after a very slow frame: a computer that needs seconds for each frame has no dusk to show.
 */
export function stepPhase(phase: number, target: number, dt: number, reduceMotion: boolean): number {
  if (reduceMotion || dt > 0.4 || phase === target) return target;
  const next = phase + Math.sign(target - phase) * dt * 1.2;
  return Math.abs(next - target) < 0.005 || (target - phase) * (target - next) <= 0 ? target : next;
}
