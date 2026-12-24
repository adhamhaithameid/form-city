import { expect, test } from 'vitest';
import { FILES, timeLeft } from './progress';
import app from '../../app.html?raw';

test('the loader says how long it still takes, but only when it can know', () => {
  expect(timeLeft(5, 3)).toBe(''); // too early
  expect(timeLeft(50, 0.3)).toBe(''); // too quick to matter
  expect(timeLeft(50, 4)).toBe('≈ 4 s');
  expect(timeLeft(80, 4)).toBe('≈ 1 s');
  expect(timeLeft(100, 4)).toBe('');
});

test('app.html counts the files up to the same number', () => {
  expect(app).toContain(`Math.min(1, here / all) * ${FILES}`);
});
