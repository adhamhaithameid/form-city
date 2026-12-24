/** Keeps movement smooth. When frames get slow, it draws shadows less often first, and then fewer pixels. Pure. */
export interface Quality {
  level: number;
  /** Frames and seconds since the last decision. */
  frames: number;
  time: number;
  /** Frames to wait before the next step up. After a step up that failed, it is a long time. */
  wait: number;
  rose: boolean;
  /** Goes up with each very slow frame, and slowly down with each quick one. */
  stuck: number;
}
/** A blurred city is worse than one with less soft light, so a computer with a graphics card always keeps 7 of 10 pixels on each side. */
export const LEVELS = [
  { shadowEvery: 1, pixels: 1 },
  { shadowEvery: 3, pixels: 1 },
  { shadowEvery: 4, pixels: 0.85 },
  { shadowEvery: 6, pixels: 0.75 },
  { shadowEvery: 10, pixels: 0.7 }, // here the effects of post.ts stop too
  { shadowEvery: 90, pixels: 0.3 } // a computer with no graphics card
] as const;
/** From this level on, "auto" draws no soft shade, rays, and glow. */
export const PLAIN_LEVEL = 4;
/**
 * The level to start with, before anybody sees the city. `time` draws the whole city with a share of the pixels, and gives
 * the ms that it took. So the picture does not change its sharpness in the first seconds.
 */
export function pickLevel(time: (pixels: number, simple: boolean) => number, from = 1): number {
  for (let i = from; i < PLAIN_LEVEL; i++) if (time(LEVELS[i].pixels, false) < GOOD) return i;
  return PLAIN_LEVEL;
}
const GOOD = 24; // ms for the card alone. Moving people and cars need some more
/** A calm city draws 30 pictures each second. This is the share of the pixels with which the card can do that. */
export const calmPixels = (msForAll: number) => Math.min(1, Math.max(0.8, Math.sqrt(28 / msForAll)));
/** Names of the parts that draw with the processor, because there is no graphics card. Then the city starts in a light form. */
const isSoftware = (renderer: string) => /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer);
/**
 * Does the browser draw with the processor? The name tells it, but Safari gives the same name on every computer. Then
 * `measure` decides: the time in ms of the picture in renderer.ts. Cards need about 5 ms, processors 150 ms and more.
 */
export const hasNoCard = (renderer: string, measure: () => number) => isSoftware(renderer) || (/^apple gpu$/i.test(renderer.trim()) && measure() > 50);
export const startQuality = (level = 1): Quality => ({ level, frames: 0, time: 0, wait: level === LEVELS.length - 1 ? Infinity : 0, rose: false, stuck: 0 });
/** Even a still picture has fewer pixels at the last level: one full frame can stop such a computer for seconds. */
export const stillPixels = (q: Quality) => (q.level === LEVELS.length - 1 ? 0.6 : 1);

const SLOW = 1 / 32;
const FAST = 1 / 40; // clearly quicker than SLOW, so it does not go up and down
const CRAWL = 1 / 8; // only this gives up the last pixels
const LONG = 3600; // frames: about a minute or two. What made the computer slow may be over by then

/** Add one frame of `dt` seconds. Returns true when the level changed. */
export function measure(q: Quality, dt: number): boolean {
  if (dt > 0.25) {
    // One long frame is a tab that slept, or a load. Many near each other are a computer that cannot draw this.
    // Software drawing gives one quick frame after every two long ones, so a quick frame must not clear the count.
    // Frames of more than a second are worse: two are enough.
    q.stuck += dt > 1 ? 1.5 : 1;
    // First without the effects. Another program can be the cause, and a blurred city would be the wrong answer to that.
    const last = q.level >= PLAIN_LEVEL;
    if (q.stuck < (last ? 9 : 3) || q.level === LEVELS.length - 1) return false;
    Object.assign(q, { level: last ? LEVELS.length - 1 : PLAIN_LEVEL, frames: 0, time: 0, stuck: 0, wait: last ? Infinity : LONG, rose: false });
    return true;
  }
  q.stuck = Math.max(0, q.stuck - 0.25);
  q.frames++;
  q.wait--;
  q.time += dt;
  if (q.frames < 30 && (q.time < 1.2 || q.frames < 6)) return false; // slow frames: decide sooner
  const mean = q.time / q.frames;
  if (mean > (q.level === PLAIN_LEVEL ? CRAWL : SLOW) && q.level < LEVELS.length - 1) {
    if (q.rose) q.wait = LONG;
    // Under 10 frames each second, small steps down take too long.
    Object.assign(q, { level: mean > 0.1 && q.level < PLAIN_LEVEL ? PLAIN_LEVEL : q.level + 1, frames: 0, time: 0, rose: false });
    return true;
  }
  if (mean < FAST && q.frames >= 240 && q.level > 0 && q.wait <= 0) {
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
