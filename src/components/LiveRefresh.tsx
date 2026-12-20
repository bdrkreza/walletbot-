"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { onLiveChange } from "@/lib/live-changes";
import { sessionUserId } from "@/lib/offline-queue";

/**
 * A change made on another phone while this one is open (lib/live-changes) asks the server for
 * the screen's figures again: wallet balances, dues, budgets and the rest follow at once, as the
 * entries do. Heard while the app is in the background, it waits until the app is looked at
 * again. A change this phone made itself is heard too: the screen is then asked for once more,
 * which shows the same.
 */
export default function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    let waiting = false;
    const refresh = () => {
      if (document.visibilityState !== "visible") {
        waiting = true;
        return;
      }
      waiting = false;
      router.refresh();
    };
    const back = () => {
      if (waiting && document.visibilityState === "visible") refresh();
    };
    void sessionUserId().then((user) => {
      if (user && live) stop = onLiveChange(user, refresh);
    });
    document.addEventListener("visibilitychange", back);
    return () => {
      live = false;
      stop?.();
      document.removeEventListener("visibilitychange", back);
    };
  }, [router]);
  return null;
}
