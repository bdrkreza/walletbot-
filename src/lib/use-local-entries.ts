"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { monthRange } from "./format";
import { sessionUserId } from "./offline-queue";
import { isKeptCopy, subscribeKeptCopy } from "./page-copy";
import type { TxRow } from "./queries";
import { sameRows } from "./same-rows";

/**
 * The entries from `from` to `to` (dates, `to` not included) from the copy kept on the phone
 * (lib/local-db), when it is as new as what the server sent; null while the screen should show
 * the server's. So:
 * - Opened without a connection, or on the page kept on the phone (whose figures are as old as the
 *   page), the phone's copy shows at once: it is the newest the phone has.
 * - Opened fresh from the server, the server's figures show until the copy has caught up (a
 *   moment), then the copy, which looks the same, so nothing jumps.
 * - After a save or delete, the server sends new figures (`fromServer` changes): those show at
 *   once, and the copy takes over again once it has fetched the same change.
 * - Coming back to the app fetches what changed meanwhile (on another phone, say), and so does a
 *   change made elsewhere while the app is open (lib/live-changes): the screen follows the copy.
 * Anything that fails (no IndexedDB, RxDB not loading, the sync failing) leaves the server's.
 * `fromServer` is what the page got from the server (rows, or figures worked out from them): only
 * whether it changed matters, so pass the prop itself, not something rebuilt on every render.
 * When it is the rows themselves and the copy holds just the same, the server's are kept: the
 * screen isn't drawn again for a copy that says what is on it already (every screen opened, the
 * copy catching up, was drawing the whole screen once or twice more).
 */
export function useLocalRange(from: string, to: string, fromServer: unknown): TxRow[] | null {
  // What shows: the copy's rows, or null for the server's.
  const [shown, setShown] = useState<TxRow[] | null>(null);
  const keptCopy = useSyncExternalStore(subscribeKeptCopy, isKeptCopy, () => false);
  // The copy, once open, and how to fetch into it.
  const local = useRef<{ sync: () => Promise<boolean>; synced: boolean } | null>(null);
  const first = useRef(true);
  // The copy's latest rows, whether it is as new as the server's, and the server's own.
  const state = useRef<{ rows: TxRow[] | null; useLocal: boolean; server: unknown }>({ rows: null, useLocal: false, server: fromServer });
  /** Works out what should show, and changes it only when that looks different. */
  const decide = useCallback(() => {
    const { rows, useLocal, server } = state.current;
    let next = useLocal && rows ? rows : null;
    if (next && Array.isArray(server) && sameRows(next, server as TxRow[])) next = null;
    setShown((prev) => (prev === next || (prev && next && sameRows(prev, next)) ? prev : next));
  }, []);
  const setLocalRows = useCallback(
    (rows: TxRow[]) => {
      state.current.rows = rows;
      decide();
    },
    [decide],
  );
  const setUseLocal = useCallback(
    (on: boolean) => {
      state.current.useLocal = on;
      decide();
    },
    [decide],
  );

  useEffect(() => {
    let stop: (() => void) | undefined;
    let stopLive: (() => void) | undefined;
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
        stop = watchEntries(db, from, to, (rows) => live && setLocalRows(rows));
        // Changed elsewhere while open: fetched, and then the copy is newer than the server's
        // figures, so it shows.
        const { onLiveChange } = await import("./live-changes");
        if (!live) return;
        stopLive = onLiveChange(user, (change) => {
          if (!change.entries) return;
          void syncLocal(db).then((ok) => {
            if (!ok || !live) return;
            local.current!.synced = true;
            setUseLocal(true);
          });
        });
        if (synced && (!navigator.onLine || isKeptCopy())) setUseLocal(true);
        if (await syncLocal(db)) {
          if (!live) return;
          local.current.synced = true;
          setUseLocal(true);
        }
      } catch {
        // The server's stay.
      }
    })();
    return () => {
      live = false;
      stop?.();
      stopLive?.();
    };
  }, [from, to, setLocalRows, setUseLocal]);

  // The kept page was found out only after opening: the copy is newer than its figures.
  useEffect(() => {
    if (keptCopy && local.current?.synced) setUseLocal(true);
  }, [keptCopy, setUseLocal]);

  // New figures from the server (a save, a delete, a refresh): shown at once, the copy catches up.
  useEffect(() => {
    state.current.server = fromServer;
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
  }, [fromServer, setUseLocal]);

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

  return shown;
}

/** A month's entries (YYYY-MM), from the phone's copy when it is as new, else the server's rows. */
export function useLocalEntries(month: string, serverRows: TxRow[]): TxRow[] {
  return useLocalRange(...monthRange(month), serverRows) ?? serverRows;
}
