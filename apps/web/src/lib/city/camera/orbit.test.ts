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

test('the keys move the view over the land, faster with Shift, and never past the limits', () => {
  const limits = { middle: [0, 0] as [number, number], reach: 100, near: 5, far: 200 };
  const wish = { forward: 1, side: 0, up: 0, run: false };
  const go = (w: typeof wish, seconds: number) => {
    const s = setup();
    s.mode.place(goal);
    s.camera.lookAt(s.controls.target);
    s.camera.updateMatrixWorld();
    const [from, high] = [s.controls.target.clone(), s.camera.position.y];
    for (let t = 0; t < seconds; t += 1 / 30) s.mode.travel(w, 1 / 30, limits);
    return { ...s, moved: s.controls.target.clone().sub(from), high };
  };
  const ahead = go(wish, 1);
  const look = ahead.controls.target.clone().sub(ahead.camera.position).setY(0).normalize();
  expect(ahead.moved.clone().normalize().dot(look)).toBeCloseTo(1); // W goes where you look
  expect(go({ ...wish, run: true }, 1).moved.length()).toBeGreaterThan(ahead.moved.length() * 1.5);
  expect(go(wish, 60).controls.target.setY(0).length()).toBeCloseTo(100);
  const up = go({ ...wish, forward: 0, up: 1 }, 30);
  expect(up.camera.position.distanceTo(up.controls.target)).toBeCloseTo(200);
  const down = go({ ...wish, forward: 0, up: -1 }, 30);
  expect(down.camera.position.distanceTo(down.controls.target)).toBeCloseTo(5);
  expect(down.camera.position.y).toBeGreaterThan(down.controls.target.y);
  expect(go({ ...wish, forward: 0 }, 0.1).mode.travel({ ...wish, forward: 0 }, 1 / 30, limits)).toBe(false);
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
