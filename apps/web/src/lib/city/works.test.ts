import { expect, test } from 'vitest';
import { CYCLE, FLOORS, TO_ROAD, progress, raising, worksAt } from './works';
import type { Box } from './boxes';

const SITE = { x: 100, z: -40 };
const times = Array.from({ length: Math.ceil(CYCLE * 4) }, (_, i) => i / 4);
const at = (t: number) => worksAt(SITE, t).placed.map((p) => ({ ...p, x: p.x - SITE.x, z: p.z - SITE.z }));
const seen = (p: { y?: number }) => (p.y ?? 0) > -10;

test('the list has the same models in the same order at every time, so a batch can move them', () => {
  const names = at(0).map((p) => p.model);
  for (const t of [0, 7.3, 44, 90, 130, 170, CYCLE - 1, CYCLE + 5]) expect(at(t).map((p) => p.model)).toEqual(names);
});

test('the house grows floor by floor, gets its walls, and comes down again', () => {
  const floors = times.map((t) => at(t).filter((p) => (p.model === 'site.frame' || p.model === 'site.walls') && seen(p) && (p.s as number[])[1]! > 0.9).length);
  expect(Math.max(...floors)).toBeGreaterThanOrEqual(FLOORS);
  expect(floors[0]).toBe(0);
  expect(floors.at(-1)).toBe(0);
  const walls = (t: number) => at(t).filter((p) => p.model === 'site.walls' && seen(p)).length;
  const full = times.find((t) => progress(t).roof === 1)!;
  expect(walls(full + 2)).toBe(FLOORS);
  for (const t of times) { const p = progress(t); expect(p.walls).toBeLessThanOrEqual(p.frame + 0.001); } // no wall without a frame
});

test('nothing jumps: machines drive, swing, and lift', () => {
  const step = 0.05;
  let last = at(0);
  const jumps = new Set<string>();
  for (let t = step; t < CYCLE + 5; t += step) { // and into the next cycle
    const now = at(t);
    now.forEach((p, i) => {
      const q = last[i]!;
      if (!seen(p) || !seen(q) || p.model.startsWith('site') || p.model.startsWith('worker') || p.model === 'crane.load') return;
      if (Math.hypot(p.x - q.x, (p.y ?? 0) - (q.y ?? 0), p.z - q.z) > 1.6) jumps.add(`${p.model} at ${t.toFixed(1)}`);
    });
    last = now;
  }
  expect([...jumps]).toEqual([]);
});

test('a truck comes by the road, and it beeps only when it drives back', () => {
  const body = (t: number) => at(t).find((p) => p.model === 'dump.body')!;
  expect(body(4).z).toBeCloseTo(-TO_ROAD - 1.6, 0);
  expect(body(20).x).toBeCloseTo(1.6);
  const beeps = times.filter((t) => worksAt(SITE, t).noises.some((n) => n.kind === 'reverse' && n.level === 1));
  expect(beeps.length).toBeGreaterThan(8);
  for (const t of beeps.slice(0, 20)) { const [a, b] = [body(t), body(t + 0.2)]; if (seen(b) && a.z > -TO_ROAD && a.ry === 0 && b.z !== a.z) expect(b.z).toBeLessThan(a.z); }
});

test('there is noise while people work, and none after', () => {
  const kinds = new Set(times.flatMap((t) => worksAt(SITE, t).noises.map((n) => n.kind)));
  expect([...kinds].sort()).toEqual(['bulldozer', 'crane', 'digger', 'hammer', 'mixer', 'reverse']);
  const rest = times.find((t) => progress(t).roof === 1)! + 6;
  expect(worksAt(SITE, rest).noises.filter((n) => n.kind === 'hammer' || n.kind === 'crane')).toEqual([]);
});

test('the opening: a crane for each site that is not ready, and scaffold at the height of the box', () => {
  const box = (part: Box['part'], y: number, h: number): Box => ({ key: part, part, questionId: 'q', optionId: 'o', districtId: 'd', position: [0, y, 0], scale: [3, h, 3], color: '#fff', facade: 'stone' }) as Box;
  const boxes = [box('podium', 0.1, 0.2), box('body', 5, 10)];
  expect(raising(boxes, () => 1, 0)).toEqual([]);
  expect(raising(boxes, () => 0, 0)).toEqual([]);
  const half = raising(boxes, () => 0.5, 1);
  expect(half.filter((p) => p.model === 'crane.mast')).toHaveLength(1);
  const scaffold = half.find((p) => p.model === 'scaffold')!;
  expect((scaffold.y ?? 0) + (scaffold.s as number[])[1]!).toBeCloseTo(5.1);
});
