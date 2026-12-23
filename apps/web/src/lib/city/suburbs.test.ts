import type { CitySpec } from '@form-city/city';
import { describe, expect, test } from 'vitest';
import { CATALOG, model } from '../world/catalog';
import { PITCH, ROAD } from '../world/units';
import { wayGeometry } from '../world/ways';
import { planOutskirts, riverAt } from './outskirts';

const city = (w: number, d: number, floors = 5): CitySpec => ({
  version: 3, bounds: { w, d }, legend: { mode: 'share', perFloor: 4, text: '' },
  districts: Array.from({ length: w }, (_, x) => ({ id: `s${x}`, title: `S${x}`, x, z: 0, w: 1, d })),
  buildings: Array.from({ length: w * d }, (_, i) => ({ questionId: `q${i}`, districtId: `s${i % w}`, kind: 'single', archetype: 'residential.house', x: i % w, z: Math.floor(i / w), seed: i, units: [{ optionId: 'o', floors }] }))
});
const HOUSE = /^(house|shop|school|hospital|fire|fuel|supermarket|church|mosque|stadium|barn|mill$|data|warehouse|factory)/;
const SIZES = [[1, 1], [5, 2], [3, 6], [9, 9]] as const;

describe.each(SIZES)('round a city of %i x %i', (w, d) => {
  const land = planOutskirts(city(w, d));
  const houses = land.props.filter((p) => HOUSE.test(p.model));

  test('there is a village, and a data centre', () => {
    expect(houses.length).toBeGreaterThan(20);
    expect(houses.filter((p) => p.model === 'data.center')).toHaveLength(1);
    expect(new Set(houses.map((p) => p.model)).size).toBeGreaterThan(12);
  });

  test('no building stands in the city, on a road, in the water, or in another building', () => {
    interface Area { name: string; x0: number; x1: number; z0: number; z1: number }
    const box = houses.map((p): Area => {
      const b = model(p.model).boundingBox!;
      const turned = Math.abs(p.ry ?? 0) > 1; // the south side looks to the north
      const [x0, x1, z0, z1] = turned ? [-b.max.x, -b.min.x, -b.max.z, -b.min.z] : [b.min.x, b.max.x, b.min.z, b.max.z];
      return { name: p.model, x0: p.x + x0, x1: p.x + x1, z0: p.z + z0, z1: p.z + z1 };
    });
    const roads = land.ways.filter((r) => r.kind === 'road' || r.kind === 'lane').map((r): Area => ({ name: r.kind, x0: Math.min(r.a[0], r.b[0]) - (r.a[0] === r.b[0] ? r.half : 0), x1: Math.max(r.a[0], r.b[0]) + (r.a[0] === r.b[0] ? r.half : 0), z0: Math.min(r.a[1], r.b[1]) - (r.a[1] === r.b[1] ? r.half : 0), z1: Math.max(r.a[1], r.b[1]) + (r.a[1] === r.b[1] ? r.half : 0) }));
    roads.push({ name: 'country road', x0: -999, x1: 999, z0: land.road.z - ROAD, z1: land.road.z + ROAD }, { name: 'tram', x0: land.tram.x0, x1: land.tram.x1, z0: land.tram.z - 1, z1: land.tram.z + 1 });
    roads.push({ name: 'city', x0: -PITCH / 2, x1: (w - 0.5) * PITCH, z0: -PITCH / 2, z1: (d - 0.5) * PITCH });
    const hits: string[] = [];
    const meet = (a: Area, b: Area) => a.x0 < b.x1 - 0.05 && a.x1 > b.x0 + 0.05 && a.z0 < b.z1 - 0.05 && a.z1 > b.z0 + 0.05;
    box.forEach((a, i) => { for (const b of [...box.slice(i + 1), ...roads]) if (meet(a, b)) hits.push(`${a.name} and ${b.name}`); });
    for (const a of box) for (const z of [a.z0, a.z1]) if (Math.abs((a.x0 + a.x1) / 2 - riverAt(land.river, z)) < land.river.half) hits.push(`${a.name} in the river`);
    expect(hits).toEqual([]);
  });

  test('a way leads to the door of every building', () => {
    const drives = land.ways.filter((r) => r.kind === 'drive');
    for (const p of houses) expect(drives.some((r) => Math.abs(r.a[0] - p.x) < 0.01 && Math.abs(r.b[1] - p.z) < 1), p.model).toBe(true);
  });

  test('the road from the city meets the road to the south', () => {
    const spur = land.ways.find((r) => r.kind === 'road' && r.a[0] === r.b[0])!;
    expect(spur.a[1]).toBeLessThan((d - 0.5) * PITCH + ROAD + 0.1);
    expect(spur.b[1]).toBe(land.south.z);
  });
});

test('the answers never change the land', () => {
  expect(planOutskirts(city(5, 2, 1))).toEqual(planOutskirts(city(5, 2, 25)));
});

test('every kind of structure stands somewhere round the sample city', () => {
  const land = planOutskirts(city(5, 2));
  const used = new Set([...land.props, ...land.spinning].map((p) => p.model));
  expect(Object.keys(CATALOG.structures).filter((m) => !used.has(m as never))).toEqual([]);
});

test('strips of ground: two triangles each, gravel before asphalt, and the main road on top', () => {
  const g = wayGeometry([{ kind: 'road', a: [0, 0], b: [10, 0], half: 3 }, { kind: 'lawn', a: [2, 5], b: [2, 9], half: 2 }, { kind: 'lane', a: [5, 0], b: [5, 8], half: 2 }]);
  const kinds = Array.from({ length: g.attributes.position!.count / 6 }, (_, i) => g.attributes.aWay!.getZ(i * 6));
  expect(kinds).toEqual([0, 3, 3, 4, 5]);
});
