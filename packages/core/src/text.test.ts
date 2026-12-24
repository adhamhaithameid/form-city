import { expect, test } from 'vitest';
import { answerKey, hash, normalizeDigits, splitterFor, toNumber } from './text';

test('Arabic-Indic and Persian digits become ASCII', () => {
  expect(normalizeDigits('٠١٢٣٤٥٦٧٨٩ ۰۱۲۳۴۵۶۷۸۹ ٣٫٥')).toBe('0123456789 0123456789 3.5');
});

test('toNumber: integers, decimals, thousands, Arabic digits, and non-numbers', () => {
  expect(toNumber('42')).toBe(42);
  expect(toNumber(' -3.5 ')).toBe(-3.5);
  expect(toNumber('1,234')).toBe(1234);
  expect(toNumber('1,234,567.5')).toBe(1234567.5);
  expect(toNumber('٤٢')).toBe(42);
  expect(Number.isNaN(toNumber('N/A'))).toBe(true);
  // Decimal comma, with a point, a space, or an apostrophe for the thousands.
  expect(['12,34', '4,5', '-1.234,5', '1\u00a0234,5', '1 234 567', '१२', '４'].map(toNumber)).toEqual([12.34, 4.5, -1234.5, 1234.5, 1234567, 12, 4]);
  expect(toNumber('1,234')).toBe(1234);
  expect(toNumber('1.234')).toBe(1.234);
  expect(Number.isNaN(toNumber(''))).toBe(true);
});

const splitOne = (cell: string) => splitterFor([cell])(cell);
test('a multi-choice cell: splits on comma plus space and keeps commas inside numbers', () => {
  expect(splitOne('Tea, Cold brew,  Latte')).toEqual(['Tea', 'Cold brew', 'Latte']);
  expect(splitOne('شاي، قهوة')).toEqual(['شاي', 'قهوة']);
  expect(splitOne('a,b')).toEqual(['a,b']);
});

test('answerKey ignores case and spacing', () => {
  expect(answerKey('  Yes  ')).toBe(answerKey('yes'));
  expect(answerKey('Cold   brew')).toBe('cold brew');
});

test('hash is stable and 8 hex digits', () => {
  expect(hash('abc')).toBe('1a47e90b');
  expect(hash('')).toBe('811c9dc5');
});

test('a multi-choice cell:: the commas of Arabic, Chinese, and Japanese', () => {
  expect(splitOne('قهوة، شاي')).toEqual(['قهوة', 'شاي']);
  expect(splitOne('咖啡，茶')).toEqual(['咖啡', '茶']);
  expect(splitOne('コーヒー、お茶')).toEqual(['コーヒー', 'お茶']);
});

test('a column with ";" between the answers keeps the commas inside them', () => {
  const cells = ['Tea, with milk;Coffee', 'Tea, with milk', 'Coffee; Karak', 'Coffee'];
  expect(cells.map(splitterFor(cells))).toEqual([['Tea, with milk', 'Coffee'], ['Tea, with milk'], ['Coffee', 'Karak'], ['Coffee']]);
  // One free answer with a ";" does not change a column of commas.
  const commas = [...Array.from({ length: 10 }, () => 'Tea, Coffee'), 'juice; cold'];
  expect(splitterFor(commas)('Tea, Coffee')).toEqual(['Tea', 'Coffee']);
  expect(splitterFor([])('Tea, Coffee')).toEqual(['Tea', 'Coffee']);
});

test('the points of a quiz are the first number, and a date is not', () => {
  expect([toNumber('3 / 5'), toNumber('4.50 / 10'), toNumber('٣ / ٥')]).toEqual([3, 4.5, 3]);
  expect(toNumber('3/5')).toBeNaN();
});
