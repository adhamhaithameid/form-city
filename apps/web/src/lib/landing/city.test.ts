import { describe, expect, it } from 'vitest';
import { PITCH, WINDOW, h2, isPark } from './common';
import { planWindow } from './city';
import { signal } from './street';

const hero = { x: 10, z: -60 };
const cam = { x: -6, z: 132 };

describe('the city has no edge', () => {
  it('makes the same blocks every time', () => {
    const a = planWindow(3, -2, false, hero, cam);
    const b = planWindow(3, -2, false, hero, cam);
    expect(b.parts).toEqual(a.parts);
  });

  it('is full of buildings far from the start, in every direction', () => {
    for (const [ci, cj] of [[400, 0], [-400, 0], [0, 400], [0, -400], [-1200, 900]]) {
      const w = planWindow(ci, cj, false, hero, cam);
      expect(w.parts.length, `cell ${ci},${cj}`).toBeGreaterThan(2000);
      const near = w.parts.filter((p) => Math.abs(p.x - ci * PITCH) < 3 * PITCH && Math.abs(p.z - cj * PITCH) < 3 * PITCH);
      expect(near.length, `near ${ci},${cj}`).toBeGreaterThan(0);
    }
  });

  it('keeps a building the same when the window moves', () => {
    const key = (p: { x: number; z: number; h: number }) => `${p.x.toFixed(3)},${p.z.toFixed(3)},${p.h.toFixed(3)}`;
    const a = new Set(planWindow(0, 0, false, hero, cam).parts.map(key));
    const b = planWindow(4, 4, false, hero, cam).parts.filter((p) => Math.abs(p.x) < 10 * PITCH && Math.abs(p.z) < 10 * PITCH && p.y === 0);
    expect(b.length).toBeGreaterThan(100);
    expect(b.every((p) => a.has(key(p)))).toBe(true);
  });

  it('covers at least WINDOW blocks each way', () => {
    const w = planWindow(0, 0, false, hero, cam);
    const xs = w.parts.map((p) => p.x);
    expect(Math.max(...xs)).toBeGreaterThan((WINDOW - 2) * PITCH);
    expect(Math.min(...xs)).toBeLessThan(-(WINDOW - 2) * PITCH);
  });

  it('has building sites with machines, and a tree on most sidewalks', () => {
    const w = planWindow(0, 0, false, hero, cam);
    expect(w.sites.length).toBeGreaterThan(40);
    expect(w.sites.length).toBeLessThan(250);
    const near = (x: number, z: number) => w.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 6);
    expect(near(0.5 * PITCH, 3 * PITCH)).toBe(true);
    expect(w.trees.length).toBeGreaterThan(3000);
  });

  it('has parks as well as towers', () => {
    const w = planWindow(0, 0, false, hero, cam);
    expect(w.parks.length).toBeGreaterThan(20);
    expect(w.trees.length).toBeGreaterThan(200);
    expect(isPark(0, 0)).toBeTypeOf('boolean');
  });
});

describe('h2', () => {
  it('is repeatable and spread over [0, 1)', () => {
    expect(h2(5, -3, 2)).toBe(h2(5, -3, 2));
    const v = Array.from({ length: 2000 }, (_, i) => h2(i, i * 7, 1));
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...v)).toBeLessThan(1);
    expect(v.reduce((a, b) => a + b, 0) / v.length).toBeGreaterThan(0.45);
  });
});

describe('traffic signals', () => {
  it('never show green to both roads, and every light turns red and green', () => {
    const seen = new Set<number>();
    for (let t = 0; t < 48; t += 0.5) {
      const s = signal(2, -3, t);
      expect(s.avenue === 0 && s.street === 0).toBe(false);
      seen.add(s.avenue);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});
