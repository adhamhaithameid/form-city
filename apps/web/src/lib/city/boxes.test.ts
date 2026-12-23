import { describe, expect, test } from 'vitest';
import { FAMILY_OF, modelOf, type CitySpec } from '@form-city/city';
import type { QuestionKind } from '@form-city/core';
import { WALK } from '../world/units';
import { FLOOR_H, LOT, boxesOf, hslToHex, segments } from './boxes';
import { ROOF_H, STYLES } from './styles';

const KINDS = Object.keys(FAMILY_OF) as QuestionKind[];

const city = (units: number[][], kind: QuestionKind = 'single'): CitySpec => ({
  version: 3,
  bounds: { w: 9, d: 1 },
  legend: { mode: 'share', perFloor: 4, text: '' },
  districts: [{ id: 's1', title: 'S', x: 0, z: 0, w: 4, d: 1 }],
  buildings: units.map((fl, i) => ({
    questionId: `q${i}`,
    districtId: 's1',
    kind,
    archetype: 'residential.apartment',
    x: i,
    z: 0,
    seed: 1,
    units: fl.map((floors, j) => ({ optionId: `o${j}`, floors }))
  }))
});

const bodies = (c: CitySpec, sel = {}) => boxesOf(c, sel).filter((b) => b.part === 'body');
const FLOORS = Array.from({ length: 25 }, (_, i) => i + 1);

describe('truth layer: shape never changes a value', () => {
  test.each(KINDS)('%s: body segments add up to floors x floor height, for every height', (kind) => {
    for (const floors of FLOORS) expect(bodies(city([[floors]], kind)).reduce((sum, b) => sum + b.scale[1], 0)).toBeCloseTo(floors * FLOOR_H, 9);
  });

  test.each(KINDS)('%s: the body is continuous from the ground to its top', (kind) => {
    for (const floors of FLOORS) {
      const b = bodies(city([[floors]], kind)).sort((a, z) => a.position[1] - z.position[1]);
      expect(b[0]!.position[1] - b[0]!.scale[1] / 2).toBeCloseTo(0, 9);
      for (let i = 1; i < b.length; i++) expect(b[i]!.position[1] - b[i]!.scale[1] / 2).toBeCloseTo(b[i - 1]!.position[1] + b[i - 1]!.scale[1] / 2, 9);
    }
  });

  test('two question kinds with the same floors have the same body height, but not the same shape', () => {
    const height = (k: QuestionKind) => Math.max(...bodies(city([[20]], k)).map((b) => b.position[1] + b.scale[1] / 2));
    expect(height('single')).toBeCloseTo(height('number'), 9);
    expect(JSON.stringify(boxesOf(city([[20]], 'single')))).not.toBe(JSON.stringify(boxesOf(city([[20]], 'number'))));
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
  test.each(KINDS)('%s: everything stays inside its lot, clear of the road and the sidewalk, for 1 to 40 options', (kind) => {
    const edge = LOT / 2 - WALK;
    for (let n = 1; n <= 40; n++) {
      for (const floors of [2, 6, 12, 25]) {
        for (const b of boxesOf(city([Array.from({ length: n }, () => floors)], kind))) {
          for (const axis of [0, 2] as const) expect(Math.abs(b.position[axis]) + b.scale[axis] / 2).toBeLessThanOrEqual(edge);
        }
      }
    }
  });

  test('answers of one question never overlap', () => {
    for (let n = 2; n <= 40; n++) {
      const b = bodies(city([Array.from({ length: n }, () => 2)]));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const gap = Math.max(...([0, 2] as const).map((a) => Math.abs(b[i]!.position[a] - b[j]!.position[a]) - (b[i]!.scale[a] + b[j]!.scale[a]) / 2));
          expect(gap).toBeGreaterThan(0);
        }
    }
  });

  test('a single answer stands in the middle column of its lot, and the next question is one lot away', () => {
    const [a, b] = bodies(city([[3], [3]]));
    expect(a!.position[0]).toBeCloseTo(0);
    expect(b!.position[0]).toBeCloseTo(LOT);
  });
});

describe('models', () => {
  const shape = (floors: number) => boxesOf(city([[floors]])).filter((b) => b.part !== 'roof').map((b) => b.part);
  const roofsOf = (floors: number) => boxesOf(city([Array.from({ length: 9 }, () => floors)])).flatMap((b) => b.roof ?? []);

  test('the height of an answer picks its model: house, apartment block, tower, skyscraper', () => {
    expect(shape(2)).toEqual(['podium', 'body']);
    expect(shape(6)).toEqual(['podium', 'body']);
    expect(shape(12)).toEqual(['podium', 'body', 'body']);
    expect(shape(20)).toEqual(['podium', 'body', 'body', 'body', 'body']);
  });

  test('answers of one height take the roofs of their model in turn, so neighbours differ', () => {
    for (const [floors, model] of [[2, 'residential.house'], [6, 'residential.apartment'], [20, 'residential.skyscraper']] as const) {
      const roofs = roofsOf(floors);
      expect(new Set(roofs)).toEqual(new Set(STYLES[model]!.roofs));
      expect(roofsOf(floors)).toEqual(roofs); // the same city gets the same roofs
    }
    const houses = roofsOf(2);
    houses.slice(1).forEach((r, i) => expect(r).not.toBe(houses[i]));
  });

  test('every model that has answers to show has a style', () => {
    for (const kind of KINDS) for (const f of FLOORS) expect(STYLES).toHaveProperty([modelOf(kind, f)]);
  });

  test('a roof has a constant height and sits on top of the body; an empty option gets none', () => {
    const roofs = boxesOf(city([[1, 3, 18, 25, 0]])).filter((b) => b.part === 'roof');
    expect(roofs.map((r) => r.scale[1])).toEqual(roofs.map((r) => ROOF_H[r.roof!]));
    roofs.forEach((r, i) => expect(r.position[1] - r.scale[1] / 2).toBeCloseTo([1, 3, 18, 25][i]! * FLOOR_H));
  });

  test('zero floors is a thin marker, lower than one floor', () => {
    const [b] = bodies(city([[0]]));
    expect(b!.scale[1]).toBeLessThan(FLOOR_H / 3);
  });

  test('a text question with no units is only its site', () => {
    expect(boxesOf(city([[]], 'text'))).toMatchObject([{ part: 'podium', optionId: '' }]);
  });

  test('boxes know their question, option, and district for hit testing; keys are unique', () => {
    const boxes = boxesOf(city([[5, 26], [7]]));
    expect(boxes.every((b) => b.questionId && b.districtId)).toBe(true);
    expect(new Set(boxes.map((b) => b.key)).size).toBe(boxes.length);
  });
});

describe('selection, color, and camera', () => {
  test('everything outside the selection fades', () => {
    const c = city([[5], [5]]);
    const faded = (sel: object) => bodies(c, sel).map((b) => b.faded);
    expect(faded({})).toEqual([false, false]);
    expect(faded({ districtId: 's1', questionId: 'q0' })).toEqual([false, true]);
    expect(faded({ districtId: 's1' })).toEqual([false, false]);
  });

  test('boxes of different districts get different colors', () => {
    const c = city([[5], [5]]);
    c.districts.push({ id: 's2', title: 'T', x: 5, z: 0, w: 4, d: 1 });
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

});
