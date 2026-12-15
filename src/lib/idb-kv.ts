/**
 * A few values kept in IndexedDB, where the service worker can read them too: it can't read
 * localStorage. Used for the copy of the offline queue that the service worker sends in the
 * background (lib/offline-queue).
 *
 * public/sw.js opens the same store with its own few lines (it can't import this file): keep DB,
 * STORE and VERSION the same in both.
 */
const DB = "walletbot";
const STORE = "kv";
const VERSION = 1;

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      // A newer version of the app wants the store: let it, and open again next time.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

/**
 * Reads a value and writes back what `change` makes of it, in one step that the service worker
 * can't come between. `undefined` deletes it. Resolves with the value written.
 */
export async function idbUpdate<T>(key: string, change: (old: T | undefined) => T | undefined): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    let next: T | undefined;
    const got = store.get(key);
    got.onsuccess = () => {
      next = change(got.result as T | undefined);
      if (next === undefined) store.delete(key);
      else store.put(next, key);
    };
    tx.oncomplete = () => resolve(next);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const idbSet = <T>(key: string, value: T | undefined) => idbUpdate<T>(key, () => value);
