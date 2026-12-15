import { describe, expect, it } from 'vitest';
import { hashToken, newEditToken, newShareId, safeEqual, sha256Hex } from '../src/ids';

const B64URL = /^[A-Za-z0-9_-]+$/;

describe('ids', () => {
  it('makes 22 character base64url share ids that do not repeat', () => {
    const ids = Array.from({ length: 500 }, newShareId);
    for (const id of ids) {
      expect(id).toHaveLength(22);
      expect(id).toMatch(B64URL);
    }
    expect(new Set(ids).size).toBe(500);
  });

  it('makes 43 character (256 bit) base64url edit tokens that do not repeat', () => {
    const tokens = Array.from({ length: 500 }, newEditToken);
    for (const t of tokens) {
      expect(t).toHaveLength(43);
      expect(t).toMatch(B64URL);
    }
    expect(new Set(tokens).size).toBe(500);
  });

  it('hashes to SHA-256 hex that is not the token', async () => {
    const token = newEditToken();
    const hash = await hashToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(await hashToken(token)).toBe(hash);
    expect(await hashToken(token + 'x')).not.toBe(hash);
    // Known vector: SHA-256("abc").
    expect(await hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('compares strings with safeEqual', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual('', '')).toBe(true);
    expect(safeEqual('', 'a')).toBe(false);
  });
});

describe('sha256Hex', () => {
  it('hashes text and bytes to the same lowercase hex, and hashToken uses it', async () => {
    const known = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'; // SHA-256 of "abc"
    expect(await sha256Hex('abc')).toBe(known);
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe(known);
    expect(await hashToken('abc')).toBe(known);
  });
});
