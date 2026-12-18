import { afterEach, describe, expect, test, vi } from 'vitest';
import { saveProject } from './idb';

const project = { name: 'T', source: 'paste', table: { header: ['a', 'b'], rows: [['1', '2']] }, overrides: {}, sectionSize: 5, seed: 1 } as never;

/** A fake IndexedDB. The request succeeds at once; `finish` decides how the transaction ends, later. */
function fakeDb(finish: (tx: Record<string, (() => void) | null | undefined> & { error?: unknown }) => void) {
  const tx: Record<string, (() => void) | null | undefined> & { error?: unknown } = {};
  const store = {
    put: () => {
      const req: { onsuccess?: () => void; onerror?: () => void; result?: unknown } = {};
      setTimeout(() => req.onsuccess?.(), 0);
      return req;
    }
  };
  const db = { transaction: () => Object.assign(tx, { objectStore: () => store }), close: vi.fn(), objectStoreNames: { contains: () => true } };
  const open = () => {
    const req: { onsuccess?: () => void; result?: unknown } = { result: db };
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  };
  vi.stubGlobal('indexedDB', { open });
  return { tx, finishLater: (ms: number) => setTimeout(() => finish(tx), ms) };
}

afterEach(() => vi.unstubAllGlobals());

describe('run waits for the transaction', () => {
  test('resolves on tx.oncomplete, not on the request success', async () => {
    const f = fakeDb((tx) => tx.oncomplete?.());
    let done = false;
    const p = saveProject(project).then(() => (done = true));
    await new Promise((r) => setTimeout(r, 30));
    expect(done).toBe(false); // the request already succeeded, the transaction has not committed
    f.finishLater(0);
    await p;
    expect(done).toBe(true);
  });

  test('rejects when the transaction aborts after the request succeeded', async () => {
    const f = fakeDb((tx) => tx.onabort?.());
    const p = saveProject(project);
    f.finishLater(30);
    await expect(p).rejects.toBeDefined();
  });

  test('rejects on a transaction error', async () => {
    const f = fakeDb((tx) => tx.onerror?.());
    const p = saveProject(project);
    f.finishLater(30);
    await expect(p).rejects.toBeDefined();
  });
});
