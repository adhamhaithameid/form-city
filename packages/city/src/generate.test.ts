import { aggregate, buildDataset, buildTimeline, createReplay, onFullScale, parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { DISTRICTS_PER_ROW, LOTS_PER_ROW, MAX_FLOORS, generateCity, replayCity } from './generate';
import type { CitySpec } from './types';

/** n questions, 10 responses. Question k has answers "a".."c" with a fixed spread. */
function csv(questions: number): string {
  const head = ['Timestamp', ...Array.from({ length: questions }, (_, k) => `Question ${k + 1}`)].join(',');
  const rows = Array.from({ length: 10 }, (_, r) =>
    [`2026/11/02 9:0${r}:00 AM GMT+2`, ...Array.from({ length: questions }, (_, k) => ['a', 'a', 'a', 'a', 'a', 'b', 'b', 'b', 'c', k % 2 ? 'a' : 'c'][r])].join(',')
  );
  return [head, ...rows].join('\n');
}

function city(questions: number, cfg: { seed: number; scaleMode?: 'share' | 'count' } = { seed: 1 }): CitySpec {
  const table = parseTable(csv(questions));
  const dataset = buildDataset(table, { name: 'x' });
  return generateCity(aggregate(dataset, table), dataset, cfg);
}

describe('determinism (M2 criterion 1)', () => {
  test('same input twice gives identical JSON', () => {
    expect(JSON.stringify(city(9))).toBe(JSON.stringify(city(9)));
  });

  test('a different seed changes seeds only, never positions or floors', () => {
    const a = city(6, { seed: 1 });
    const b = city(6, { seed: 2 });
    const strip = (c: CitySpec) => c.buildings.map((b) => ({ ...b, seed: 0 }));
    expect(strip(a)).toEqual(strip(b));
    expect(a.buildings[0]!.seed).not.toBe(b.buildings[0]!.seed);
  });

  test('every number in the JSON is a whole number', () => {
    const spec = city(9);
    const all = [spec.bounds.w, spec.bounds.d, ...spec.districts.flatMap((d) => [d.x, d.z, d.w, d.d]), ...spec.buildings.flatMap((b) => [b.x, b.z, b.seed, ...b.units.map((u) => u.floors)])];
    expect(all.every(Number.isInteger)).toBe(true);
  });
});

describe('appending moves nothing (M2 criterion 2)', () => {
  // Sections hold 4 questions. 2 -> 3 starts a row in the district; 4 -> 5 starts a district; 12 -> 13 starts a row of districts.
  test.each([[2], [3], [4], [5], [8], [12], [13], [14], [25]])('%i questions plus one more', (n) => {
    const before = city(n);
    const after = city(n + 1);
    const find = (c: CitySpec, id: string) => c.buildings.find((b) => b.questionId === id)!;
    for (const b of before.buildings) expect(find(after, b.questionId)).toEqual(b);
    before.districts.forEach((d, i) => {
      const now = after.districts.find((x) => x.id === d.id)!;
      const last = i === before.districts.length - 1; // only the last district can get a new row, at its front
      expect(now).toEqual(last ? { ...d, d: now.d } : d);
      expect(now.d).toBeGreaterThanOrEqual(d.d);
    });
    expect(after.buildings).toHaveLength(n + 1);
  });

  test('a district grows along z only, and its width stays fixed', () => {
    const c = city(6);
    const first = c.districts[0]!;
    expect(first.w).toBe(LOTS_PER_ROW);
    expect(c.districts[1]!.x).toBe(first.x + LOTS_PER_ROW + 1);
    expect(c.buildings.filter((b) => b.districtId === first.id).map((b) => [b.x, b.z])).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
  });

  test('districts wrap into rows, and no two buildings or districts share a lot', () => {
    const c = city(30);
    const fourth = c.districts[DISTRICTS_PER_ROW]!;
    expect([fourth.x, fourth.z]).toEqual([0, 3]); // two rows of buildings, then one lot of park
    expect(new Set(c.buildings.map((b) => `${b.x},${b.z}`)).size).toBe(30);
    for (const b of c.buildings) {
      const d = c.districts.find((x) => x.id === b.districtId)!;
      expect(b.x >= d.x && b.x < d.x + d.w && b.z >= d.z && b.z < d.z + d.d).toBe(true);
      expect(b.x < c.bounds.w && b.z < c.bounds.d).toBe(true);
    }
  });

  test('five questions in one section take three rows', () => {
    const table = parseTable(csv(5));
    const dataset = buildDataset(table, { name: 'x', sectionSize: 5 });
    const c = generateCity(aggregate(dataset, table), dataset, { seed: 1 });
    expect(c.districts[0]!.d).toBe(3);
    expect(c.buildings[4]).toMatchObject({ x: 0, z: 2 });
  });
});

describe('scale', () => {
  test('share mode: floors = round(share x 25), legend says 1 floor = 4%', () => {
    const c = city(1);
    // Question 1 answers: a 5, b 3, c 2 of 10 -> shares 0.5, 0.3, 0.2 -> 13 (12.5 rounds up), 8 (7.5), 5
    expect(c.buildings[0]!.units.map((u) => u.floors)).toEqual([13, 8, 5]);
    expect(c.legend).toMatchObject({ mode: 'share', perFloor: 4 });
    expect(c.legend.text).toContain('1 floor = 4% of answers');
  });

  test('count mode: floors scale with answers, legend gives answers per floor', () => {
    const c = city(1, { seed: 1, scaleMode: 'count' });
    expect(c.legend).toMatchObject({ mode: 'count', perFloor: 1 });
    expect(c.buildings[0]!.units.map((u) => u.floors)).toEqual([5, 3, 2]);
  });

  test('count mode with many responses uses ceil(responses / 25) per floor', () => {
    const rows = Array.from({ length: 100 }, (_, i) => (i < 60 ? 'x' : 'y'));
    const t = parseTable('q\n' + rows.join('\n'));
    const d = buildDataset(t, { name: 'x' });
    const c = generateCity(aggregate(d, t), d, { seed: 1, scaleMode: 'count' });
    expect(c.legend.perFloor).toBe(4);
    expect(c.buildings[0]!.units.map((u) => u.floors)).toEqual([15, 10]);
  });

  test('zero answers give 0 floors, any answer gives at least 1', () => {
    const t = parseTable('q\n' + [...Array(200).fill('big'), 'tiny'].join('\n'));
    const d = buildDataset(t, { name: 'x' });
    const a = aggregate(d, t);
    a.questions[0]!.options.push({ id: 'none', label: 'none', count: 0, share: 0 });
    const units = generateCity(a, d, { seed: 1 }).buildings[0]!.units;
    expect(units.map((u) => u.floors)).toEqual([MAX_FLOORS, 1, 0]);
  });

  test('a text question gets one unit for each common word, on the same scale; a missing aggregate does not crash', () => {
    const t = parseTable('q\n' + Array.from({ length: 60 }, (_, i) => `free answer ${i}`).join('\n'));
    const d = buildDataset(t, { name: 'x' });
    const a = aggregate(d, t);
    const words = a.questions[0]!.themes!;
    expect(words.length).toBeGreaterThan(0);
    expect(generateCity(a, d, { seed: 1 }).buildings[0]).toMatchObject({ kind: 'text', units: words.map((w) => ({ optionId: w.id, floors: Math.max(1, Math.round(w.share * MAX_FLOORS)) })) });
    expect(generateCity({ ...a, questions: [] }, d, { seed: 1 }).buildings[0]!.units).toEqual([]);
  });

  test('an empty dataset gives an empty city', () => {
    const t = parseTable('a,b');
    const d = buildDataset(t, { name: 'x' });
    expect(generateCity(aggregate(d, t), d, { seed: 1 })).toMatchObject({ bounds: { w: 0, d: 0 }, districts: [], buildings: [] });
  });
});

describe('timeline replay', () => {
  const rows = Array.from({ length: 30 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')},${['tea', 'tea', 'latte', 'mocha', 'tea'][i % 5]},${1 + (i % 5)},${20 + i}`);
  const table = parseTable(['Timestamp,Drink,Rating,Age', ...rows].join('\n'));
  const dataset = buildDataset(table, { name: 'x' });
  const timeline = buildTimeline(dataset, table)!;
  const fullAgg = aggregate(dataset, table);
  const replay = createReplay(dataset, table, timeline, fullAgg);
  const full = generateCity(fullAgg, dataset, { seed: 3 });
  const at = (step: number, cfg: { seed: number; scaleMode?: 'share' | 'count' } = { seed: 3 }, whole = full) => {
    const part = onFullScale(replay.at(step), fullAgg);
    return replayCity(whole, generateCity({ ...part, responseCount: dataset.responseCount }, dataset, cfg));
  };
  const layout = (c: CitySpec) => ({ bounds: c.bounds, districts: c.districts, buildings: c.buildings.map((b) => ({ ...b, units: b.units.length })) });

  test('lots, archetypes, and seeds are the same at every step', () => {
    for (let step = 0; step <= 30; step++) expect(layout(at(step))).toEqual(layout(full));
  });

  test('every unit keeps its option at every step', () => {
    expect(at(0).buildings.flatMap((b) => b.units).every((u) => u.floors === 0)).toBe(true);
    for (let step = 1; step <= 30; step++) {
      const now = at(step);
      expect(now.buildings.map((b) => b.units.map((u) => u.optionId))).toEqual(full.buildings.map((b) => b.units.map((u) => u.optionId)));
      expect(now.buildings.flatMap((b) => b.units).some((u) => u.floors > 0)).toBe(true);
    }
  });

  test('the last step has the floors of the full city', () => {
    expect(at(30)).toEqual(full);
  });

  test('share mode: no building ever loses a floor as responses arrive', () => {
    const floorsOf = (c: CitySpec) => c.buildings.flatMap((b) => b.units.map((u) => u.floors));
    let prev = floorsOf(at(0));
    for (let step = 1; step <= 30; step++) {
      const now = floorsOf(at(step));
      now.forEach((f, i) => expect(f).toBeGreaterThanOrEqual(prev[i]!));
      prev = now;
    }
  });

  test('count scale keeps one floors-per-answer value, so floors only grow', () => {
    const wholeCount = generateCity(aggregate(dataset, table), dataset, { seed: 3, scaleMode: 'count' });
    const floorsOf = (c: CitySpec) => c.buildings.flatMap((b) => b.units.map((u) => u.floors));
    let prev = floorsOf(at(0, { seed: 3, scaleMode: 'count' }, wholeCount));
    for (let step = 1; step <= 30; step++) {
      const now = floorsOf(at(step, { seed: 3, scaleMode: 'count' }, wholeCount));
      now.forEach((f, i) => expect(f).toBeGreaterThanOrEqual(prev[i]!));
      prev = now;
    }
    expect(prev).toEqual(floorsOf(wholeCount));
  });
});

describe('the legend and the rows of districts', () => {
  test('the legend says the scale in full, and one answer is singular', () => {
    expect(city(1).legend.text).toBe('1 floor = 4% of answers. Any answer shows at least 1 floor.');
    expect(city(1, { seed: 1, scaleMode: 'count' }).legend.text).toBe('1 floor = 1 answer. Any answer shows at least 1 floor.');
    const table = parseTable(['Q', ...Array.from({ length: 60 }, (_, i) => (i % 2 ? 'a' : 'b'))].join('\n'));
    const dataset = buildDataset(table, { name: 'x' });
    const legend = generateCity(aggregate(dataset, table), dataset, { seed: 1, scaleMode: 'count' }).legend;
    expect(legend).toEqual({ mode: 'count', perFloor: 3, text: '1 floor = 3 answers. Any answer shows at least 1 floor.' });
  });

  test('a row of districts starts below the deepest district of the row before it, and of that row only', () => {
    const table = parseTable(csv(40));
    const dataset = buildDataset(table, { name: 'x' });
    const ids = dataset.questions.map((q) => q.id);
    // Lots deep: 5, 1, 2 | 1, 3, 1 | 1
    const sizes = [10, 1, 4, 2, 6, 1, 1];
    let at = 0;
    const sections = sizes.map((n, i) => ({ ...dataset.sections[0]!, id: `s${i}`, questionIds: ids.slice(at, (at += n)) }));
    const c = generateCity(aggregate(dataset, table), { ...dataset, sections }, { seed: 1 });
    expect(c.districts.map((d) => [d.x, d.z, d.d])).toEqual([[0, 0, 5], [3, 0, 1], [6, 0, 2], [0, 6, 1], [3, 6, 3], [6, 6, 1], [0, 10, 1]]);
  });

  test('a question that the data does not know becomes an empty text building', () => {
    const table = parseTable(csv(1));
    const dataset = buildDataset(table, { name: 'x' });
    const sections = [{ ...dataset.sections[0]!, questionIds: ['gone'] }];
    const b = generateCity(aggregate(dataset, table), { ...dataset, sections }, { seed: 1 }).buildings[0]!;
    expect([b.kind, b.archetype, b.units]).toEqual(['text', 'public.garden', []]);
  });

  test('the kind and the number of answers of the question pick the archetype', () => {
    const rows = Array.from({ length: 40 }, (_, i) => String((i * 37) % 1000));
    const table = parseTable(['Amount', ...rows].join('\n'));
    const dataset = buildDataset(table, { name: 'x' });
    const agg = aggregate(dataset, table);
    const b = generateCity(agg, dataset, { seed: 1, tiers: { m: 40, l: 41, xl: 42, lOptions: 99, xlOptions: 99 } }).buildings[0]!;
    expect([b.kind, b.archetype]).toEqual(['number', 'industrial.warehouse']);
  });

  test('a replay step that lacks a whole building shows it with no floors', () => {
    const full = city(2);
    const step = replayCity(full, { ...full, buildings: [full.buildings[0]!] });
    expect(step.buildings[0]).toEqual(full.buildings[0]);
    expect(step.buildings[1]!.units.every((u) => u.floors === 0)).toBe(true);
  });
});
