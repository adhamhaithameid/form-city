import { afterEach, expect, test, vi } from 'vitest';
import { composePhoto } from './photo';

afterEach(() => vi.unstubAllGlobals());

/** A canvas that writes down what it draws. */
const draw = (brand?: Parameters<typeof composePhoto>[4]) => {
  const said: string[] = [];
  const context = { fillRect: () => said.push('rect'), drawImage: (i: { name?: string }) => said.push(`image ${i.name ?? ''}`), fillText: (t: string) => said.push(t) };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  const out = composePhoto({ width: 1440, height: 900, name: 'city' } as unknown as HTMLCanvasElement, 'Cafe survey', '1 floor = 4% of answers', false, brand);
  return { out, said };
};

test('a picture has the city, its title, its scale, and the mark', () => {
  const { out, said } = draw();
  expect(said).toEqual(['rect', 'image city', 'Cafe survey', '1 floor = 4% of answers', 'Form City']);
  expect([out.width, out.height]).toEqual([1440, 996]);
});
test('with a Pro plan, the logo is there and the mark is not', () => {
  const logo = { width: 80, height: 40, name: 'logo' } as unknown as HTMLCanvasElement;
  expect(draw({ logo, color: '#aa3300' }).said).toEqual(['rect', 'image city', 'Cafe survey', '1 floor = 4% of answers', 'rect', 'image logo']);
  expect(draw({ logo: null, color: '#aa3300' }).said).not.toContain('Form City');
});
