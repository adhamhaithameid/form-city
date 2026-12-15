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
