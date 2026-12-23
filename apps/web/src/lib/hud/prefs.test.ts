import { expect, test } from 'vitest';
import { DEFAULT_PREFS, parsePrefs } from './prefs';

test('stored choices come back, and damage falls back to the default', () => {
  const mine = { ...DEFAULT_PREFS, trees: 'off' as const, sound: true, move: { look: 1.5, invert: true, alwaysRun: true, fov: 80 } };
  expect(parsePrefs(JSON.stringify(mine))).toEqual(mine);
  for (const bad of [null, '', '{', '[]', '{"trees":"huge","move":{"fov":900,"look":"x"},"sound":"yes"}']) expect(parsePrefs(bad)).toEqual(DEFAULT_PREFS);
});
test('a phone starts with fewer trees and people', () => {
  expect(parsePrefs(null, true)).toMatchObject({ trees: 'low', people: 'low' });
  expect(parsePrefs('{"trees":"normal"}', true)).toMatchObject({ trees: 'normal', people: 'low' });
});
test('the city does not move in the overview until someone asks for it', () => expect(DEFAULT_PREFS.alive).toBe(false));
