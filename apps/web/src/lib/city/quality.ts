/** Keeps movement smooth. When frames get slow, it draws shadows less often first, and then fewer pixels. Pure. */
export interface Quality {
  level: number;
  /** Frames and seconds since the last decision. */
  frames: number;
  time: number;
  /** After a step up that failed, it does not try again. */
  settled: boolean;
  rose: boolean;
  /** Goes up with each very slow frame, and slowly down with each quick one. */
  stuck: number;
}
export const LEVELS = [
  { shadowEvery: 1, pixels: 1 },
  { shadowEvery: 3, pixels: 1 },
  { shadowEvery: 6, pixels: 0.8 },
  { shadowEvery: 12, pixels: 0.62 },
  { shadowEvery: 30, pixels: 0.5 },
  { shadowEvery: 90, pixels: 0.3 } // a computer with no graphics card
] as const;
/** Names of the parts that draw with the processor, because there is no graphics card. Then the city starts in a light form. */
const isSoftware = (renderer: string) => /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer);
/**
 * Does the browser draw with the processor? The name tells it, but Safari gives the same name on every computer. Then
 * `measure` decides: the time in ms of the picture in renderer.ts. Cards need about 5 ms, processors 150 ms and more.
 */
export const hasNoCard = (renderer: string, measure: () => number) => isSoftware(renderer) || (/^apple gpu$/i.test(renderer.trim()) && measure() > 50);
export const startQuality = (level = 1): Quality => ({ level, frames: 0, time: 0, settled: level === LEVELS.length - 1, rose: false, stuck: 0 });
/** Even a still picture has fewer pixels at the last level: one full frame can stop such a computer for seconds. */
export const stillPixels = (q: Quality) => (q.level === LEVELS.length - 1 ? 0.6 : 1);

const SLOW = 1 / 45;
const FAST = 1 / 57;

/** Add one frame of `dt` seconds. Returns true when the level changed. */
export function measure(q: Quality, dt: number): boolean {
  if (dt > 0.25) {
    // One long frame is a tab that slept, or a load. Many near each other are a computer that cannot draw this.
    // Software drawing gives one quick frame after every two long ones, so a quick frame must not clear the count.
    // Frames of more than a second are worse: two are enough.
    q.stuck += dt > 1 ? 1.5 : 1;
    if (q.stuck < 3 || q.level === LEVELS.length - 1) return false;
    Object.assign(q, { level: LEVELS.length - 1, frames: 0, time: 0, stuck: 0, settled: true, rose: false });
    return true;
  }
  q.stuck = Math.max(0, q.stuck - 0.25);
  q.frames++;
  q.time += dt;
  if (q.frames < 30 && (q.time < 1.2 || q.frames < 6)) return false; // slow frames: decide sooner
  const mean = q.time / q.frames;
  // Under 10 frames each second, small steps down take too long.
  if (mean > SLOW && q.level < LEVELS.length - 1) {
    if (q.rose) q.settled = true;
    Object.assign(q, { level: mean > 0.1 ? LEVELS.length - 1 : q.level + 1, frames: 0, time: 0, rose: false });
    return true;
  }
  if (mean < FAST && q.frames >= 240 && q.level > 0 && !q.settled) {
    Object.assign(q, { level: q.level - 1, frames: 0, time: 0, rose: true });
    return true;
  }
  if (q.frames >= 240) Object.assign(q, { frames: 0, time: 0, rose: false });
  return false;
}

/**
 * The life of a city that nobody turns: cars and people move, and the camera stands still. It keeps every pixel, and it
 * draws at most 30 frames each second, so a laptop stays cool. A computer that is too slow for that gets a still city.
 */
export interface Calm {
  /** Seconds since the last drawn frame. */
  owed: number;
  frames: number;
  /** How many of those frames were too slow. */
  slow: number;
  /** Seconds that the city stays still, because the frames were too slow. */
  rest: number;
}
export const startCalm = (): Calm => ({ owed: 0, frames: 0, slow: 0, rest: 0 });
const CALM_FRAME = 1 / 31;
const TOO_SLOW = 1 / 12;
const REST = 60;

/** Add `dt` real seconds. Returns the seconds that the city must move now, or 0 for no new frame. */
export function calmStep(c: Calm, dt: number): number {
  if (c.rest > 0) {
    c.rest -= dt;
    return 0;
  }
  c.owed += dt;
  if (c.owed < CALM_FRAME) return 0;
  const step = c.owed;
  c.owed = 0;
  if (step < 1.5) { // longer is a tab that slept
    c.frames++;
    if (step > TOO_SLOW) c.slow++;
  }
  if (c.frames >= 24) {
    // Most of them must be slow. A few long frames at the start are the page that loads, and not a slow computer.
    if (c.slow > c.frames / 2) c.rest = REST;
    c.frames = c.slow = 0;
  }
  return Math.min(step, 0.1);
}
