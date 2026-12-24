"use client";

import { useEffect, useSyncExternalStore } from "react";
import { readKnownUser, sessionUserId, subscribeKnownUser } from "@/lib/offline-queue";

/**
 * Who is signed in (lib/offline-queue: the id last seen in this browser at once, then the
 * session's), for laying what waits on this phone over a screen. Read without a state of its own,
 * so a screen isn't drawn again each time it opens to find out what it knew already.
 */
export function useSessionUser(): string | null {
  const me = useSyncExternalStore(subscribeKnownUser, readKnownUser, () => null);
  useEffect(() => {
    void sessionUserId();
  }, []);
  return me;
}
