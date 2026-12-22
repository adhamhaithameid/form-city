import { describe, expect, it } from 'vitest';
import { BufferAttribute, Matrix4, Vector3 } from 'three';
import { mulberry32 } from '@form-city/city';
import { PITCH, avenueClosed, isLandAt, lakeValue, streetClosed } from './common';
import { makeTraffic } from './life';

describe('cars stay on roads', () => {
  it('never drives into the park, the reservoir, or a river', () => {
    const traffic = makeTraffic(mulberry32(1), 300);
    const lights = new BufferAttribute(new Float32Array(300 * 4 * 3), 3);
    // Look at the reservoir, at its north and south ends, and at the two rivers.
    for (const [fx, fz] of [[-32, -528], [-32, -760], [-32, -300], [360, -528], [-400, -100], [14.5 * PITCH, 0], [-14.5 * PITCH, 80], [464, -528]]) {
      for (let f = 0; f < 600; f++) {
        traffic.update(0.1, fx, fz, f * 0.1, 300, lights, 0, true);
        if (f % 20 !== 19) continue;
        const m = new Matrix4();
        const p = new Vector3();
        for (const mesh of traffic.meshes) {
          for (let k = 0; k < mesh.count; k++) {
            mesh.getMatrixAt(k, m);
            p.setFromMatrixPosition(m);
            if (Math.abs(p.x) > 1e5 || Math.abs(p.z) > 1e5) continue; // parked far away, to be placed again
            const a = Math.round(p.x / PITCH - 0.5), n = Math.round(p.z / PITCH - 0.5);
            const onAvenue = Math.abs(p.x - (a + 0.5) * PITCH) < 2;
            const closed = onAvenue ? avenueClosed(a, p.z) : streetClosed(n, p.x);
            expect(closed, `car at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBe(false);
            expect(lakeValue(p.x, p.z), 'car in the reservoir').toBeGreaterThan(1);
            expect(isLandAt(p.x, p.z), `car in a river at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBe(true);
          }
        }
      }
    }
  });
});
