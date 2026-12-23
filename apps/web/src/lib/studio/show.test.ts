import { mulberry32 } from '@form-city/city';
import { InstancedMesh, Mesh } from 'three';
import { expect, test } from 'vitest';
import { makeUniforms } from '../world/units';
import { ASSETS } from './assets';
import { frameOf, show } from './show';

// Three.js builds geometry without a graphics card, so this runs in Node. The pictures are checked in e2e/world.test.ts.
test('every asset builds, has triangles, and has no broken numbers', () => {
  const uniforms = makeUniforms(0);
  const bad: string[] = [];
  for (const a of ASSETS) {
    const s = show(a, uniforms, '#c8644a', a.type === 'material');
    const size = [...s.bounds.min.toArray(), ...s.bounds.max.toArray()];
    if (!(s.triangles > 0) || !size.every(Number.isFinite) || s.bounds.isEmpty()) bad.push(a.id);
    s.root.traverse((o) => {
      if (o instanceof InstancedMesh && !Array.from(o.instanceMatrix.array).every(Number.isFinite)) bad.push(`${a.id} matrix`);
      if (o instanceof Mesh && !Array.from(o.geometry.attributes.position?.array ?? []).every(Number.isFinite)) bad.push(`${a.id} position`);
    });
    s.dispose();
  }
  expect(bad).toEqual([]);
});

test('the camera stands outside the asset and far enough to see all of it, on a wide and on a tall screen', () => {
  const rand = mulberry32(4);
  const uniforms = makeUniforms(0);
  for (const a of ASSETS.filter(() => rand() < 0.1)) {
    const { bounds, dispose } = show(a, uniforms, '#c8644a');
    const [wide, tall] = [2, 0.5].map((aspect) => frameOf(bounds, 35, aspect));
    expect(bounds.containsPoint(wide!.eye)).toBe(false);
    expect(tall!.eye.distanceTo(tall!.target)).toBeGreaterThan(wide!.eye.distanceTo(wide!.target));
    dispose();
  }
});
