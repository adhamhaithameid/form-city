import { FAMILY_OF, TIER_NAMES, type CitySpec } from '@form-city/city';
import type { QuestionKind } from '@form-city/core';
import { expect, test } from 'vitest';
import { MODEL_NAMES } from '../world/catalog';
import { FLOOR_H, LOT } from './boxes';
import { dressCity } from './dress';
import { TOP_H } from './styles';
import { model } from '../world/catalog';

const KINDS: QuestionKind[] = ['single', 'multi', 'scale', 'number', 'text', 'date'];
const city = (kind: QuestionKind, floors: number[], seed: number, tier: 'S' | 'M' | 'L' | 'XL' = 'M'): CitySpec => ({
  version: 3, bounds: { w: 1, d: 1 }, legend: { mode: 'share', perFloor: 4, text: '' }, districts: [{ id: 'a', title: 'A', x: 0, z: 0, w: 1, d: 1 }],
  buildings: [{ questionId: 'q', districtId: 'a', kind, archetype: `${FAMILY_OF[kind]}.${TIER_NAMES[FAMILY_OF[kind]][tier]}`, x: 0, z: 0, seed, units: floors.map((f, i) => ({ optionId: `o${i}`, floors: f })) }]
});
const info = (_: string, o: string) => ({ label: o, share: 0.2, count: 20 });
const dress = (c: CitySpec, full?: CitySpec) => dressCity(c, {}, info, () => 'Title', { numbers: true, full });

test('every kind, height, and size of question gets real models, on its own lot, with whole numbers for places', () => {
  const problems = new Set<string>();
  for (const kind of KINDS)
    for (const floors of [[2], [6], [12], [25], [25, 12, 6, 2, 0], [3, 3, 3, 3, 3, 3, 3], Array.from({ length: 14 }, (_, i) => i + 1)])
      for (const [seed, tier] of (['S', 'M', 'L', 'XL', 'S', 'M', 'L', 'XL'] as const).entries())
        for (const p of dress(city(kind, floors, seed, tier)).props) {
          if (!MODEL_NAMES.includes(p.model)) problems.add(`${kind}: no model ${p.model}`);
          if (![p.x, p.y ?? 0, p.z, p.ry ?? 0].every(Number.isFinite)) problems.add(`${kind}: ${p.model} has no place`);
          // The gate of a district stands across the street, not on a lot.
          if (p.model !== 'gate' && (Math.abs(p.x) > LOT / 2 + 1 || Math.abs(p.z) > LOT / 2 + 1)) problems.add(`${kind}: ${p.model} is off its lot at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
          if ((p.y ?? 0) < -0.5) problems.add(`${kind}: ${p.model} is under the ground`);
        }
  expect([...problems]).toEqual([]);
});

test('the same city gets the same things', () => {
  const c = city('text', [9, 4, 2], 5);
  expect(dress(c)).toEqual(dress(c));
});

test('a replay shows scaffold where an answer still grows, and none at the end', () => {
  const full = city('single', [10, 8], 3);
  const models = (c: CitySpec) => dress(c, full).props.map((p) => p.model);
  expect(models(city('single', [4, 8], 3)).some((m) => m.startsWith('scaffold'))).toBe(true);
  expect(models(full).some((m) => m.startsWith('scaffold'))).toBe(false);
});

test('a sign stays over what is on the roof, and a set stays inside the roof', () => {
  for (const kind of KINDS)
    for (const floors of [4, 6, 9, 12, 20])
      for (let seed = 0; seed < 6; seed++) {
        const { props, labels } = dress(city(kind, [floors, 1, 1, 1], seed));
        const share = labels.find((l) => l.facing)!;
        const roof = floors * FLOOR_H;
        for (const p of props.filter((q) => q.model.startsWith('top.') && Math.abs((q.y ?? 0) - roof) < 0.1)) {
          const h = TOP_H[p.model as keyof typeof TOP_H] * (p.s as number);
          expect(share.y, `${kind} ${p.model}`).toBeGreaterThan(roof + h);
          // The written height is the real one. Thin poles may stand a little higher.
          expect(model(p.model).boundingBox!.max.y, p.model).toBeLessThan(TOP_H[p.model as keyof typeof TOP_H] + 0.6);
        }
      }
});

test('tall answers of one question have different things on their roofs, and a landing place is one of them', () => {
  const tops = dress(city('multi', [12, 11, 10, 9], 2)).props.filter((p) => p.model.startsWith('top.')).map((p) => p.model);
  expect(new Set(tops).size).toBe(tops.length);
  expect(tops.length).toBeGreaterThan(2);
  const all = Array.from({ length: 6 }, (_, seed) => dress(city('multi', [12], seed)).props.map((p) => p.model)).flat();
  expect(all).toContain('top.helipad');
});
