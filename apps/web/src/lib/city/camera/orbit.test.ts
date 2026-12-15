import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { eyeOf, type Frame } from './frame';
import { createOrbit } from './orbit';
import type { ModeContext } from './types';

function setup() {
  let updates = 0;
  const controls = { target: new Vector3(), update: () => void updates++ };
  const camera = new PerspectiveCamera();
  const mode = createOrbit();
  mode.enter({ camera, controls } as unknown as ModeContext);
  return { mode, camera, controls, updates: () => updates };
}
const goal: Frame = { target: [10, 2, 10], distance: 40 };

test('place jumps at once and does not move', () => {
  const { mode, camera, controls } = setup();
  mode.place(goal);
  expect(camera.position.toArray()).toEqual(eyeOf(goal));
  expect(controls.target.toArray()).toEqual(goal.target);
  expect(mode.moving).toBe(false);
});

test('flyTo eases in several steps, then stops', () => {
  const { mode, camera } = setup();
  mode.flyTo(goal);
  mode.update(0.016, { reducedMotion: false });
  expect(mode.moving).toBe(true);
  expect(camera.position.distanceTo(new Vector3(...eyeOf(goal)))).toBeGreaterThan(1);
  for (let i = 0; i < 400 && mode.moving; i++) mode.update(0.016, { reducedMotion: false });
  expect(mode.moving).toBe(false);
  expect(camera.position.distanceTo(new Vector3(...eyeOf(goal)))).toBeLessThan(0.1);
});

test('reduced motion arrives in one update', () => {
  const { mode, camera } = setup();
  mode.flyTo(goal);
  mode.update(0.016, { reducedMotion: true });
  expect(mode.moving).toBe(false);
  expect(camera.position.toArray()).toEqual(eyeOf(goal));
});

test('update does nothing when still', () => {
  const { mode, updates } = setup();
  mode.update(0.016, { reducedMotion: false });
  expect(updates()).toBe(0);
});
