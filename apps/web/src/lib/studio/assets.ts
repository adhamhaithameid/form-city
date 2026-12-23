/** Everything that the studio can show: each model of the library, each finished building, people, and materials. */
import { TIER_NAMES, type CitySpec, type Family, type Tier } from '@form-city/city';
import type { QuestionKind } from '@form-city/core';
import { CATALOG, model, type ModelName } from '../world/catalog';
import { P } from '../world/geo';
import { HAS } from '../world/people';

export type Asset = { id: string; name: string; group: string } & (
  | { type: 'model'; model: ModelName }
  | { type: 'building'; kind: QuestionKind; floors: number; seed: number }
  | { type: 'person'; has: number; pose: number; seed: number }
  | { type: 'material'; paint: keyof typeof P }
);

const KIND: Record<Family, QuestionKind> = { residential: 'single', commercial: 'multi', civic: 'scale', industrial: 'number', public: 'text', transit: 'date' };
/** A height in the middle of each model's range. */
const FLOORS: Record<Tier, number> = { S: 2, M: 6, L: 12, XL: 20 };

const buildings = (Object.keys(KIND) as Family[]).flatMap((family) =>
  (Object.keys(FLOORS) as Tier[]).flatMap((tier) =>
    // The city gives neighbours different walls and roofs. Three seeds show the usual ones.
    [0, 1, 2].map((v): Asset => ({ type: 'building', id: `building/${family}.${TIER_NAMES[family][tier]}${v ? `.${v + 1}` : ''}`, name: `${TIER_NAMES[family][tier]} ${v + 1}`, group: 'Finished buildings', kind: KIND[family], floors: FLOORS[tier], seed: 7 + v }))
  )
);

const person = (name: string, has: number, pose = 1, seed = 3): Asset => ({ type: 'person', id: `person/${name.replaceAll(' ', '-')}`, name, group: 'People', has, pose, seed });
const people = [
  person('short hair', HAS.shortHair), person('long hair', HAS.longHair, 1, 5), person('bun', HAS.bun, 1, 8), person('headscarf', HAS.scarf | HAS.skirt, 1, 12), person('cap', HAS.shortHair | HAS.cap, 1, 15),
  person('beard and glasses', HAS.shortHair | HAS.beard | HAS.glasses, 1, 18), person('tie', HAS.shortHair | HAS.tie | HAS.shirt, 1, 21), person('open collar', HAS.shortHair | HAS.shirt, 1, 41), person('rucksack', HAS.longHair | HAS.bag, 1, 24), person('wheelchair', HAS.shortHair | HAS.chair, 1, 27),
  person('walking', HAS.shortHair, 0, 30), person('sitting', HAS.longHair, 2, 33), person('talking', HAS.bun, 3, 36)
];

const TITLES: Record<keyof typeof CATALOG, string> = { nature: 'Nature', street: 'Street', vehicles: 'Vehicles', buildings: 'Building parts', rooftops: 'Rooftops', outskirts: 'Around the city', machines: 'Machines', interior: 'Inside', animals: 'Animals', structures: 'Structures', works: 'Building site' };
const models = (Object.keys(CATALOG) as (keyof typeof CATALOG)[]).flatMap((g) => (Object.keys(CATALOG[g]) as ModelName[]).map((m): Asset => ({ type: 'model', id: `model/${m}`, name: m, group: TITLES[g], model: m })));
const materials = (Object.keys(P) as (keyof typeof P)[]).map((paint): Asset => ({ type: 'material', id: `material/${paint}`, name: paint, group: 'Materials', paint }));

export const ASSETS: Asset[] = [...buildings, ...people, ...models, ...materials];

/** A city with one answer, to show one finished building as the app draws it. */
export const oneBuilding = (a: Extract<Asset, { type: 'building' }>): CitySpec => ({
  version: 3,
  bounds: { w: 1, d: 1 },
  legend: { mode: 'share', perFloor: 4, text: '' },
  districts: [],
  buildings: [{ questionId: 'q', districtId: 'd', kind: a.kind, archetype: '', x: 0, z: 0, seed: a.seed, units: [{ optionId: 'o', floors: a.floors }] }]
});

/** The place in the list after a step. It wraps at the ends. */
export const stepAsset = (list: readonly Asset[], id: string, by: number): Asset | undefined => {
  const i = list.findIndex((a) => a.id === id);
  return list.length ? list[(Math.max(i, 0) + by + list.length) % list.length] : undefined;
};
export const findAssets = (list: readonly Asset[], query: string): Asset[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((a) => words.every((w) => `${a.group} ${a.id}`.toLowerCase().includes(w)));
};

/** Triangles and real size in metres of a library model. */
export function factsOf(name: ModelName): { triangles: number; size: [number, number, number] } {
  const g = model(name);
  const b = g.boundingBox!;
  return { triangles: g.attributes.position.count / 3, size: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => v * 2.5) as [number, number, number] };
}
