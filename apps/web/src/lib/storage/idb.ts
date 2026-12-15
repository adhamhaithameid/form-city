import { parseSaved, toRecord, type SavedProject } from './saved';

// Native IndexedDB, about 20 lines: no dependency needed for one key. Data never leaves the device.
const DB = 'form-city';
const STORE = 'projects';
const KEY = 'current';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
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
