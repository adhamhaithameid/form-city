import { afterEach, expect, test, vi } from 'vitest';
import { composePhoto } from './photo';

afterEach(() => vi.unstubAllGlobals());

test('a picture has the city, its title, its scale, and the mark', () => {
  const said: string[] = []; // what the canvas draws
  const context = { fillRect: () => said.push('rect'), drawImage: () => said.push('city'), fillText: (t: string) => said.push(t) };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  const out = composePhoto({ width: 1440, height: 900 } as HTMLCanvasElement, 'Cafe survey', '1 floor = 4% of answers', false);
  expect(said).toEqual(['rect', 'city', 'Cafe survey', '1 floor = 4% of answers', 'Form City']);
  expect([out.width, out.height]).toEqual([1440, 996]);
});
