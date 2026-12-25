/**
 * How sharp and how rich the picture is. The app measures this computer once, behind the loader, and then keeps the answer:
 * a picture that changes its sharpness while you move looks as if it flashes. Pure.
 */
export interface Quality {
  level: number;
  /** Frames and seconds since the last decision. */
  frames: number;
  time: number;
  /** Goes up with each very slow frame, and slowly down with each quick one. */
  stuck: number;
}
/** `pixels` is a share of the points of the screen, on each side. `simple` has no soft shade, light rays, and glow. */
export const LEVELS = [
  { pixels: 1, simple: false },
  { pixels: 0.85, simple: false },
  { pixels: 0.75, simple: false },
  { pixels: 0.65, simple: false },
  { pixels: 0.65, simple: true },
  { pixels: 0.55, simple: true }, // the last one for a graphics card, and the choice "low"
  { pixels: 0.45, simple: true } // a computer with no graphics card
] as const;
export const LOW = LEVELS.length - 2;
export const WEAK = LEVELS.length - 1;
/** Pixels of the picture for each unit of the page. A screen with normal points never gets less than all of them, or it looks blurred. */
export const ratioOf = (level: number, screen: number) => (level === WEAK ? screen * LEVELS[level].pixels : Math.max(Math.min(1, screen), screen * LEVELS[level].pixels));
const GOOD = 15.5; // ms for the card, with the time to read the picture back. A screen with 60 pictures each second gives 16.7
/** The best level that this computer can draw. `time` draws the whole city at a level, and gives the ms that it took. */
export function pickLevel(time: (level: number) => number): number {
  for (let i = 0; i < LOW; i++) if (time(i) < GOOD) return i;
  return LOW;
}
/** Names of the parts that draw with the processor, because there is no graphics card. Then the city starts in a light form. */
const isSoftware = (renderer: string) => /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer);
/**
 * Does the browser draw with the processor? The name tells it, but Safari gives the same name on every computer. Then
 * `measure` decides: the time in ms of the picture in renderer.ts. Cards need about 5 ms, processors 150 ms and more.
 */
export const hasNoCard = (renderer: string, measure: () => number) => isSoftware(renderer) || (/^apple gpu$/i.test(renderer.trim()) && measure() > 50);
export const startQuality = (level = 0): Quality => ({ level, frames: 0, time: 0, stuck: 0 });

const SLOW = 1 / 24;
const WINDOW = 4; // seconds: a short stop is another program, and not a slow card

/**
 * Add one frame of `dt` seconds. Returns true when the level changed. It only goes down, and only when the picture is
 * clearly too slow for some seconds. To go up again would be one more change that everybody sees.
 */
export function measure(q: Quality, dt: number): boolean {
  if (q.level === WEAK) return false;
  const down = (level: number) => { Object.assign(q, { level, frames: 0, time: 0, stuck: 0 }); return true; };
  if (dt > 0.25) {
    // One long frame is a tab that slept, or a load. Many near each other are a computer that cannot draw this.
    // Software drawing gives one quick frame after every two long ones, so a quick frame must not clear the count.
    q.stuck += dt > 1 ? 1.5 : 1;
    if (q.stuck < (q.level === LOW ? 9 : 4)) return false;
    return down(q.level === LOW ? WEAK : LOW);
  }
  q.stuck = Math.max(0, q.stuck - 0.25);
  q.frames++;
  q.time += dt;
  if (q.time < WINDOW) return false;
  const mean = q.time / q.frames;
  q.frames = q.time = 0;
  if (q.level === LOW || mean < SLOW) return false;
  return down(mean > 2 * SLOW ? LOW : q.level + 1);
}

/**
 * The life of a city that nobody has touched for some seconds: cars and people move, and the camera stands still. It draws
 * at most 30 frames each second, so a laptop stays cool. A computer that is too slow for that gets a still city.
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
