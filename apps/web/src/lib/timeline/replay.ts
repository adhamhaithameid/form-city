import { msg } from '../i18n/msg';
import { createReplay, onFullScale, type Aggregates, type Timeline } from '@form-city/core';
import { generateCity, replayCity, type CitySpec } from '@form-city/city';
import type { Project } from '../wizard/wizard';

/**
 * Replay of a project. `at(step)` gives the city and the aggregates after the first `step` responses.
 * The layout is the full city's, and only floors change. Floors come from shares against the whole table,
 * so a building never loses a floor. The aggregates stay honest: shares are of the responses so far.
 */
export function createCityReplay(project: Project, timeline: Timeline) {
  const replay = createReplay(project.dataset, project.table, timeline, project.aggregates, project.themes);
  const config = { seed: project.seed, scaleMode: project.scaleMode, tiers: project.tiers };
  return {
    at(step: number): { city: CitySpec; aggregates: Aggregates } {
      const part = replay.at(step);
      // The full response count sets the count scale, so a floor means the same number of answers at every step.
      const scaled = { ...onFullScale(part, project.aggregates), responseCount: project.dataset.responseCount };
      return { city: replayCity(project.city, generateCity(scaled, project.dataset, config)), aggregates: part };
    }
  };
}

/** All floors of a city. The page shows it as a data attribute, so tests can see that the city grew. */
export const totalFloors = (city: CitySpec): number => city.buildings.reduce((n, b) => n + b.units.reduce((m, u) => m + u.floors, 0), 0);

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-03-01 08:00" (UTC) for the response at `step` (1 is the first). Step 0 has no response yet. */
export function stepLabel(timeline: Timeline, step: number): string {
  const t = timeline.times[Math.min(step, timeline.times.length) - 1];
  if (t === undefined) return msg('Before the first response');
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Seconds a full replay takes while playing. */
export const PLAY_SECONDS = 12;
const MOST = 0.25; // seconds that one frame can count

/**
 * The step after `dt` seconds of play. A fraction is kept in `at`, so slow replays of few rows still move. A slow frame
 * counts as a quarter of a second at most: on a slow computer the replay takes longer, and it does not skip to the end.
 */
export const advance = (at: number, total: number, dt: number): number => Math.min(total, at + (Math.min(dt, MOST) * total) / PLAY_SECONDS);
