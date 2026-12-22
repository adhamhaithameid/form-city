import { describe, expect, it } from 'vitest';
import { MIN_DPR, makeResolution, isSoftwareRenderer, stepResolution } from './resolution';

const run = (r: ReturnType<typeof makeResolution>, frames: number, dt: number) => {
  let changes = 0;
  for (let i = 0; i < frames; i++) if (stepResolution(r, dt)) changes++;
  return changes;
};

describe('scene resolution', () => {
  it('stays put when frames are healthy and it is already at the maximum', () => {
    const r = makeResolution(2);
    expect(run(r, 2000, 1 / 60)).toBe(0);
    expect(r.dpr).toBe(2);
  });

  it('drops after sustained slow frames, and never below the floor', () => {
    const r = makeResolution(2);
    run(r, 45, 0.05);
    expect(r.dpr).toBeCloseTo(1.6);
    run(r, 5000, 0.05);
    expect(r.dpr).toBe(MIN_DPR);
  });

  it('ignores a few slow frames (a hitch is not a slow machine)', () => {
    const r = makeResolution(2);
    for (let i = 0; i < 30; i++) {
      run(r, 5, 0.05);
      run(r, 20, 1 / 60);
    }
    expect(r.dpr).toBe(2);
  });

  it('rises again, one step at a time, after fast frames, and stops at the maximum', () => {
    const r = makeResolution(2);
    run(r, 45, 0.05); // 1.6
    run(r, 245, 1 / 90);
    expect(r.dpr).toBeCloseTo(2);
    run(r, 2000, 1 / 90);
    expect(r.dpr).toBe(2);
  });

  it('locks a step up that goes slow, and does not try it again', () => {
    const r = makeResolution(2);
    run(r, 45, 0.05); // 1.6
    run(r, 245, 1 / 90); // back to 2, waiting 4 s
    run(r, 45, 0.05); // slow right after the step up: down to 1.6, lock at 2
    expect(r.dpr).toBeCloseTo(1.6);
    expect(r.lock).toBe(2);
    const changes = run(r, 5000, 1 / 90);
    expect(r.dpr).toBeCloseTo(1.6); // still locked below 2
    expect(changes).toBe(0);
  });
});

describe('a machine with no graphics card', () => {
  it('is known by the name of its renderer', () => {
    expect(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)')).toBe(true);
    expect(isSoftwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe(true);
    expect(isSoftwareRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe(false);
    expect(isSoftwareRenderer('')).toBe(false);
  });
});
