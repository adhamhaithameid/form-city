import { describe, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { mulberry32 } from '@form-city/city';
import { makeBirds } from './birds';
import { makeUniforms } from './common';

/** How many birds are inside the picture. */
function onScreen(birds: ReturnType<typeof makeBirds>, camera: PerspectiveCamera) {
  const m = new Matrix4();
  const p = new Vector3();
  let n = 0;
  for (let i = 0; i < birds.mesh.count; i++) {
    birds.mesh.getMatrixAt(i, m);
    p.setFromMatrixPosition(m).project(camera);
    if (p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) n++;
  }
  return n;
}

describe('birds when day comes', () => {
  // The first view of the page, on a wide screen.
  const camera = new PerspectiveCamera(40, 16 / 9, 0.2, 3000);
  camera.position.set(-6, 42, 132);
  camera.lookAt(20, 22, -70);
  camera.updateMatrixWorld();

  it('start outside the picture, then fly into it', () => {
    const birds = makeBirds(mulberry32(0xb12d5), makeUniforms(1));
    birds.update(0.016, 1, 20, -70, 0.1, camera);
    expect(onScreen(birds, camera)).toBe(0);
    let most = 0;
    for (let f = 0; f < 60 * 30; f++) {
      birds.update(1 / 60, 1 + f / 60, 20, -70, 1, camera);
      most = Math.max(most, onScreen(birds, camera));
    }
    expect(most).toBeGreaterThan(10);
  });

  it('start outside the picture again after a night', () => {
    const birds = makeBirds(mulberry32(0xb12d5), makeUniforms(1));
    for (let f = 0; f < 60 * 30; f++) birds.update(1 / 60, f / 60, 20, -70, 1, camera);
    birds.update(1 / 60, 30, 20, -70, 0, camera); // night
    birds.update(1 / 60, 40, 20, -70, 0.1, camera);
    expect(onScreen(birds, camera)).toBe(0);
  });

  it('keep their own path when the view moves', () => {
    const at = (cx: number, cz: number) => {
      const birds = makeBirds(mulberry32(0xb12d5), makeUniforms(1));
      for (let f = 0; f < 60 * 30; f++) birds.update(1 / 60, f / 60, 20, -70, 1, camera);
      birds.update(1 / 60, 30, cx, cz, 1, camera);
      const m = new Matrix4();
      return Array.from({ length: birds.mesh.count }, (_, i) => {
        birds.mesh.getMatrixAt(i, m);
        return new Vector3().setFromMatrixPosition(m);
      });
    };
    const here = at(20, -70), moved = at(80, -20);
    // Nearly every bird is where it was: only a flock at the far edge of the repeating sky may jump.
    const same = here.filter((p, i) => p.distanceTo(moved[i]) < 0.001).length;
    expect(same).toBeGreaterThan(here.length * 0.8);
  });
});
