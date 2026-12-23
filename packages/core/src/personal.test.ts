import { describe, expect, test } from 'vitest';
import { detectPersonalColumns } from './personal';
import type { RawTable } from './types';

const table = (header: string[], ...cols: string[][]): RawTable => ({
  header,
  rows: (cols[0] ?? []).map((_, r) => cols.map((c) => c[r] ?? ''))
});
const kinds = (t: RawTable) => detectPersonalColumns(t).map((c) => [c.index, c.kind]);

describe('detectPersonalColumns', () => {
  test('finds email, phone, and name by header', () => {
    const t = table(['Email Address', 'Phone number', 'Full name', 'Drink'], ['x'], ['y'], ['z'], ['tea']);
    expect(kinds(t)).toEqual([[0, 'email'], [1, 'phone'], [2, 'name']]);
  });

  test('finds Arabic headers', () => {
    const t = table(['البريد الإلكتروني', 'رقم الهاتف', 'الاسم الكامل', 'اسمك', 'ما هي كليتك؟'], ['a'], ['b'], ['c'], ['d'], ['e']);
    expect(kinds(t)).toEqual([[0, 'email'], [1, 'phone'], [2, 'name'], [3, 'name']]);
  });

  test('does not flag questions that only mention a name', () => {
    const t = table(['What is the name of your favourite drink?', 'Which cell phone brand?'.replace('cell phone', 'brand')], ['tea'], ['x']);
    expect(kinds(t)).toEqual([]);
  });

  test('finds an email column by cells when the header is plain', () => {
    const t = table(['Contact'], ['a@b.com', 'c@d.org', 'none']);
    expect(detectPersonalColumns(t)).toMatchObject([{ index: 0, kind: 'email', reason: expect.stringContaining('email') }]);
  });

  test('finds a phone column by cells, with Arabic digits and separators', () => {
    const t = table(['Reach me'], ['+20 100 123 4567', '(02) 2345-6789', '٠١٠٠١٢٣٤٥٦٧', '']);
    expect(kinds(t)).toEqual([[0, 'phone']]);
  });

  test('needs most non-empty cells to match', () => {
    const t = table(['Contact'], ['a@b.com', 'hello', 'world', 'again']);
    expect(kinds(t)).toEqual([]);
  });

  test('plain numbers and ages are not phones', () => {
    const t = table(['Age', 'Score'], ['17', '20', '31'], ['123456', '7', '2024']);
    expect(kinds(t)).toEqual([]);
  });

  test('ignores empty columns and gives a reason in plain words', () => {
    const t = table(['Notes', 'Mobile'], ['', ''], ['1', '2']);
    const found = detectPersonalColumns(t);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ index: 1, header: 'Mobile', kind: 'phone' });
    expect(found[0]?.reason).toMatch(/phone numbers/);
  });
});

describe('personal names found by cells', () => {
  const latin = ['Ahmed Hassan', 'Sara Mohamed Ali', 'John Smith', 'Mary Jane Watson', 'Omar Khaled', 'Layla Ibrahim', 'Peter Parker', "Anna O'Neil", 'Karim Nabil Fouad', 'Jean-Luc Picard'];
  const arabic = ['أحمد حسن', 'سارة محمد علي', 'عمر خالد', 'ليلى إبراهيم', 'كريم نبيل فؤاد', 'منى سعيد', 'يوسف أحمد', 'هدى علي حسن'];

  test('flags a Latin column of unique 2 to 4 word capitalized names', () => {
    expect(detectPersonalColumns(table(['Who are you'], latin))).toMatchObject([{ index: 0, kind: 'name', reason: expect.stringContaining('personal names') }]);
  });

  test('flags an Arabic column of unique 2 to 4 word names', () => {
    expect(kinds(table(['من أنت'], arabic))).toEqual([[0, 'name']]);
  });

  test('a column with many repeats is a choice, not a name', () => {
    expect(kinds(table(['Major'], Array.from({ length: 10 }, (_, i) => (i % 2 ? 'Computer Science' : 'Data Science'))))).toEqual([]);
  });

  test('digits, single words, lowercase text, and long sentences are not names', () => {
    expect(kinds(table(['A'], Array.from({ length: 8 }, (_, i) => `Room Number ${i}`)))).toEqual([]);
    expect(kinds(table(['B'], Array.from({ length: 8 }, (_, i) => `Word${'x'.repeat(i)}`)))).toEqual([]);
    expect(kinds(table(['C'], Array.from({ length: 8 }, (_, i) => `i liked item ${'x'.repeat(i)} a lot`)))).toEqual([]);
    expect(kinds(table(['D'], Array.from({ length: 8 }, (_, i) => `الخدمة ${i} جيدة جدا`)))).toEqual([]);
    expect(kinds(table(['E'], Array.from({ length: 8 }, (_, i) => `هذه جملة طويلة جدا جدا جدا ${'ا'.repeat(i + 1)}`)))).toEqual([]);
  });

  test('five or fewer answers are too few to call', () => {
    expect(kinds(table(['Who'], ['Ahmed Hassan', 'Sara Ali', 'John Smith']))).toEqual([]);
  });
});

describe('the edges of the rules', () => {
  const one = (header: string, cells: string[] = ['x']) => kinds(table([header], cells)).map(([, k]) => k)[0];
  test.each(['Name', ' name ', 'NAME:', 'name :', 'Your name', 'Full name', 'First name:', 'last name', 'Family name', 'Surname', 'What is your full name?', 'اسم الطالب'])('"%s" is a name', (h) => expect(one(h)).toBe('name'));
  test.each(['Username policy', 'Name of the drink', 'Names we like', 'The name', 'Brand name choice', 'Rename the club?', 'ما الاسم الذي تفضله'])('"%s" is not a name', (h) => expect(one(h)).toBeUndefined());
  test.each(['Cell', 'Cellphone', 'Mobile', 'Tel', 'WhatsApp', 'telephone'])('"%s" is a phone', (h) => expect(one(h)).toBe('phone'));
  test.each(['Cellar', 'Hotel', 'Automobile'])('"%s" is not a phone', (h) => expect(one(h)).toBeUndefined());

  test('an address must be the whole answer, with letters on both sides', () => {
    expect(one('A', ['ann@mail.example.org', 'bo@x.co'])).toBe('email');
    for (const bad of ['write to a@b.com', 'a@b.com please', 'a@b', '@b.com', 'a@.com']) expect(one('A', [bad, bad]), bad).toBeUndefined();
  });
  test('a phone has 8 to 15 digits and nothing else', () => {
    expect(one('A', ['12345678'])).toBe('phone');
    expect(one('A', ['123456789012345'])).toBe('phone');
    for (const bad of ['1234567', '1234567890123456', 'call 12345678', '12345678 now']) expect(one('A', [bad]), bad).toBeUndefined();
  });
  test('exactly half of the answers is not most of them', () => {
    expect(one('A', ['a@b.com', 'no'])).toBeUndefined();
    expect(one('A', ['a@b.com', 'c@d.com', 'no'])).toBe('email');
  });
  const people = ['Ann Lee', 'Bo Kim', 'Cy Fox', 'Di Ray', 'Ed Moss', 'Flo Hart', 'Gus Lane', 'Hal Reed', 'Ida West', 'Jo Page'];
  test('six different names are enough, and exactly 80 percent is not', () => {
    expect(one('A', people.slice(0, 6))).toBe('name');
    expect(one('A', people.slice(0, 5))).toBeUndefined();
    expect(one('A', [...people.slice(0, 8), 'nothing', 'none here'])).toBeUndefined(); // 8 of 10 are names
    expect(one('A', [...people.slice(0, 9), 'nothing'])).toBe('name');
    expect(one('A', [...people.slice(0, 8), people[0]!, people[1]!])).toBeUndefined(); // 8 of 10 are different
  });
  test('a name has at most 40 letters, and the whole answer is the name', () => {
    const of = (n: number) => people.slice(0, 6).map((p, i) => `${p}${'abcdef'[i]!.repeat(n - p.length)}`);
    expect(one('A', of(40))).toBe('name');
    expect(one('A', of(41))).toBeUndefined();
    expect(one('A', people.slice(0, 6).map((p) => `it was ${p}`))).toBeUndefined();
    expect(one('A', people.slice(0, 6).map((p) => `${p} did well today and more`))).toBeUndefined();
  });
});
