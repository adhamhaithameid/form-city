/** Keeps movement smooth. When frames get slow, it draws shadows less often first, and then fewer pixels. Pure. */
export interface Quality {
  level: number;
  /** Frames and seconds since the last decision. */
  frames: number;
  time: number;
  /** After a step up that failed, it does not try again. */
  settled: boolean;
  rose: boolean;
}
export const LEVELS = [
  { shadowEvery: 1, pixels: 1 },
  { shadowEvery: 3, pixels: 1 },
  { shadowEvery: 6, pixels: 0.8 },
  { shadowEvery: 12, pixels: 0.62 },
  { shadowEvery: 30, pixels: 0.5 }
] as const;
export const startQuality = (level = 1): Quality => ({ level, frames: 0, time: 0, settled: false, rose: false });

const SLOW = 1 / 45;
const FAST = 1 / 57;

/** Add one frame of `dt` seconds. Returns true when the level changed. */
export function measure(q: Quality, dt: number): boolean {
  if (dt > 0.25) return false; // the tab slept, or a load: not a slow scene
  q.frames++;
  q.time += dt;
  if (q.frames < 30) return false;
  const mean = q.time / q.frames;
  if (mean > SLOW && q.level < LEVELS.length - 1) {
    if (q.rose) q.settled = true;
    Object.assign(q, { level: q.level + 1, frames: 0, time: 0, rose: false });
    return true;
  }
  if (mean < FAST && q.frames >= 240 && q.level > 0 && !q.settled) {
    Object.assign(q, { level: q.level - 1, frames: 0, time: 0, rose: true });
    return true;
  }
  if (q.frames >= 240) Object.assign(q, { frames: 0, time: 0, rose: false });
  return false;
}
