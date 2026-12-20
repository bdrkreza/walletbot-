/**
 * Throws away the copies of the data kept on this phone (lib/local-db), without loading RxDB:
 * on logging out, on the login page (whoever is there is signed out), and for any account but
 * the one signed in now. A phone left signed out keeps no money figures behind.
 */

/** Every IndexedDB database RxDB's Dexie storage makes for lib/local-db starts with this. */
export const LOCAL_DB_MARK = "rxdb-dexie-wallet-";

/** Deletes the kept copies; `keep` names a database (lib/local-db's name) to leave alone. */
export async function wipeLocalCopies(keep?: string) {
  try {
    if (typeof indexedDB === "undefined" || !indexedDB.databases) return;
    const all = await indexedDB.databases();
    await Promise.all(
      all
        .map((d) => d.name ?? "")
        .filter((name) => name.startsWith(LOCAL_DB_MARK) && !(keep && name.startsWith(`rxdb-dexie-${keep}--`)))
        .map(
          (name) =>
            new Promise<void>((done) => {
              const req = indexedDB.deleteDatabase(name);
              req.onsuccess = req.onerror = req.onblocked = () => done();
            }),
        ),
    );
  } catch {
    // Nothing kept, or storage blocked.
  }
}
