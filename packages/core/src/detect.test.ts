import { describe, expect, test } from 'vitest';
import { columnRole, detectKind } from './detect';

describe('columnRole', () => {
  test.each([
    ['Timestamp', 'timestamp'],
    ['الطابع الزمني', 'timestamp'],
    ['Email Address', 'skip'],
    ['', 'skip'],
    ['How old are you?', 'question']
  ])('%s is %s', (title, role) => expect(columnRole(title)).toBe(role));
});

describe('detectKind', () => {
  const rep = (xs: string[], n: number) => Array.from({ length: n }, (_, i) => xs[i % xs.length] as string);

  test('scale: integers 0 to 10, including Arabic digits', () => {
    expect(detectKind(['1', '5', '3', '4'])).toBe('scale');
    expect(detectKind(['١', '٥', '٣'])).toBe('scale');
  });

  test('number: decimals, thousands, or values above 10', () => {
    expect(detectKind(['17', '26', '31'])).toBe('number');
    expect(detectKind(['0.5', '3.2'])).toBe('number');
    expect(detectKind(['1,200', '3,400'])).toBe('number');
  });

  test('a single non-number turns a numeric column into choice', () => {
    expect(detectKind(['1', '2', 'N/A', '3'])).toBe('single');
  });

  test('date: Google, ISO, and slash formats', () => {
    expect(detectKind(['2026/11/02 9:05:12 AM GMT+2'])).toBe('date');
    expect(detectKind(['2026-11-02', '2026-11-03T10:00'])).toBe('date');
    expect(detectKind(['3/11/2026'])).toBe('date');
    expect(detectKind(['28.02.2026', '01-03-2026 14:30', '28/02/2026 9:05:00 p. m.'])).toBe('date');
    expect(detectKind(['2026年3月1日', '2026. 3. 1', '٢٠٢٦-٠٣-٠١'])).toBe('date');
    expect(detectKind(['1.2.3', '28.02.2026'])).toBe('single');
  });

  test('multi: comma-space lists that repeat; one-off "Other" answers are allowed', () => {
    const cells = [...rep(['Tea, Latte', 'Latte', 'Tea', 'Espresso, Tea'], 40), 'Karak'];
    expect(detectKind(cells)).toBe('multi');
  });

  test('multi: a ";" between the answers', () => {
    expect(detectKind(rep(['Tea;Latte', 'Latte', 'Tea', 'Espresso;Tea', 'Espresso'], 40))).toBe('multi');
  });

  test('one answer with a comma in it is a choice, and not a list', () => {
    expect(detectKind(rep(['Yes, always', 'No, never'], 40))).toBe('single');
    expect(detectKind(rep(['Yes, always', 'Yes, sometimes', 'No, never'], 40))).toBe('single');
    // Everyone picks two of four: there is no answer alone, but there are more combinations than options.
    expect(detectKind(rep(['a1, b1', 'a1, c1', 'a1, d1', 'b1, c1', 'b1, d1', 'c1, d1'], 60))).toBe('multi');
  });

  test('quiz points are numbers', () => {
    expect(detectKind(['3 / 5', '5 / 5', '0 / 5'])).toBe('scale');
    expect(detectKind(['13 / 20', '20 / 20'])).toBe('number');
  });

  test('prose with commas is text, not multi', () => {
    const prose = Array.from({ length: 30 }, (_, i) => `Item ${i}, with detail ${i * 7}, and more ${i * 13}`);
    expect(detectKind(prose)).toBe('text');
  });

  test('single: few distinct values, ignoring case; or a long tail on a big column', () => {
    expect(detectKind(['Yes', 'yes', 'No'])).toBe('single');
    expect(detectKind(rep(Array.from({ length: 30 }, (_, i) => `opt${i}`), 300))).toBe('single');
  });

  test('text: many distinct answers', () => {
    expect(detectKind(Array.from({ length: 60 }, (_, i) => `answer number ${i}`))).toBe('text');
  });

  test('empty input is text', () => {
    expect(detectKind(['', '  '])).toBe('text');
  });
});
