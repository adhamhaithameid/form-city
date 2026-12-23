import { aggregate, buildDataset, parseTable } from '@form-city/core';
import { describe, expect, test } from 'vitest';
import { DEFAULT_THRESHOLDS, FAMILY_OF, TIER_NAMES, archetypeOf, modelOf, tierOf } from './archetype';
import { generateCity } from './generate';

describe('tierOf', () => {
  test.each([
    [0, 3, 'S'], [29, 8, 'S'], [30, 3, 'M'], [199, 8, 'M'], [200, 3, 'L'], [999, 5, 'L'], [1000, 3, 'XL'],
    [10, 9, 'L'], // more than 8 options makes at least L
    [10, 13, 'XL'], // more than 12 options makes XL
    [500, 13, 'XL']
  ])('%i answers, %i options -> %s', (answered, options, tier) => expect(tierOf(answered, options)).toBe(tier));

  test('thresholds are config: the same numbers give another tier', () => {
    expect(tierOf(50, 3, { ...DEFAULT_THRESHOLDS, m: 100 })).toBe('S');
    expect(tierOf(50, 3, { ...DEFAULT_THRESHOLDS, m: 10, l: 40 })).toBe('L');
  });
});

describe('archetypeOf', () => {
  test('every kind and tier has a name, and all 24 ids are different', () => {
    const ids = new Set<string>();
    for (const kind of Object.keys(FAMILY_OF) as (keyof typeof FAMILY_OF)[]) {
      for (const [answered, options] of [[1, 1], [50, 1], [300, 1], [2000, 1]] as const) ids.add(archetypeOf(kind, answered, options));
    }
    expect(ids.size).toBe(24);
    expect(Object.values(TIER_NAMES).every((n) => new Set(Object.values(n)).size === 4)).toBe(true);
  });

  test('the draft mapping from PLAN 6.2', () => {
    expect(archetypeOf('single', 250, 4)).toBe('residential.tower');
    expect(archetypeOf('multi', 2000, 6)).toBe('commercial.mall');
    expect(archetypeOf('scale', 10, 5)).toBe('civic.steps');
    expect(archetypeOf('number', 60, 6)).toBe('industrial.warehouse');
    expect(archetypeOf('text', 400, 0)).toBe('public.market');
    expect(archetypeOf('date', 5, 0)).toBe('transit.busstop');
  });
});

describe('modelOf (ADR-0008)', () => {
  test.each([
    [0, 'house'], [1, 'house'], [3, 'house'], [4, 'apartment'], [8, 'apartment'], [9, 'tower'], [16, 'tower'], [17, 'skyscraper'], [25, 'skyscraper']
  ])('an answer with %i floors is a residential %s', (floors, name) => expect(modelOf('single', floors)).toBe(`residential.${name}`));

  test('the question kind picks the family at every height', () => {
    expect([1, 5, 12, 20].map((f) => modelOf('multi', f))).toEqual(['commercial.kiosk', 'commercial.store', 'commercial.street', 'commercial.mall']);
    expect(modelOf('scale', 20)).toBe('civic.stadium');
  });
});

// The truth layer (PLAN 5.4): an archetype changes shape, never the floors-per-percent value.
describe('the archetype never changes a value', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => `${['a', 'a', 'a', 'b', 'b', 'c', 'd'][i % 7]},${(i % 5) + 1},${(i * 7) % 90 + 20}`);
  const table = parseTable('Choice,Rating,Age\n' + rows(400).join('\n'));
  const dataset = buildDataset(table, { name: 'x' });
  const aggregates = aggregate(dataset, table);
  const floors = (tiers?: Parameters<typeof generateCity>[2]['tiers']) =>
    generateCity(aggregates, dataset, { seed: 1, tiers }).buildings.map((b) => b.units.map((u) => u.floors));

  test.each([
    ['everything small', { m: 1e9, l: 1e9, xl: 1e9, lOptions: 99, xlOptions: 99 }],
    ['everything extra large', { m: 0, l: 0, xl: 0, lOptions: 0, xlOptions: 0 }],
    ['odd limits', { m: 5, l: 50, xl: 150, lOptions: 2, xlOptions: 3 }]
  ])('floors are identical with %s', (_name, tiers) => {
    expect(floors(tiers)).toEqual(floors());
  });

  test('but the archetype does change with the tiers', () => {
    const a = generateCity(aggregates, dataset, { seed: 1, tiers: { m: 1e9, l: 1e9, xl: 1e9, lOptions: 99, xlOptions: 99 } }).buildings[0]!.archetype;
    const b = generateCity(aggregates, dataset, { seed: 1, tiers: { m: 0, l: 0, xl: 0, lOptions: 0, xlOptions: 0 } }).buildings[0]!.archetype;
    expect(a).not.toBe(b);
  });
});

test('every family has four names, and each name is used by one family only', () => {
  // The names are ids in saved cities and in the studio. A change here is a change of the format.
  expect(TIER_NAMES).toMatchInlineSnapshot(`
    {
      "civic": {
        "L": "amphitheater",
        "M": "terrace",
        "S": "steps",
        "XL": "stadium",
      },
      "commercial": {
        "L": "street",
        "M": "store",
        "S": "kiosk",
        "XL": "mall",
      },
      "industrial": {
        "L": "factory",
        "M": "warehouse",
        "S": "shed",
        "XL": "port",
      },
      "public": {
        "L": "market",
        "M": "plaza",
        "S": "garden",
        "XL": "park",
      },
      "residential": {
        "L": "tower",
        "M": "apartment",
        "S": "house",
        "XL": "skyscraper",
      },
      "transit": {
        "L": "terminal",
        "M": "station",
        "S": "busstop",
        "XL": "airport",
      },
    }
  `);
  const names = Object.values(TIER_NAMES).flatMap((t) => Object.values(t));
  expect(new Set(names).size).toBe(24);
});

test('exactly the most options of a tier is still that tier', () => {
  const { lOptions, xlOptions } = DEFAULT_THRESHOLDS;
  expect([lOptions, lOptions + 1, xlOptions, xlOptions + 1].map((n) => tierOf(0, n))).toEqual(['S', 'L', 'L', 'XL']);
});
