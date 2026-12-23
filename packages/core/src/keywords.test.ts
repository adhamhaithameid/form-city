import { describe, expect, test } from 'vitest';
import { keywordsOf, keywordThemes, normalizeWord } from './keywords';

const labels = (cells: string[], o?: { top?: number; minCount?: number }) => keywordThemes(cells, o).map((t) => t.label);

describe('keywordThemes', () => {
  test('counts English words, lower case, with count and share', () => {
    const t = keywordThemes(['Better Prices', 'prices please!', 'Nice seating', 'more seating', 'cheap prices']);
    expect(t.map((x) => [x.label, x.count, x.share, x.source])).toEqual([
      ['prices', 3, 0.6, 'keywords'],
      ['seating', 2, 0.4, 'keywords']
    ]);
    expect(t[0]?.id).toMatch(/^[0-9a-f]{8}$/);
  });

  test('a word counts once per answer', () => {
    expect(keywordThemes(['price price price', 'price'])[0]).toMatchObject({ label: 'price', count: 2, share: 1 });
  });

  test('drops stopwords and words shorter than 3 letters', () => {
    expect(labels(['the and with to is', 'the and with to is'])).toEqual([]);
    expect(labels(['ok go', 'ok go'])).toEqual([]);
  });

  test('minCount and top limit the result', () => {
    const cells = ['alpha bravo', 'alpha bravo', 'alpha charlie'];
    expect(labels(cells)).toEqual(['alpha', 'bravo']);
    expect(labels(cells, { minCount: 1 })).toEqual(['alpha', 'bravo', 'charlie']);
    expect(labels(cells, { minCount: 1, top: 1 })).toEqual(['alpha']);
  });

  test('ties go in code-unit order, whatever the input order', () => {
    const cells = ['zebra apple mango', 'mango zebra apple'];
    expect(labels(cells)).toEqual(['apple', 'mango', 'zebra']);
    expect(labels([...cells].reverse())).toEqual(['apple', 'mango', 'zebra']);
  });

  test('empty input gives no themes', () => {
    expect(keywordThemes([])).toEqual([]);
    expect(keywordThemes(['', '  '])).toEqual([]);
  });

  test('Arabic: strips tashkeel, unifies alef, taa marbuta to haa, drops stopwords', () => {
    expect(normalizeWord('إِدَارَة')).toBe('اداره');
    expect(normalizeWord('أنشطــة')).toBe('انشطه');
    const t = keywordThemes(['نتمنى زيادة الأنشطة في النادي', 'الانشطه جيدة جدا', 'زياده الأنشطة']);
    expect(t.map((x) => [x.label, x.count])).toEqual([['الانشطه', 3], ['زياده', 2]]);
    expect(keywordsOf('في من على')).toEqual([]);
  });

  test('is deterministic', () => {
    const cells = ['wifi speed', 'wifi at lunch', 'lunch speed', 'wifi'];
    expect(keywordThemes(cells)).toEqual(keywordThemes(cells));
  });
});
