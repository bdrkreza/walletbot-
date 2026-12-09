"use client";

import { useOffline } from "next/offline";
import { useSyncExternalStore } from "react";

/** True when the app has no connection: Next's own detection, or the browser saying so. */
export function useIsOffline() {
  const next = useOffline();
  const browser = useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => !navigator.onLine,
    () => false,
  );
  return next || browser;
}
