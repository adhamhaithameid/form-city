/** Choices for this device: how the city looks and how you move. They hold no survey data. */
import { DEFAULT_SETTINGS, type Settings } from '../city/camera/input';
import type { Density } from '../city/world';
import { WEATHER, type Weather } from '../world/weather';

export interface Prefs {
  trees: Density;
  people: Density;
  numbers: boolean;
  weather: Weather;
  /** The city moves in the overview (Q13: yes). Reduced motion always stops it. */
  alive: boolean;
  sound: boolean;
  move: Settings;
}
export const DEFAULT_PREFS: Prefs = { trees: 'normal', people: 'normal', numbers: true, weather: 'clear', alive: true, sound: false, move: DEFAULT_SETTINGS };
/** For screenshots in a report: only the data. */
export const PRINT: Partial<Prefs> = { trees: 'off', people: 'off', numbers: true, weather: 'clear', alive: false };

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
      alive: flag(v.alive, d.alive),
      sound: flag(v.sound, d.sound),
      move: { look: between(m.look, 0.3, 3, 1), invert: flag(m.invert, false), alwaysRun: flag(m.alwaysRun, false), fov: between(m.fov, 45, 95, 65) }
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
