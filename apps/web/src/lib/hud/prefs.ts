import { msg } from '../i18n/msg';
/** Choices for this device: how the city looks and how you move. They hold no survey data. */
import { DEFAULT_SETTINGS, type Settings } from '../city/camera/input';
import { GROUPS, type Group } from '../sound/scape';
import type { Density } from '../city/world';
import { WEATHER, type Weather } from '../world/weather';

export interface Prefs {
  trees: Density;
  people: Density;
  numbers: boolean;
  weather: Weather;
  /** For paper: white ground, clear colours, and no shadows. */
  print: boolean;
  /** The city moves in the overview (Q13: yes). Reduced motion always stops it. */
  alive: boolean;
  /** Shade in corners, light rays, reflections, and glow. */
  graphics: 'auto' | 'full' | 'simple';
  sound: boolean;
  /** 0 to 1. */
  volume: number;
  /** The kinds of sound that are off. */
  quiet: readonly Group[];
  /** A flat drawing in place of the 3D city: for a weak battery or a slow computer. */
  flat: boolean;
  move: Settings;
}
export const DEFAULT_PREFS: Prefs = { trees: 'normal', people: 'normal', numbers: true, weather: 'clear', print: false, alive: true, graphics: 'auto', sound: false, volume: 0.8, quiet: [], flat: false, move: DEFAULT_SETTINGS };
/** Looks with one click (PLAN 6.4). `theme` is the time of day that the look needs. */
export const LOOKS = {
  full: { name: msg('Full|style of the city'), theme: null, prefs: { trees: 'normal', people: 'normal', numbers: true, print: false, alive: true } },
  minimal: { name: msg('Minimal'), theme: null, prefs: { trees: 'off', people: 'off', numbers: true, weather: 'clear', print: false, alive: false } },
  night: { name: msg('Night city'), theme: 'night', prefs: { trees: 'normal', people: 'normal', numbers: false, weather: 'clear', print: false, alive: true } },
  print: { name: msg('Print|style for paper'), theme: 'day', prefs: { trees: 'off', people: 'off', numbers: true, weather: 'clear', print: true, alive: false } }
} as const satisfies Record<string, { name: string; theme: 'day' | 'night' | null; prefs: Partial<Prefs> }>;

const KEY = 'formcity.prefs';
const isDensity = (v: unknown): v is Density => v === 'off' || v === 'low' || v === 'normal';
const between = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : or);

/** Read stored choices. Anything damaged falls back to the default. */
export function parsePrefs(raw: string | null, small = false): Prefs {
  const d: Prefs = small ? { ...DEFAULT_PREFS, trees: 'low', people: 'low' } : DEFAULT_PREFS;
  try {
    const v = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    const m = (v.move ?? {}) as Record<string, unknown>;
    const flag = (x: unknown, or: boolean) => (typeof x === 'boolean' ? x : or);
    return {
      trees: isDensity(v.trees) ? v.trees : d.trees,
      people: isDensity(v.people) ? v.people : d.people,
      numbers: flag(v.numbers, d.numbers),
      weather: WEATHER.find((w) => w === v.weather) ?? d.weather,
      print: flag(v.print, d.print),
      alive: flag(v.alive, d.alive),
      graphics: v.graphics === 'full' || v.graphics === 'simple' ? v.graphics : d.graphics,
      sound: flag(v.sound, d.sound),
      volume: between(v.volume, 0, 1, d.volume),
      quiet: Array.isArray(v.quiet) ? GROUPS.filter((g) => (v.quiet as unknown[]).includes(g)) : d.quiet,
      flat: flag(v.flat, d.flat),
      move: { look: between(m.look, 0.3, 3, 1), fov: between(m.fov, 45, 95, 65) }
    };
  } catch {
    return d;
  }
}
export function loadPrefs(small: boolean): Prefs {
  try {
    return parsePrefs(localStorage.getItem(KEY), small);
  } catch {
    return parsePrefs(null, small); // storage can be blocked
  }
}
export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch { /* the choice then lasts for this visit only */ }
}
