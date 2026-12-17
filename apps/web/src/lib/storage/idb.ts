import { parseSaved, toRecord, type SavedProject } from './saved';
import { parseShareKey, type ShareKey } from './share';

// Native IndexedDB, about 20 lines: no dependency needed for one key. Data never leaves the device.
const DB = 'form-city';
const STORE = 'projects';
const SHARES = 'shares'; // edit keys, by share id; "current" holds the key of the saved project
const KEY = 'current';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      for (const name of [STORE, SHARES]) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T> {
  const db = await open();
  try {
    // Resolve when the transaction commits, not when the request succeeds: a write is saved only after oncomplete.
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error ?? new DOMException('The transaction was aborted.', 'AbortError'));
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error('The transaction failed.'));
    });
  } finally {
    db.close();
  }
}

export const saveProject = (s: SavedProject) => run('readwrite', (st) => st.put(toRecord(s), KEY)).then(() => undefined);

/** The saved project, or null when there is none or it is damaged. */
export async function loadProject(): Promise<SavedProject | null> {
  const parsed = parseSaved(await run('readonly', (st) => st.get(KEY)).catch(() => undefined));
  return parsed.ok ? parsed.saved : null;
}

export const clearProject = () => run('readwrite', (st) => st.delete(KEY)).then(() => undefined);

const inShares = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => run(mode, fn, SHARES);

/** Keep the edit key under its share id, and as the key of the saved project. */
export const saveShareKey = async (k: ShareKey, current = true) => {
  await inShares('readwrite', (st) => st.put(k, k.shareId));
  if (current) await inShares('readwrite', (st) => st.put(k, 'current'));
};

/** The edit key of the saved project, or null. */
export const loadShareKey = async () => parseShareKey(await inShares('readonly', (st) => st.get('current')).catch(() => undefined));

/** The saved project is no longer a published city (a new project, or taken down). */
export const clearCurrentShare = () => inShares('readwrite', (st) => st.delete('current')).then(() => undefined);

export const deleteShareKey = async (shareId: string) => {
  await inShares('readwrite', (st) => st.delete(shareId));
  // Only forget "the key of the saved project" when it is this city's key.
  if ((await loadShareKey())?.shareId === shareId) await clearCurrentShare();
};

export const loadShareKeyFor = async (shareId: string) => parseShareKey(await inShares('readonly', (st) => st.get(shareId)).catch(() => undefined));
