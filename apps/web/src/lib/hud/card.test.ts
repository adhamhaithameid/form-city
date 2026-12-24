import { afterEach, expect, test, vi } from 'vitest';
import { CARD, composeCard, topRows, type Card } from './card';
import { fileName, give } from './give';

afterEach(() => vi.unstubAllGlobals());

const row = (id: string, count: number) => ({ id, label: id, count, share: count / 100, color: '#123456' });
const card = (over: Partial<Card> = {}): Card => ({ title: 'Which drink?', rows: [row('Tea', 60), row('Coffee', 40)], facts: '100 of 100 answered.', survey: 'Cafe', night: false, pct: (s) => `${Math.round(s * 100)}%`, ...over });

/** A canvas that writes down what it draws. */
function stub() {
  const said: { text: string; x: number; y: number; align: string }[] = [];
  const bars: number[][] = [];
  const c = { textAlign: '', fillRect: (...r: number[]) => bars.push(r), drawImage: vi.fn(), measureText: (s: string) => ({ width: s.length * 16 }), fillText: (text: string, x: number, y: number) => said.push({ text, x, y, align: c.textAlign }) };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => c }) });
  return { said, bars, drawn: c.drawImage };
}

test('the picture has the question, each answer with its share, the facts, and the survey', () => {
  const { said, bars, drawn } = stub();
  const shoot = vi.fn(() => ({}) as HTMLCanvasElement);
  composeCard(card(), shoot);
  expect(said.map((s) => s.text)).toEqual(['Which drink?', 'Tea', '60%', 'Coffee', '40%', '100 of 100 answered.', 'Cafe', 'Form City']);
  expect(Math.max(...said.map((s) => s.y))).toBeLessThan(CARD.height - 20);
  const [wide, tea] = [bars[1]![2]!, bars[2]![2]!]; // the track and the bar
  expect(tea / wide).toBeCloseTo(0.6);
  expect(shoot).toHaveBeenCalledOnce();
  expect(drawn).toHaveBeenCalledOnce();
});

test('the city gets the room that the text leaves, also with the most text', () => {
  stub();
  const heights: number[] = [];
  const shoot = (_: number, h: number) => { heights.push(h); return null; };
  composeCard(card(), shoot);
  composeCard(card({ title: 'word '.repeat(80), rows: Array.from({ length: 6 }, (_, i) => row(`a${i}`, 10)) }), shoot);
  expect(heights[0]).toBeGreaterThan(heights[1]!);
  expect(heights[1]).toBeGreaterThan(500);
});

test('an Arabic answer starts at the right, with its number at the left', () => {
  const { said } = stub();
  composeCard(card({ rows: [row('شاي', 60)] }), () => null);
  expect(said.find((s) => s.text === 'شاي')).toMatchObject({ align: 'right', x: CARD.width - 64 });
  expect(said.find((s) => s.text === '60%')).toMatchObject({ align: 'left', x: 64 });
});

test('the biggest answers stay in the order of the question', () => {
  expect(topRows([5, 1, 9, 8, 2, 7, 6].map((n) => row(String(n), n))).map((r) => r.id)).toEqual(['5', '9', '8', '2', '7', '6']);
});

test('a phone gets the share sheet, and a closed sheet saves nothing', async () => {
  const click = vi.fn();
  const share = vi.fn(() => Promise.reject(new DOMException('', 'AbortError')));
  vi.stubGlobal('document', { createElement: () => ({ click }) });
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  vi.stubGlobal('navigator', { canShare: () => true, share });
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await give(new Blob(['x']), 'a.png', true);
  expect([share.mock.calls.length, click.mock.calls.length]).toEqual([1, 0]);
  await give(new Blob(['x']), 'a.png');
  expect([share.mock.calls.length, click.mock.calls.length]).toEqual([1, 1]);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  await give(new Blob(['x']), 'a.png', true);
  expect(click).toHaveBeenCalledTimes(2);
});

test('a file name has no signs that a file system refuses', () => {
  expect([fileName('Which drink? (all)', 'png'), fileName('ما هو؟', 'png'), fileName('???', 'png')]).toEqual(['Which-drink-all.png', 'ما-هو.png', 'city.png']);
});
