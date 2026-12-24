import { parseSaved, toRecord, type SavedProject } from './saved';

// Native IndexedDB, about 20 lines: no dependency needed for one key. Data never leaves the device.
const DB = 'form-city';
const STORE = 'projects';
const KEY = 'current';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('The browser storage did not open.'));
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

export const deleteProject = () => run('readwrite', (st) => st.delete(KEY)).then(() => undefined);

/** The saved project, or null when there is none or it is damaged. */
export async function loadProject(): Promise<SavedProject | null> {
  const parsed = parseSaved(await run('readonly', (st) => st.get(KEY)).catch(() => undefined));
  return parsed.ok ? parsed.saved : null;
}

/** A city in the list "My cities". */
export interface StoredCity {
  id: string;
  savedAt: number;
  saved: SavedProject;
}
const PREFIX = 'city:';

export const putCity = (c: StoredCity) => run('readwrite', (st) => st.put({ ...toRecord(c.saved), id: c.id, savedAt: c.savedAt }, PREFIX + c.id)).then(() => undefined);
export const deleteCity = (id: string) => run('readwrite', (st) => st.delete(PREFIX + id)).then(() => undefined);

/** Every saved city, the newest first. A damaged one is left out. */
export async function listCities(): Promise<StoredCity[]> {
  const all = await run('readonly', (st) => st.getAll(IDBKeyRange.bound(PREFIX, `${PREFIX}\uffff`)) as IDBRequest<unknown[]>);
  return all
    .flatMap((v): StoredCity[] => {
      const parsed = parseSaved(v);
      const { id, savedAt } = v as { id?: unknown; savedAt?: unknown };
      return parsed.ok && typeof id === 'string' && typeof savedAt === 'number' ? [{ id, savedAt, saved: parsed.saved }] : [];
    })
    .sort((a, b) => b.savedAt - a.savedAt);
}

