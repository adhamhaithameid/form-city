import type { CitySpec } from '@form-city/city';
import { describe, expect, test } from 'vitest';
import { FLOOR_H, LOT, PARTS, boxesOf, focusFrame, frame, hslToHex, segments } from './boxes';
import { STYLES } from './styles';

const city = (units: number[][], archetype = 'residential.apartment', kind: 'single' | 'text' = 'single'): CitySpec => ({
  version: 2,
  bounds: { w: 9, d: 1 },
  legend: { mode: 'share', perFloor: 4, text: '' },
  districts: [{ id: 's1', title: 'S', x: 0, w: 4, d: 1 }],
  buildings: units.map((fl, i) => ({
    questionId: `q${i}`,
    districtId: 's1',
    kind,
    archetype,
    x: i,
    z: 0,
    seed: 1,
    units: fl.map((floors, j) => ({ optionId: `o${j}`, floors }))
  }))
});

const bodies = (c: CitySpec, sel = {}) => boxesOf(c, sel).filter((b) => b.part === 'body');

describe('truth layer: shape never changes a value', () => {
  test.each(Object.keys(STYLES))('%s: body segments add up to floors x floor height', (archetype) => {
    for (const floors of [1, 5, 7, 8, 9, 13, 25]) {
      const total = bodies(city([[floors]], archetype, archetype.startsWith('public') || archetype.startsWith('transit') ? 'single' : 'single'))
        .reduce((sum, b) => sum + b.scale[1], 0);
      expect(total).toBeCloseTo(floors * FLOOR_H, 9);
    }
  });

  test.each(Object.keys(STYLES))('%s: the body is continuous from the ground to its top', (archetype) => {
    const b = bodies(city([[20]], archetype)).sort((a, z) => a.position[1] - z.position[1]);
    expect(b[0]!.position[1] - b[0]!.scale[1] / 2).toBeCloseTo(0, 9);
    for (let i = 1; i < b.length; i++) expect(b[i]!.position[1] - b[i]!.scale[1] / 2).toBeCloseTo(b[i - 1]!.position[1] + b[i - 1]!.scale[1] / 2, 9);
  });

  test('two archetypes with the same floors have the same body height, but not the same shape', () => {
    const height = (a: string) => Math.max(...bodies(city([[25]], a)).map((b) => b.position[1] + b.scale[1] / 2));
    expect(height('residential.skyscraper')).toBeCloseTo(height('industrial.warehouse'), 9);
    expect(JSON.stringify(boxesOf(city([[25]], 'residential.skyscraper')))).not.toBe(JSON.stringify(boxesOf(city([[25]], 'industrial.warehouse'))));
  });

  test('segments add up for any floors and growth rule', () => {
    for (const growth of ['straight', 'setback', 'taper'] as const) {
      for (let f = 0; f <= 60; f++) expect(segments(f, growth).reduce((s, [a, b]) => s + (b - a), 0)).toBe(f);
    }
    expect(segments(0, 'setback')).toEqual([]);
  });

  test('setback gets narrower going up, taper too, straight does not', () => {
    const w = (g: 'straight' | 'setback' | 'taper') => segments(30, g).map(([, , x]) => x);
    expect(w('straight')).toEqual([1]);
    expect(w('setback').every((x, i, a) => i === 0 || x < a[i - 1]!)).toBe(true);
    expect(w('taper').every((x, i, a) => i === 0 || x < a[i - 1]!)).toBe(true);
  });
});

describe('footprint', () => {
  test.each(Object.keys(STYLES))('%s: every box stays inside its lot for 1 to 40 options', (archetype) => {
    for (let n = 1; n <= 40; n++) {
      const c = city([Array.from({ length: n }, () => 25)], archetype);
      for (const b of boxesOf(c)) {
        expect(b.position[0] - b.scale[0] / 2).toBeGreaterThanOrEqual(0);
        expect(b.position[0] + b.scale[0] / 2).toBeLessThanOrEqual(LOT);
        expect(b.position[2] - b.scale[2] / 2).toBeGreaterThanOrEqual(0);
        expect(b.position[2] + b.scale[2] / 2).toBeLessThanOrEqual(LOT);
      }
    }
  });

  test('a single unit is centred in its lot', () => {
    const [b] = bodies(city([[3]]));
    expect(b!.position[0]).toBeCloseTo(LOT / 2);
    expect(b!.position[2]).toBeCloseTo(LOT / 2);
  });

  test('the next building starts in the next lot', () => {
    const boxes = boxesOf(city([[1, 2, 3, 4, 5, 6, 7, 8, 9], [1]]));
    expect(boxes.filter((b) => b.questionId === 'q1').every((b) => b.position[0] - b.scale[0] / 2 >= LOT)).toBe(true);
  });
});

describe('parts', () => {
  const partsOf = (a: string) => new Set(boxesOf(city([[10, 5]], a)).map((b) => b.part));

  test('families look different: roofs, bases, and none', () => {
    expect(partsOf('residential.house')).toEqual(new Set(['body', 'roofGable']));
    expect(partsOf('residential.apartment')).toEqual(new Set(['body', 'roofFlat']));
    expect(partsOf('industrial.shed')).toEqual(new Set(['body']));
    expect(partsOf('commercial.mall')).toEqual(new Set(['body', 'roofFlat', 'podium']));
    expect(PARTS.every((p) => Object.keys(STYLES).some((a) => partsOf(a).has(p)))).toBe(true);
  });

  test('a roof has a constant height and sits on top of the body; an empty option gets no roof', () => {
    const c = city([[3, 25, 0]], 'residential.apartment');
    const roofs = boxesOf(c).filter((b) => b.part === 'roofFlat');
    expect(roofs).toHaveLength(2);
    expect(new Set(roofs.map((r) => r.scale[1])).size).toBe(1);
    expect(roofs.map((r) => r.position[1] - r.scale[1] / 2).sort((a, b) => a - b)).toEqual([3 * FLOOR_H, 25 * FLOOR_H]);
  });

  test('zero floors is a thin marker, not a tower', () => {
    const [b] = boxesOf(city([[0]]));
    expect(b!.part).toBe('body');
    expect(b!.scale[1]).toBeLessThan(0.1);
  });

  test('a text question with no units is one ground slab', () => {
    const boxes = boxesOf(city([[]], 'public.plaza', 'text'));
    expect(boxes).toHaveLength(1);
    expect(boxes[0]).toMatchObject({ part: 'podium', optionId: '' });
  });

  test('boxes know their question, option, and district for hit testing; keys are unique', () => {
    const boxes = boxesOf(city([[5, 6], [7]], 'residential.tower'));
    expect(boxes.every((b) => b.questionId && b.districtId)).toBe(true);
    expect(new Set(boxes.map((b) => b.key)).size).toBe(boxes.length);
  });
});

describe('selection, color, and camera', () => {
  test('outside the selection, boxes fade to grey; the selection keeps its color', () => {
    const c = city([[5], [5]]);
    const all = bodies(c);
    const sel = bodies(c, { districtId: 's1', questionId: 'q0' });
    expect(sel[0]!.color).toBe(all[0]!.color);
    expect(sel[1]!.color).not.toBe(all[1]!.color);
    expect(bodies(c, { districtId: 's1' })[1]!.color).toBe(all[1]!.color);
  });

  test('boxes of different districts get different colors', () => {
    const c = city([[5], [5]]);
    c.districts.push({ id: 's2', title: 'T', x: 5, w: 4, d: 1 });
    c.buildings[1]!.districtId = 's2';
    const [a, b] = bodies(c);
    expect(a!.color).not.toBe(b!.color);
  });

  test('hslToHex gives known colors', () => {
    expect(hslToHex(0, 100, 50)).toBe('#ff0000');
    expect(hslToHex(120, 100, 50)).toBe('#00ff00');
    expect(hslToHex(240, 100, 50)).toBe('#0000ff');
    expect(hslToHex(0, 0, 100)).toBe('#ffffff');
  });

  test('frame and focus: city, district, and building', () => {
    const c = city([[1], [2]]);
    expect(frame(c)).toEqual({ target: [22.5, 0, 2.5], radius: 27 });
    expect(frame({ ...c, bounds: { w: 0, d: 0 } }).radius).toBe(16);
    expect(focusFrame(c, {})).toEqual(frame(c));
    expect(focusFrame(c, { districtId: 's1' }).target).toEqual([10, 0, 2.5]);
    expect(focusFrame(c, { districtId: 's1', questionId: 'q1' })).toEqual({ target: [LOT * 1.5, 3, LOT / 2], radius: LOT * 3 });
  });
});
