import { expect, test } from 'vitest';
import { filmName, filmType } from './film';
import { flyover } from '../city/camera/frame';

test('the film uses the first type that the browser can write', () => {
  expect(filmType((t) => t.startsWith('video/webm'))).toBe('video/webm;codecs=vp9');
  expect(filmType(() => false)).toBeNull();
  expect(filmType()).toBeNull(); // no recorder here
});
test('the file has the name of the city and the right ending', () => {
  expect(filmName('Cafe survey / 2026', 'video/mp4;codecs=avc1.42E01E')).toBe('Cafe-survey-2026.mp4');
  expect(filmName('***', 'video/webm')).toBe('-.webm');
  expect(filmName('استبيان', 'video/webm')).toBe('استبيان.webm');
});
test('the flight goes once round the city, never under the roofs, and ends where it began', () => {
  const whole = { target: [30, 0, 10] as [number, number, number], distance: 100, dir: [0.4, 0.6, 0.7] as [number, number, number] };
  const at = (t: number) => flyover(whole, 30, t);
  for (let t = 0; t <= 1; t += 0.02) {
    const { eye } = at(t);
    expect(eye[1]).toBeGreaterThan(34);
    expect(Math.hypot(eye[0] - 30, eye[2] - 10)).toBeGreaterThan(20);
  }
  at(0).eye.forEach((v, i) => expect(at(1).eye[i]).toBeCloseTo(v, 4));
  const [a, b] = [at(0.5).eye, at(0.51).eye];
  expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(10); // no jump
});
