/** Seeded PRNG (mulberry32). Returns floats in [0, 1). All city generation uses this, never Math.random(). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Seed for one item, from the city seed and the ids above it (FNV-1a, 32 bit).
 * An item keeps its seed when other items are added. Never include a dataset id: it changes with every column.
 */
export function childSeed(citySeed: number, ...ids: string[]): number {
  const text = [String(citySeed >>> 0), ...ids].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i); // code units, so emoji and other pairs are fully hashed
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
