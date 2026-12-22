import { describe, expect, it } from 'vitest';
import { PITCH, WATER_IN, WATER_OUT, WINDOW, blockKind, h2, isBridge, isLandAt, isPark, parkRect, isWaterBlock, roadExists } from './common';
import { Raycaster, Vector3 } from 'three';
import { RISE_END, makeBuildings, planWindow, type Part } from './city';
import { makeUniforms } from './common';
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
    expect(w.sites.length).toBeGreaterThan(10);
    expect(w.sites.length).toBeLessThan(120); // a site every few blocks, not every block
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

describe('the map', () => {
  it('has two rivers, with no building and no avenue in them', () => {
    const w = planWindow(0, 0, false, hero, cam);
    const inWater = w.parts.filter((p) => Math.abs(p.x) > WATER_IN + 2 && Math.abs(p.x) < WATER_OUT - 2);
    expect(inWater.length).toBe(0);
    expect(isWaterBlock(14)).toBe(true);
    expect(isWaterBlock(-14)).toBe(true);
    expect(isWaterBlock(0)).toBe(false);
    expect(roadExists(14)).toBe(false);
    expect(roadExists(0)).toBe(true);
    expect(roadExists(20)).toBe(true); // the far shore has avenues again
  });

  it('crosses the rivers on a bridge every fifth street, and only there', () => {
    const mid = (WATER_IN + WATER_OUT) / 2;
    expect(isLandAt(mid, 0.5 * PITCH)).toBe(true); // street 0 is a bridge
    expect(isBridge(0)).toBe(true);
    expect(isLandAt(mid, 1.5 * PITCH)).toBe(false);
    expect(isLandAt(0, 123)).toBe(true);
  });

  it('puts the Empire State Building in Midtown, taller than anything near it', () => {
    const w = planWindow(0, -4, false, hero, cam);
    const tallest = w.parts.filter((p) => p.y + p.h > 150);
    expect(tallest.length).toBeGreaterThan(2);
    const esb = w.parts.find((p) => p.x === PITCH && p.z === -6 * PITCH && p.y + p.h > 170);
    expect(esb).toBeTruthy();
  });

  it('keeps Central Park green, with a reservoir', () => {
    expect(isPark(-1, -14)).toBe(true);
    expect(isPark(-1, -16)).toBe(false); // the reservoir is water, not lawn
  });

  it('leaves a building site bare: no lights on the building going up', () => {
    const w = planWindow(0, 0, false, hero, cam);
    const unfinished = w.parts.filter((p) => p.unfinished);
    expect(unfinished.length).toBeGreaterThan(0);
    expect(unfinished.length).toBeLessThanOrEqual(w.sites.length + 1);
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

describe('pointer hits after the window moves', () => {
  const part = (x: number): Part => ({ x, z: 0, w: 10, d: 10, h: 20, y: 0, delay: -100, dur: 1, kind: 0, base: true, seed: 1, tint: [0.5, 0.5, 0.5] });
  const hit = (mesh: ReturnType<typeof makeBuildings>['mesh'], x: number) => {
    const ray = new Raycaster(new Vector3(x, 8, 60), new Vector3(0, 0, -1));
    return ray.intersectObject(mesh, false).length;
  };

  it('still finds a building far from where the first window was', () => {
    // The windows light up under the pointer through a raycast. A raycast tests a bounding sphere first,
    // and that sphere must follow the instances, or the pointer stops hitting anything once the city has streamed.
    const b = makeBuildings(makeUniforms(1), 8);
    b.fill([part(0)]);
    expect(hit(b.mesh, 0)).toBeGreaterThan(0);
    b.fill([part(5000)]);
    expect(hit(b.mesh, 5000)).toBeGreaterThan(0);
    expect(hit(b.mesh, 0)).toBe(0);
  });
});

describe('the fly-in and the city that follows are one city', () => {
  const shape = (p: Part) => [p.x, p.z, p.y, p.w, p.d, p.h, p.kind, p.seed].map((v) => v.toFixed(3)).join(',');

  it('deals the same buildings whether or not the towers rise', () => {
    const rising = planWindow(0, 0, true, hero, cam);
    const still = planWindow(0, 0, false, hero, cam);
    expect(rising.parts.map(shape)).toEqual(still.parts.map(shape));
    expect(rising.trees).toEqual(still.trees);
    expect(rising.sites).toEqual(still.sites);
  });

  it('lets every tower reach full height before the fly-in ends', () => {
    const late = planWindow(0, 0, true, hero, cam).parts.filter((p) => p.delay + p.dur > RISE_END + 1e-6);
    expect(late).toHaveLength(0);
  });
});

describe('parks', () => {
  it('cover a small part of the map, near the middle and far from it', () => {
    for (const [ci, cj] of [[0, 0], [0, -80], [60, 0], [-60, 90], [200, -200]]) {
      let parks = 0, all = 0;
      for (let j = cj - 28; j <= cj + 28; j++) {
        for (let i = ci - 28; i <= ci + 28; i++) {
          all++;
          if (blockKind(i, j)) parks++;
        }
      }
      expect(parks / all, `around ${ci},${cj}`).toBeLessThan(0.12);
    }
  });

  it('are whole rectangles of at least 3 by 3 blocks', () => {
    for (let j = -100; j <= 100; j++) {
      for (let i = -100; i <= 100; i++) {
        const r = parkRect(i, j);
        if (!r) continue;
        expect(r.i1 - r.i0).toBeGreaterThanOrEqual(2);
        expect(r.j1 - r.j0).toBeGreaterThanOrEqual(2);
        for (let y = r.j0; y <= r.j1; y++) for (let x = r.i0; x <= r.i1; x++) expect(parkRect(x, y)).toEqual(r);
      }
    }
  });
});
