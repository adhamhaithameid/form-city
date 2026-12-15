import { expect, test } from 'vitest';
import { answerKey, hash, normalizeDigits, splitMulti, toNumber } from './text';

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
  expect(Number.isNaN(toNumber('12,34'))).toBe(true); // decimal comma is not supported
  expect(Number.isNaN(toNumber(''))).toBe(true);
});

test('splitMulti splits on comma plus space and keeps commas inside numbers', () => {
  expect(splitMulti('Tea, Cold brew,  Latte')).toEqual(['Tea', 'Cold brew', 'Latte']);
  expect(splitMulti('شاي، قهوة')).toEqual(['شاي', 'قهوة']);
  expect(splitMulti('a,b')).toEqual(['a,b']);
});

test('answerKey ignores case and spacing', () => {
  expect(answerKey('  Yes  ')).toBe(answerKey('yes'));
  expect(answerKey('Cold   brew')).toBe('cold brew');
});

test('hash is stable and 8 hex digits', () => {
  expect(hash('abc')).toBe('1a47e90b');
  expect(hash('')).toBe('811c9dc5');
});
