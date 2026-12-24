/** The land under your feet and wheels: how high it is, where the water is, and where a car rolls well. Pure. */
import { ROAD } from '../world/units';
import { BANK, riverAt, roadHeight, type Outskirts } from './outskirts';

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const FOOT = { half: 0.8, long: 11, high: 1.27 }; // the foot bridge

/** `footZ` is where the foot bridge crosses the river. */
export function makeTerrain(land: Outskirts, footZ: number) {
  const roads = [land.road.z, land.south.z];
  const onBridge = (x: number, z: number) => {
    const off = Math.abs(x - riverAt(land.river, z));
    return roads.some((r) => Math.abs(z - r) < ROAD) || (Math.abs(z - footZ) < FOOT.half && off < FOOT.long) || Math.abs(z - land.rail.z) < 1.6;
  };
  return {
    height(x: number, z: number): number {
      const road = roads.find((r) => Math.abs(z - r) < ROAD + 0.4);
      if (road !== undefined) return roadHeight(land, x, road);
      const away = Math.abs(z - land.rail.z);
      if (away < 4) return BANK * smooth((4 - away) / 2.4);
      if (Math.abs(z - footZ) < FOOT.half + 0.2) {
        const off = Math.abs(x - riverAt(land.river, footZ)) / FOOT.long;
        if (off < 1) return FOOT.high * (1 - off * off);
      }
      return 0;
    },
    /** Water that nobody walks on. The bridges lie over it. */
    wet(x: number, z: number): boolean {
      const river = Math.abs(x - riverAt(land.river, z)) < land.river.half + 0.2 && !onBridge(x, z);
      return river || Math.hypot(x - land.lake.x, (z - land.lake.z) * 1.15) < land.lake.r * 0.97;
    },
    /** The roads outside the city. */
    paved: (x: number, z: number) =>
      roads.some((r) => Math.abs(z - r) < ROAD + 0.3) || (Math.abs(x - land.road.spur) < ROAD && z > land.road.z && z < 0) || (Math.abs(x - land.south.spur) < ROAD && z > 0 && z < land.south.z) ||
      land.ways.some((w) => w.kind === 'lane' && x > Math.min(w.a[0], w.b[0]) - w.half && x < Math.max(w.a[0], w.b[0]) + w.half && z > Math.min(w.a[1], w.b[1]) - w.half && z < Math.max(w.a[1], w.b[1]) + w.half)
  };
}
