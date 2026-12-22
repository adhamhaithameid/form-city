import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { BANNER, TOTAL, clothPoint, flightPath } from './plane';

describe('banner cloth', () => {
  it('does not move at the pole, wherever the cloth is in its wave', () => {
    for (const t of [0, 0.7, 3.1, 9]) {
      for (const v of [-1, 0, 1]) {
        const [x, y, z] = clothPoint(0, v, t);
        expect(x).toBeCloseTo(0, 9);
        expect(y).toBeCloseTo((v * BANNER.height) / 2, 9);
        expect(z).toBeCloseTo(0, 9);
      }
    }
  });

  it('ripples more toward the free end', () => {
    const swing = (s: number) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let t = 0; t < 4; t += 0.05) {
        const z = clothPoint(s, 0, t)[2];
        lo = Math.min(lo, z);
        hi = Math.max(hi, z);
      }
      return hi - lo;
    };
    expect(swing(0.25)).toBeGreaterThan(swing(0.05));
    expect(swing(1)).toBeGreaterThan(swing(0.5));
    expect(swing(1)).toBeGreaterThan(1.5); // enough to see
  });

  it('hangs lower at the free end than at the pole, and is as long as the banner', () => {
    const pole = clothPoint(0, 0, 1.2);
    const end = clothPoint(1, 0, 1.2);
    expect(end[1]).toBeLessThan(pole[1] - 1);
    expect(-end[0]).toBeGreaterThan(BANNER.length - 1.5);
    expect(-end[0]).toBeLessThan(BANNER.length + 1.5);
  });

  it('always gives finite numbers and the same answer for the same input', () => {
    for (let s = 0; s <= 1; s += 0.1) for (let t = 0; t < 30; t += 3.3) expect(clothPoint(s, 0.4, t).every(Number.isFinite)).toBe(true);
    expect(clothPoint(0.6, -0.3, 5.5)).toEqual(clothPoint(0.6, -0.3, 5.5));
  });
});

describe('flight path', () => {
  const cam = (aspect: number) => {
    const c = new PerspectiveCamera(40, aspect, 0.2, 3000);
    c.position.set(-6, 42, 132);
    c.lookAt(new Vector3(20, 22, -70));
    c.updateMatrixWorld();
    return c;
  };

  for (const [name, aspect] of [['wide', 1.6], ['square', 1], ['phone', 0.46]] as const) {
    it(`starts left of the screen and ends right of it, at one height on screen (${name})`, () => {
      const c = cam(aspect);
      const { start, end } = flightPath(c);
      const a = start.clone().project(c);
      const b = end.clone().project(c);
      expect(a.x).toBeLessThan(-1);
      expect(b.x).toBeGreaterThan(1);
      expect(a.y).toBeCloseTo(0.2, 2);
      expect(b.y).toBeCloseTo(0.2, 2);
    });
  }

  it('leaves room for the whole plane and banner to be off screen at both ends', () => {
    const c = cam(1.6);
    const { start, end } = flightPath(c);
    const along = end.clone().sub(start);
    const crossing = along.length();
    // The visible part of the lane is two NDC units of the lane's span: [-1, 1].
    const visible = (crossing * 2) / (Math.abs(start.clone().project(c).x) + Math.abs(end.clone().project(c).x));
    expect(visible * (Math.abs(start.clone().project(c).x) - 1)).toBeGreaterThanOrEqual(TOTAL - 1);
  });

  it('is horizontal, so the plane flies level', () => {
    const { start, end } = flightPath(cam(1.6));
    expect(Math.abs(end.y - start.y)).toBeLessThan(0.01);
  });
});
