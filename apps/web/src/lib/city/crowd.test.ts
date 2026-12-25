import type { CitySpec } from '@form-city/city';
import { expect, test } from 'vitest';
import { INNER, LOT, boxesOf } from './boxes';
import { perPerson, placeOf, planCrowd } from './crowd';
import { dressCity } from './dress';
import { planInside } from './interior';
import { LEVELS, LOW, WEAK, calmStep, hasNoCard, measure, pickLevel, ratioOf, startCalm, startQuality } from './quality';

const city = (n = 7): CitySpec => ({
  version: 3, bounds: { w: 2, d: 1 }, legend: { mode: 'share', perFloor: 4, text: '' }, districts: [{ id: 'a', title: 'A', x: 0, z: 0, w: 2, d: 1 }],
  buildings: [0, 1].map((x) => ({ questionId: `q${x}`, districtId: 'a', kind: 'single' as const, archetype: 'residential.tower', x, z: 0, seed: x + 1, units: Array.from({ length: n }, (_, i) => ({ optionId: `o${i}`, floors: i === n - 1 ? 0 : 3 * i + 2 })) }))
});
const countOf = (_: string, o: string) => [40, 30, 20, 10, 5, 4, 0][Number(o.slice(1))] ?? 1;

test('one person stands for a round number of answers, inside the budget', () => {
  expect(perPerson(500, 700)).toBe(1);
  expect(perPerson(1400, 700)).toBe(2);
  expect(perPerson(100000, 700)).toBe(200);
  for (const total of [1, 699, 701, 9999, 1e7]) expect(total / perPerson(total, 700)).toBeLessThanOrEqual(700);
});

test('the number of people at an answer follows its count, and an empty answer has none', () => {
  const c = planCrowd(city(), countOf, 1000);
  const at = (o: string) => c.people.filter((p) => p.questionId === 'q0' && p.optionId === o).length;
  expect(c.k).toBe(1);
  expect(at('o0')).toBe(40);
  expect(at('o4')).toBe(5);
  expect(at('o6')).toBe(0);
  expect(planCrowd(city(), countOf, 0).people).toEqual([]);
});

test('people stay on their lot and never walk through a building', () => {
  const spec = city();
  const c = planCrowd(spec, countOf, 1000);
  const walls = boxesOf(spec).filter((b) => b.part === 'body' && b.scale[1] > 0.5);
  let bad = 0;
  for (const w of c.people.filter((_, i) => i % 4 === 0)) {
    const lot = spec.buildings.find((b) => b.questionId === w.questionId)!;
    for (let t = 0; t < 60; t += 0.9) {
      const p = placeOf(w, t);
      if (Math.abs(p.x - lot.x * LOT) > LOT / 2 - 3 || p.z > LOT / 2 - 3) bad++;
      if (!p.inside && walls.some((b) => Math.abs(p.x - b.position[0]) < b.scale[0] / 2 - 0.02 && Math.abs(p.z - b.position[2]) < b.scale[2] / 2 - 0.02)) bad++;
    }
  }
  expect(bad).toBe(0);
});

test('dressing is the same each time, stays on its lot, and shows the share of each answer of the open building', () => {
  const spec = city();
  const info = (q: string, o: string) => ({ label: `Answer ${o}`, share: countOf(q, o) / 100, count: countOf(q, o) });
  const dressed = dressCity(spec, { districtId: 'a', questionId: 'q0' }, info, (q) => q, { numbers: true });
  expect(dressCity(spec, { districtId: 'a', questionId: 'q0' }, info, (q) => q, { numbers: true })).toEqual(dressed);
  expect(dressed.labels.map((l) => l.text)).toEqual(expect.arrayContaining(['Answer o0 40%', 'Answer o4 5%', 'q0', 'q1', 'A']));
  expect(dressed.labels.map((l) => l.text)).not.toContain('Answer o6 0%');
  for (const p of dressed.props.filter((x) => !['gate', 'sign.board'].includes(x.model))) expect(Math.min(Math.abs(p.x), Math.abs(p.x - LOT)), p.model).toBeLessThan(INNER / 2 + 0.2);
});

test('a replay shows scaffold only on the answers that still grow', () => {
  const full = city();
  const part: CitySpec = { ...full, buildings: full.buildings.map((b, i) => (i ? b : { ...b, units: b.units.map((u) => ({ ...u, floors: Math.min(u.floors, 4) })) })) };
  const props = dressCity(part, {}, () => undefined, (q) => q, { numbers: false, full }).props;
  expect(props.filter((p) => p.model === 'scaffold').length).toBe(2 * full.buildings[0]!.units.filter((u) => u.floors > 4).length);
  expect(props.filter((p) => p.model === 'crane.mast')).toHaveLength(1);
});

test.each([1, 2, 7, 40])('inside: with %i answers, each has its own floor with its name, its exact count, and its share', (n) => {
  const list = Array.from({ length: n }, (_, i) => ({ optionId: `o${i}`, label: `L${i}`, count: i + 1, share: (i + 1) / 1000, color: '#aabbcc' }));
  const floor = (level: number) => planInside({ title: 'Q', answered: 900, responses: 1000 }, list, level);
  const texts = (level: number) => floor(level).labels.map((l) => l.text);
  expect(texts(0)).toEqual(expect.arrayContaining(['Q', 'L0', '0.1%', '900 of 1,000 answered.']));
  list.forEach((a, i) => {
    expect(texts(i + 1)).toEqual([a.label, `${Math.round(a.share * 1000) / 10}%`, a.count === 1 ? '1 answer' : `${a.count} answers`]);
  });
  // You can stand where the lift opens, and before the wall.
  for (const p of [floor(0), floor(1)]) for (const at of [p.start, { x: 0, z: p.bounds.z0 + 1 }]) expect(p.solids.some((s) => !s.turn && at.x > s.x0 && at.x < s.x1 && at.z > s.z0 && at.z < s.z1)).toBe(false);
});

test('inside: every bar has one scale, and a full track is all people', () => {
  const list = [{ optionId: 'a', label: 'A', count: 50, share: 0.5, color: '#336699' }, { optionId: 'b', label: 'B', count: 25, share: 0.25, color: '#996633' }];
  const bars = planInside({ title: 'Q', answered: 100, responses: 100 }, list, 0).walls.filter((w) => w.h === 0.1);
  expect(bars.map((w) => w.w / bars[0]!.w)).toEqual([1, 0.5, 1, 0.25].map((v) => expect.closeTo(v)));
  const one = planInside({ title: 'Q', answered: 100, responses: 100 }, list, 2).walls.filter((w) => w.h === 0.15);
  expect(one[1]!.w / one[0]!.w).toBeCloseTo(0.25);
});

test('the quality stays the same while the picture is smooth, and goes down only after some slow seconds', () => {
  const q = startQuality(1);
  const run = (dt: number, seconds: number) => { let changes = 0; for (let t = 0; t < seconds; t += dt) if (measure(q, dt)) changes++; return changes; };
  expect(run(1 / 60, 120)).toBe(0);
  expect(run(1 / 32, 120)).toBe(0); // half of the pictures: still no flash
  expect(run(1 / 15, 3)).toBe(0); // another program was busy for a moment
  expect(run(1 / 60, 8)).toBe(0);
  while (!measure(q, 1 / 20));
  expect(q.level).toBe(2);
  expect(run(1 / 60, 600)).toBe(0); // it never goes up again: that would be one more change that you see
  run(1 / 20, 100);
  expect(q.level).toBe(LOW); // slow, but a card never gets the level of a computer with none
  expect(measure(startQuality(), 3)).toBe(false); // a sleeping tab is not a slow scene
});

test('the first level comes from the time of one picture, and a normal screen always gets all its pixels', () => {
  const card = (msForAll: number) => (level: number) => msForAll * LEVELS[level]!.pixels ** 2 * (LEVELS[level]!.simple ? 0.8 : 1);
  expect([8, 18, 30, 37, 200].map((ms) => pickLevel(card(ms)))).toEqual([0, 1, 3, 4, LOW]);
  for (let i = 0; i <= LOW; i++) { expect(ratioOf(i, 1)).toBe(1); expect(ratioOf(i, 2)).toBeGreaterThanOrEqual(1); }
  expect(ratioOf(WEAK, 2)).toBeLessThan(1);
});

test('one person stands for the same number of answers at every step of a replay', () => {
  const few = (q: string, o: string) => Math.round(countOf(q, o) / 10);
  expect(planCrowd(city(), few, 50).k).toBe(1); // its own scale
  const all = planCrowd(city(), countOf, 50);
  expect(all.k).toBe(5);
  const step = planCrowd(city(), few, 50, 218);
  expect(step.k).toBe(all.k);
  expect(step.people.length).toBeLessThan(all.people.length);
});

test('the names of software renderers are known, and real graphics cards are not among them', () => {
  const never = () => { throw new Error('The name is enough here.'); };
  for (const name of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'llvmpipe (LLVM 17.0.6, 256 bits)', 'Microsoft Basic Render Driver']) expect(hasNoCard(name, never)).toBe(true);
  for (const name of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'Mesa Intel(R) UHD Graphics', '']) expect(hasNoCard(name, never)).toBe(false);
});

test('Safari hides the name of the renderer, so the time of one picture decides', () => {
  expect([5, 50, 160].map((ms) => hasNoCard('Apple GPU', () => ms))).toEqual([false, false, true]);
});

test('a computer with no graphics card gets the lowest level soon, and stays there', () => {
  const q = startQuality();
  const long = (dt: number) => measure(q, dt);
  expect([0.6, 0.6, 0.6, 0.6].map(long)).toEqual([false, false, false, true]);
  expect(q.level).toBe(LOW);
  expect(Array.from({ length: 9 }, () => long(0.6)).indexOf(true)).toBe(8); // a few long frames come from a new view, and not from a slow card
  expect(q.level).toBe(WEAK);
  for (let i = 0; i < 1000; i++) measure(q, 1 / 60);
  expect(q.level).toBe(WEAK);
  const software = startQuality(); // measured with SwiftShader: one quick frame after every two long ones
  for (let i = 0; i < 6; i++) for (const dt of [1.4, 1.2, 0.016]) measure(software, dt);
  expect(software.level).toBe(WEAK);
  const loads = startQuality();
  for (let i = 0; i < 5; i++) { measure(loads, 0.6); for (let k = 0; k < 10; k++) measure(loads, 1 / 60); }
  expect(loads.level).toBe(startQuality().level);
});

test('a calm city draws at most 30 frames each second, and rests when the computer is too slow', () => {
  const quick = startCalm();
  let drawn = 0;
  let moved = 0;
  for (let i = 0; i < 600; i++) { const s = calmStep(quick, 1 / 60); if (s) drawn++; moved += s; }
  expect(drawn).toBeGreaterThan(240);
  expect(drawn).toBeLessThanOrEqual(310);
  expect(moved).toBeCloseTo(10, 0); // the clock of the city is the real clock
  const slow = startCalm();
  for (let i = 0; i < 24; i++) calmStep(slow, 0.2);
  expect(calmStep(slow, 0.2)).toBe(0); // it rests
  for (let i = 0; i < 300; i++) calmStep(slow, 0.2);
  expect(calmStep(slow, 0.2)).toBeGreaterThan(0); // and tries again after a minute
  const loading = startCalm(); // three long frames while the page loads, and then a quick computer
  for (const dt of [1.2, 0.9, 1.1]) calmStep(loading, dt);
  for (let i = 0; i < 60; i++) expect(calmStep(loading, 1 / 30)).toBeGreaterThan(0);
  const slept = startCalm();
  expect(calmStep(slept, 500)).toBeLessThanOrEqual(0.1); // a tab that slept does not jump
});
