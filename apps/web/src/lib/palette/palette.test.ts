import { describe, expect, it } from 'vitest';
import { buildItems, rank, score, type PaletteItem } from './palette';
import { sampleProject } from '../sample';

describe('score', () => {
  it('ranks prefix above word start above substring above fuzzy', () => {
    const s = (t: string) => score('cof', t);
    expect(s('Coffee beans')).toBeGreaterThan(s('Iced coffee'));
    expect(s('Iced coffee')).toBeGreaterThan(s('Decaf cofe-ish'));
    expect(s('abcof')).toBe(score('cof', 'abcof')); // substring in the middle of a word
    expect(s('Iced coffee')).toBeGreaterThan(s('abcof'));
    expect(s('abcof')).toBeGreaterThan(s('Chocolate or fudge'));
    expect(s('Decaf cofe-ish')).toBeGreaterThan(s('Chocolate or fudge'));
    expect(s('Chocolate or fudge')).toBeGreaterThan(0);
  });
  it('returns -1 when the letters are not there in order', () => {
    expect(score('xyz', 'Coffee')).toBe(-1);
    expect(score('fc', 'Coffee')).toBe(-1);
  });
  it('ignores case, accents, and Arabic marks', () => {
    expect(score('CAFE', 'Café')).toBeGreaterThan(0);
    expect(score('كليه', 'ما هي كلية؟')).toBe(-1); // different letters, no match
    expect(score('كليتك', 'ما هي كَلِيتك؟')).toBeGreaterThan(0);
  });
  it('treats an empty query as a match', () => {
    expect(score('  ', 'anything')).toBe(0);
  });
});

describe('rank', () => {
  const items: PaletteItem[] = [
    { id: 'a', kind: 'action', label: 'Import data' },
    { id: 'b', kind: 'question', label: 'How often do you visit?' },
    { id: 'c', kind: 'answer', label: 'Weekly', hint: 'How often do you visit?' },
    { id: 'd', kind: 'district', label: 'Visits' }
  ];
  it('keeps the given order for an empty query and honours the limit', () => {
    expect(rank(items, '', 2).map((i) => i.id)).toEqual(['a', 'b']);
  });
  it('drops non-matches and puts the best match first', () => {
    expect(rank(items, 'week').map((i) => i.id)).toEqual(['c']);
    expect(rank(items, 'vis').map((i) => i.id)[0]).toBe('d');
  });
  it('ranks every label match above any hint match', () => {
    const rows: PaletteItem[] = [
      { id: 'h', kind: 'question', label: 'Unrelated', hint: 'tea' },
      { id: 'l', kind: 'answer', label: 'Late afternoon tea time', hint: 'Other' }
    ];
    expect(rank(rows, 'tea').map((i) => i.id)).toEqual(['l', 'h']);
  });
  it('is stable for equal scores', () => {
    const same: PaletteItem[] = [1, 2, 3].map((n) => ({ id: `x${n}`, kind: 'answer', label: 'Tea' }));
    expect(rank(same, 'tea').map((i) => i.id)).toEqual(['x1', 'x2', 'x3']);
  });
});

describe('buildItems', () => {
  const { city, dataset, aggregates } = sampleProject();
  const items = buildItems(city, dataset, aggregates);
  it('has a district, a question, and an answer item that all point at a selection', () => {
    expect(items.filter((i) => i.kind === 'district')).toHaveLength(city.districts.length);
    expect(items.filter((i) => i.kind === 'question')).toHaveLength(city.buildings.length);
    const weekly = items.find((i) => i.kind === 'answer' && i.label === 'Weekly');
    expect(weekly?.sel?.questionId).toBeTruthy();
    expect(weekly?.sel?.districtId).toBeTruthy();
    expect(weekly?.hint).toContain('How often do you visit the cafe?');
  });
  it('has unique ids', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });
});
