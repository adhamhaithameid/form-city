import { describe, expect, test } from 'vitest';
import { SHARE_ID, TOKEN } from './ids';

describe('share patterns', () => {
  test('a share id is exactly 22 base64url characters', () => {
    expect(SHARE_ID.test('A'.repeat(22))).toBe(true);
    expect(SHARE_ID.test('aB3-_'.repeat(4) + 'ab')).toBe(true);
    for (const bad of ['', 'abc', 'A'.repeat(21), 'A'.repeat(23), 'A'.repeat(21) + '/', '../x', `${'A'.repeat(22)}\n`]) expect(SHARE_ID.test(bad)).toBe(false);
  });
  test('a token is 16 to 200 base64url characters', () => {
    expect(TOKEN.test('k'.repeat(43))).toBe(true);
    for (const bad of ['', 'k'.repeat(15), 'k'.repeat(201), 'k'.repeat(20) + ' ']) expect(TOKEN.test(bad)).toBe(false);
  });
});
