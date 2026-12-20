"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { monthRange } from "./format";
import { sessionUserId } from "./offline-queue";
import { isKeptCopy, subscribeKeptCopy } from "./page-copy";
import type { TxRow } from "./queries";

/**
 * A month's entries for Home, from the copy kept on the phone (lib/local-db) when it is as new as
 * the server's, else from the server's rows the page came with. So:
 * - Opened without a connection, or on the page kept on the phone (whose rows are as old as the
 *   page), the phone's copy shows at once: it is the newest the phone has.
 * - Opened fresh from the server, the server's rows show until the copy has caught up (a moment),
 *   then the copy, which looks the same, so nothing jumps.
 * - After a save or delete here, the server sends new rows: those show at once, and the copy takes
 *   over again once it has fetched the same change.
 * - Coming back to the app fetches what changed meanwhile (on another phone, say), and the screen
 *   follows the copy.
 * Anything that fails (no IndexedDB, RxDB not loading, the sync failing) leaves the server's rows.
 */
export function useLocalEntries(month: string, serverRows: TxRow[]): TxRow[] {
  const [localRows, setLocalRows] = useState<TxRow[] | null>(null);
  const [useLocal, setUseLocal] = useState(false);
  const keptCopy = useSyncExternalStore(subscribeKeptCopy, isKeptCopy, () => false);
  // The copy, once open, and how to fetch into it.
  const local = useRef<{ sync: () => Promise<boolean>; synced: boolean } | null>(null);
  const first = useRef(true);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    void (async () => {
      try {
        const user = await sessionUserId();
        if (!user || !live) return;
        const { openLocal, syncLocal, hasSynced, watchEntries } = await import("./local-db");
        const db = await openLocal(user);
        if (!live) return;
        const synced = await hasSynced(db);
        local.current = { sync: () => syncLocal(db), synced };
        stop = watchEntries(db, ...monthRange(month), (rows) => live && setLocalRows(rows));
        if (synced && (!navigator.onLine || isKeptCopy())) setUseLocal(true);
        if (await syncLocal(db)) {
          if (!live) return;
          local.current.synced = true;
          setUseLocal(true);
        }
      } catch {
        // The server's rows stay.
      }
    })();
    return () => {
      live = false;
      stop?.();
    };
  }, [month]);

  // The kept page was found out only after opening: the copy is newer than its rows.
  useEffect(() => {
    if (keptCopy && local.current?.synced) setUseLocal(true);
  }, [keptCopy]);

  // New rows from the server (a save, a delete, a refresh): shown at once, the copy catches up.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const copy = local.current;
    if (!copy) return;
    setUseLocal(false);
    let live = true;
    void copy.sync().then((ok) => {
      if (ok && live) setUseLocal(true);
    });
    return () => {
      live = false;
    };
  }, [serverRows]);

  // Back in the app: fetch what changed meanwhile.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible") void local.current?.sync();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, []);

  return useLocal && localRows ? localRows : serverRows;
}
