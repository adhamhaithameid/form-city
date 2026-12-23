import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { VIEW_DIR, eyeOf, type Frame } from './frame';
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
const goal: Frame = { target: [10, 2, 10], distance: 40, dir: VIEW_DIR };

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

test('a hand on the camera stops a flight where it is', () => {
  const { mode, camera } = setup();
  mode.flyTo(goal);
  mode.update(0.016, { reducedMotion: false });
  const here = camera.position.clone();
  mode.stop();
  mode.update(0.016, { reducedMotion: false });
  expect(camera.position.equals(here)).toBe(true);
});

test('zoom keeps the target and the angle; a turn keeps the distance and the height', () => {
  const { mode, camera, controls } = setup();
  mode.place(goal);
  const target = new Vector3(...goal.target);
  mode.dolly(0.5);
  mode.update(0.016, { reducedMotion: true });
  expect(controls.target.distanceTo(target)).toBeLessThan(1e-6);
  expect(camera.position.distanceTo(target)).toBeCloseTo(20);
  const height = camera.position.y;
  mode.turn(Math.PI / 2);
  mode.update(0.016, { reducedMotion: true });
  expect(camera.position.distanceTo(target)).toBeCloseTo(20);
  expect(camera.position.y).toBeCloseTo(height);
});
