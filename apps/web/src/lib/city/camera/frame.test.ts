import type { CitySpec } from '@form-city/city';
import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { LOT } from '../boxes';
import { FOV, contentBox, eyeOf, fitFrame, focusFrame, type Frame } from './frame';

const city = (w: number, d: number): CitySpec => ({
  version: 3,
  bounds: { w, d },
  legend: { mode: 'share', perFloor: 4, text: '' },
  districts: [
    { id: 'a', title: 'A', x: 0, z: 0, w: 4, d },
    { id: 'b', title: 'B', x: 5, z: 0, w: w - 5, d }
  ],
  buildings: [
    { questionId: 'q0', districtId: 'a', kind: 'single', archetype: 'residential.apartment', x: 0, z: 0, seed: 1, units: [{ optionId: 'o', floors: 20 }] },
    { questionId: 'q1', districtId: 'b', kind: 'single', archetype: 'residential.apartment', x: 5, z: 1, seed: 2, units: [{ optionId: 'o', floors: 6 }] }
  ] as CitySpec['buildings']
});

/** NDC of the 8 corners of the box, seen from the frame. */
function project(f: Frame, aspect: number, min: number[], max: number[]) {
  const cam = new PerspectiveCamera(FOV, aspect, 0.1, 1e5);
  cam.position.set(...eyeOf(f));
  cam.lookAt(new Vector3(...f.target));
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const out: Vector3[] = [];
  for (const x of [min[0]!, max[0]!]) for (const y of [min[1]!, max[1]!]) for (const z of [min[2]!, max[2]!]) out.push(new Vector3(x, y, z).project(cam));
  return out;
}

const cases: [string, number][] = [['16:9', 16 / 9], ['4:3', 4 / 3], ['9:16', 9 / 16]];
const shapes: [string, CitySpec][] = [['square', city(10, 8)], ['wide strip', city(60, 2)]];

for (const [shape, c] of shapes)
  for (const [name, aspect] of cases)
    for (const inset of [0, 0.3]) {
      test(`fitFrame: ${shape}, ${name}, inset ${inset}: all 8 corners of the content are inside the free view`, () => {
        const f = fitFrame(c, aspect, inset);
        const box = contentBox(c);
        const ndc = project(f, aspect, box.min, box.max);
        for (const p of ndc) {
          expect(p.x).toBeGreaterThanOrEqual(-1);
          expect(p.x).toBeLessThanOrEqual(1 - 2 * inset + 1e-6);
          expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
          expect(p.z).toBeLessThan(1);
        }
      });
    }

test('fitFrame fills the view: the widest corner spread is close to the edge', () => {
  const c = city(10, 8);
  const box = contentBox(c);
  const ndc = project(fitFrame(c, 16 / 9, 0), 16 / 9, box.min, box.max);
  const span = Math.max(...ndc.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
  expect(span).toBeGreaterThan(0.85);
});

test('focusFrame: no selection is the city; a building is closer than its district', () => {
  const c = city(10, 8);
  const all = focusFrame(c, {}, 16 / 9, 0.2);
  expect(all).toEqual(fitFrame(c, 16 / 9, 0.2));
  const district = focusFrame(c, { districtId: 'a' }, 16 / 9, 0.2);
  const building = focusFrame(c, { districtId: 'a', questionId: 'q0' }, 16 / 9, 0.2);
  expect(building.distance).toBeLessThan(district.distance);
});

for (const [shape, c] of shapes)
  test(`fitFrame: ${shape}: panels at the top and bottom of a phone leave the content in the free band`, () => {
    const aspect = 390 / 844;
    const f = fitFrame(c, aspect, 0, { top: 0.17, bottom: 0.42 });
    const box = contentBox(c);
    for (const p of project(f, aspect, box.min, box.max)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(p.y).toBeLessThanOrEqual(1 - 2 * 0.17);
      expect(p.y).toBeGreaterThanOrEqual(-1 + 2 * 0.42);
    }
    // The camera turns around the city itself, not around a point under the ground.
    expect(f.target[1]).toBeCloseTo((box.min[1] + box.max[1]) / 2);
  });

test.each([1, 2, 6])('the first view: a survey with %i districts fills 60 percent of a wide screen, and reaches both sides of a phone', (n) => {
  // The real layout: three districts in a row, each 2 lots wide, with one lot of park between them.
  const districts = Array.from({ length: n }, (_, i) => ({ id: `d${i}`, title: 'D', x: (i % 3) * 3, z: Math.floor(i / 3) * 3, w: 2, d: 2 }));
  const c: CitySpec = {
    ...city(1, 1), districts, bounds: { w: Math.max(...districts.map((d) => d.x + 2)), d: Math.max(...districts.map((d) => d.z + 2)) },
    buildings: districts.flatMap((d) => [0, 1, 2, 3].map((k) => ({ questionId: `${d.id}${k}`, districtId: d.id, kind: 'single' as const, archetype: 'residential.apartment', x: d.x + (k % 2), z: d.z + (k >> 1), seed: k, units: [{ optionId: 'o', floors: 9 }] })))
  };
  const box = contentBox(c);
  for (const aspect of [16 / 9, 390 / 844]) {
    const ndc = project(focusFrame(c, {}, aspect), aspect, box.min, box.max);
    const span = (v: number[]) => (Math.max(...v) - Math.min(...v)) / 2;
    const [w, h] = [span(ndc.map((p) => p.x)), span(ndc.map((p) => p.y))];
    expect(Math.max(w, h), `aspect ${aspect}`).toBeGreaterThan(0.85);
    // A phone is tall and a city is not, so there the sides count.
    if (aspect > 1) expect(w * h).toBeGreaterThan(0.6);
  }
});

test('a panel on the left moves the picture as much to the right as a panel on the right moves it to the left', () => {
  const c = city(9, 3);
  const mid = (inset: number) => { const f = focusFrame(c, { districtId: 'a', questionId: 'q0' }, 16 / 9, inset); const xs = project(f, 16 / 9, [-0.4 * LOT, 0, -0.4 * LOT], [0.4 * LOT, 1, 0.4 * LOT]).map((p) => p.x); return (Math.min(...xs) + Math.max(...xs)) / 2; };
  expect(mid(0.25)).toBeLessThan(-0.15);
  expect(mid(-0.25)).toBeGreaterThan(0.15);
});
