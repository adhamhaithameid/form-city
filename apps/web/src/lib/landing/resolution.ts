/**
 * How many pixels the scene draws. Fewer when frames are slow, more again when there is room.
 * A step up that goes slow is not tried a second time, so the picture never flips back and forth.
 */
export type Resolution = {
  dpr: number; // device pixels per CSS pixel, now
  max: number; // the most this screen should draw
  lock: number; // a step up to this value went slow; stay below it (Infinity: no lock)
  wait: number; // seconds left in which a slow frame blames the last step up
  slow: number; // slow frames counted, decays
  fast: number; // fast frames in a row
};

export const MIN_DPR = 0.75;
const STEP = 0.8;

export const makeResolution = (max: number): Resolution => ({ dpr: max, max, lock: Infinity, wait: 0, slow: 0, fast: 0 });

/** Feed one frame time (seconds). Returns true when `dpr` changed. */
export function stepResolution(r: Resolution, dt: number): boolean {
  if (dt > 0.034) {
    r.slow++;
    r.fast = 0;
  } else {
    r.slow = Math.max(0, r.slow - 1);
    r.fast = dt < 0.02 ? r.fast + 1 : 0;
  }
  if (r.wait > 0) r.wait -= dt;
  const before = r.dpr;
  if (r.slow > 40 && r.dpr > MIN_DPR) {
    if (r.wait > 0) r.lock = Math.min(r.lock, r.dpr); // slow right after a step up
    r.dpr = Math.max(MIN_DPR, r.dpr * STEP);
    r.slow = 0;
  } else if (r.fast > 240 && r.dpr < r.max && r.dpr / STEP < r.lock - 1e-6) {
    r.dpr = Math.min(r.max, r.dpr / STEP); // the next step must land below a value that went slow
    r.fast = 0;
    r.wait = 4;
  }
  return r.dpr !== before;
}

/**
 * Is WebGL drawn by the processor, with no graphics card? Then one frame of the city takes about a second, so the page
 * shows a still picture instead. Chrome calls its own such renderer SwiftShader; Windows calls its one the Basic Render Driver.
 */
export const isSoftwareRenderer = (name: string) => /swiftshader|basic render driver/i.test(name);
