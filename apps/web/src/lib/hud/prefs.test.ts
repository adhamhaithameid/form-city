import { expect, test } from 'vitest';
import { DEFAULT_PREFS, parsePrefs } from './prefs';

test('stored choices come back, and damage falls back to the default', () => {
  const mine = { ...DEFAULT_PREFS, trees: 'off' as const, weather: 'snow' as const, sound: true, move: { look: 1.5, invert: true, alwaysRun: true, fov: 80 } };
  expect(parsePrefs(JSON.stringify(mine))).toEqual(mine);
  for (const bad of [null, '', '{', '[]', '{"trees":"huge","move":{"fov":900,"look":"x"},"sound":"yes","weather":"hail"}']) expect(parsePrefs(bad)).toEqual(DEFAULT_PREFS);
});
test('a phone starts with fewer trees and people', () => {
  expect(parsePrefs(null, true)).toMatchObject({ trees: 'low', people: 'low' });
  expect(parsePrefs('{"trees":"normal"}', true)).toMatchObject({ trees: 'normal', people: 'low' });
});
test('the city lives in the overview, as the owner decided (Q13)', () => expect(DEFAULT_PREFS.alive).toBe(true));
