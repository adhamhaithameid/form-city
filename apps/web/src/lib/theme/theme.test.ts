import { describe, expect, test } from 'vitest';
import { atmosphere, isMode, nextMode, readMode, resolve, stepPhase } from './theme';

describe('mode', () => {
  test('system follows the operating system; day and night do not', () => {
    expect(resolve('system', true)).toBe('night');
    expect(resolve('system', false)).toBe('day');
    expect(resolve('day', true)).toBe('day');
    expect(resolve('night', false)).toBe('night');
  });

  test('the button cycles system, day, night, and back', () => {
    expect(nextMode('system')).toBe('day');
    expect(nextMode('day')).toBe('night');
    expect(nextMode('night')).toBe('system');
  });

  test('stored values: only the three modes are accepted', () => {
    expect(readMode('night')).toBe('night');
    for (const bad of [null, '', 'dark', 'NIGHT', '<script>']) expect(readMode(bad)).toBe('system');
    expect(isMode(5)).toBe(false);
  });
});

describe('atmosphere', () => {
  test('phase 0 is day and phase 1 is night', () => {
    expect(atmosphere(0).emissiveIntensity).toBe(0);
    expect(atmosphere(0).stars).toBe(0);
    expect(atmosphere(1).stars).toBe(1);
    expect(atmosphere(1).emissiveIntensity).toBeGreaterThan(0);
    expect(atmosphere(1).lightIntensity).toBeLessThan(atmosphere(0).lightIntensity);
  });

  test('dusk blends: every number lies between day and night, and colors are valid hex', () => {
    const d = atmosphere(0);
    const n = atmosphere(1);
    const m = atmosphere(0.5);
    for (const k of ['ambient', 'lightIntensity', 'emissiveIntensity', 'stars'] as const) {
      expect(m[k]).toBeGreaterThanOrEqual(Math.min(d[k], n[k]) - 1e-9);
      expect(m[k]).toBeLessThanOrEqual(Math.max(d[k], n[k]) + 1e-9);
    }
    for (const k of ['skyTop', 'skyBottom', 'ground', 'light', 'emissive'] as const) expect(m[k]).toMatch(/^#[0-9a-f]{6}$/);
  });

  test('phase outside 0 to 1 is clamped', () => {
    expect(atmosphere(-3)).toEqual(atmosphere(0));
    expect(atmosphere(9)).toEqual(atmosphere(1));
  });

  test('night is darker than day in the sky and the light', () => {
    const lum = (c: string) => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16);
    expect(lum(atmosphere(1).skyTop)).toBeLessThan(lum(atmosphere(0).skyTop));
    expect(lum(atmosphere(1).ground)).toBeLessThan(lum(atmosphere(0).ground));
  });
});

describe('stepPhase', () => {
  test('moves toward the target, never past it, and stops there', () => {
    let p = 0;
    const seen: number[] = [];
    for (let i = 0; i < 100 && p !== 1; i++) {
      p = stepPhase(p, 1, 0.1, false);
      seen.push(p);
    }
    expect(p).toBe(1);
    expect(seen.every((x, i) => i === 0 || x >= seen[i - 1]!)).toBe(true);
    expect(Math.max(...seen)).toBe(1);
    expect(seen.length).toBeGreaterThan(5); // it is an animation, not a jump
  });

  test('moves down too, and a big frame time does not overshoot', () => {
    expect(stepPhase(1, 0, 0.1, false)).toBeLessThan(1);
    expect(stepPhase(1, 0, 0.5, false)).toBe(0); // a frame of half a second: no dusk to show
    expect(stepPhase(0.1, 0, 5, false)).toBe(0);
    expect(stepPhase(0.9, 1, 5, false)).toBe(1);
  });

  test('reduced motion jumps at once', () => {
    expect(stepPhase(0, 1, 0.016, true)).toBe(1);
    expect(stepPhase(1, 0, 0.016, true)).toBe(0);
  });
});
