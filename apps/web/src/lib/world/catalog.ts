/** Every model of the library, by name. A geometry is built once, the first time that something needs it. */
import type { BufferGeometry } from 'three';
import { animals } from './models/animals';
import { buildings } from './models/buildings';
import { interior } from './models/interior';
import { machines } from './models/machines';
import { nature } from './models/nature';
import { outskirts } from './models/outskirts';
import { rooftops } from './models/rooftops';
import { street } from './models/street';
import { structures } from './models/structures';
import { vehicles } from './models/vehicles';
import { works } from './models/works';
import { plainModel } from './plain';

export const CATALOG = { nature, street, vehicles, buildings, rooftops, outskirts, machines, interior, animals, structures, works };
const ALL = { ...nature, ...street, ...vehicles, ...buildings, ...rooftops, ...outskirts, ...machines, ...interior, ...animals, ...structures, ...works };
export type ModelName = keyof typeof ALL;
export const MODEL_NAMES = Object.keys(ALL) as ModelName[];

const cache = new Map<ModelName, BufferGeometry>();
const plains = new Map<ModelName, BufferGeometry>();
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

/**
 * Build all the models of the city, for some milliseconds at a time. `told` gets the share that is ready. Then nothing has to be
 * built in the middle of a walk.
 */
export async function buildAll(told: (part: number) => void) {
  const names = MODEL_NAMES.filter((n) => !(n in interior) && !/\.(mid|far|low)$/.test(n));
  let from = performance.now();
  for (const [i, n] of names.entries()) {
    model(n);
    if (!((`${n}.far`) in ALL)) plainOf(n);
    if (performance.now() - from < 40) continue;
    told((i + 1) / names.length);
    await new Promise((r) => setTimeout(r));
    from = performance.now();
  }
}

/** The same model with a few big triangles, for far away. Its look is the same from about 25 units. A house keeps its windows, and a bridge its railings: there are few. */
export function plainOf(name: ModelName): BufferGeometry {
  let g = plains.get(name);
  if (!g) plains.set(name, (g = name in structures || name.startsWith('bridge.') || name === 'mountain' ? model(name) : plainModel(model(name))));
  return g;
}
