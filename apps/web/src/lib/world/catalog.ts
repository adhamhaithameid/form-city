/** Every model of the library, by name. A geometry is built once, the first time that something needs it. */
import type { BufferGeometry } from 'three';
import { animals } from './models/animals';
import { buildings } from './models/buildings';
import { interior } from './models/interior';
import { machines } from './models/machines';
import { nature } from './models/nature';
import { rooftops } from './models/rooftops';
import { street } from './models/street';
import { vehicles } from './models/vehicles';

export const CATALOG = { nature, street, vehicles, buildings, rooftops, machines, interior, animals };
const ALL = { ...nature, ...street, ...vehicles, ...buildings, ...rooftops, ...machines, ...interior, ...animals };
export type ModelName = keyof typeof ALL;
export const MODEL_NAMES = Object.keys(ALL) as ModelName[];

const cache = new Map<ModelName, BufferGeometry>();
export function model(name: ModelName): BufferGeometry {
  let g = cache.get(name);
  if (!g) {
    g = ALL[name]();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    cache.set(name, g);
  }
  return g;
}
