import { afterEach, expect, test, vi } from 'vitest';
import { looksLikeKey, readKey, writeKey } from './key';

const store = () => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  return m;
};
afterEach(() => { writeKey('', false); vi.unstubAllGlobals(); });

test('a key stays in the tab, and storage has it only when the owner asks', () => {
  const m = store();
  writeKey('sk-1', false);
  expect(readKey()).toEqual({ key: 'sk-1', kept: false });
  expect(m.size).toBe(0);
  writeKey('sk-1', true);
  expect(readKey()).toEqual({ key: 'sk-1', kept: true });
  writeKey('sk-1', false); // the owner changed their mind
  expect(m.size).toBe(0);
});
test('blocked storage does not break it', () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } });
  writeKey('sk-2', true);
  expect(readKey()).toEqual({ key: 'sk-2', kept: false });
});
test('a wrong paste is seen before anything is sent', () => {
  expect(looksLikeKey(' sk-ant-api03-abcdefghijklmnopqrstuvwx ')).toBe(true);
  for (const bad of ['', 'sk-ant-', 'my password', 'sk-proj-abcdefghijklmnopqrstuvwx']) expect(looksLikeKey(bad)).toBe(false);
});
