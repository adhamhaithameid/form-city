import { describe, expect, test } from 'vitest';
import { keywordThemes, normalizeWord, wordsOf } from './keywords';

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
    expect(labels(['في من على', 'في من على'])).toEqual([]);
  });

  test('is deterministic', () => {
    const cells = ['wifi speed', 'wifi at lunch', 'lunch speed', 'wifi'];
    expect(keywordThemes(cells)).toEqual(keywordThemes(cells));
  });

  // One pair of answers per language. The small words must go, and the subject must stay.
  test.each([
    ['es', ['más actividades para los estudiantes', 'las actividades son muy caras para nosotros'], ['actividades']],
    ['fr', ['plus de places pour les étudiants', 'il y a trop peu de places pour nous'], ['places']],
    ['de', ['mehr Sitzplätze für die Gäste', 'es gibt nicht genug Sitzplätze für alle'], ['sitzplätze']],
    ['pt', ['mais atividades para os alunos', 'as atividades são muito caras para nós'], ['atividades']],
    ['ru', ['больше мест для студентов', 'мало мест для всех'], ['мест']],
    ['tr', ['daha fazla etkinlik için zaman', 'etkinlik için daha büyük salon'], ['etkinlik']],
    ['hi', ['हमारे लिए और किताबें चाहिए', 'नई किताबें और कुर्सी के लिए जगह'], ['किताबें']],
    ['ja', ['図書館の席を増やしてほしい', '図書館が狭い'], ['図書館']],
    ['zh', ['希望有更多座位', '座位太少'], ['座位']],
    ['ko', ['도서관 자리가 너무 적어요', '도서관 시간이 너무 짧아요'], ['도서관']],
    ['th', ['ควรมีอาหารเพิ่ม', 'อาหารน้อยมาก'], ['อาหาร']]
  ])('reads %s', (_, cells, want) => expect(labels(cells).sort()).toEqual([...want].sort()));

  test('a small word of one language is an answer in another', () => {
    expect(labels(['the car was slow and the car is old', 'a car that would not start'])).toEqual(['car']);
    expect(labels(['fermé car il pleut dans la rue', 'pas ouvert car il est tard dans la nuit'])).toEqual([]);
  });

  test('two languages in one column both lose their small words', () => {
    expect(labels(['the price is not good and the price is high', 'the price for this', 'السعر غالي جدا على الطلاب', 'السعر في هذا المكان على الجميع'])).toEqual(['price', 'السعر']);
  });

  test('the capital dotted I of Turkish is a plain i', () => expect(wordsOf('İNDİRİM')).toEqual(['indirim']));
});
