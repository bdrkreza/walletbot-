"use client";

import { useEffect } from "react";

type Sentinel = { release: () => Promise<void> };
type WakeLock = { request: (type: "screen") => Promise<Sentinel> };

/**
 * Keeps the phone's screen on while `active`, as apps do while you talk to them: the screen
 * going dark mid-sentence would stop the listening. Let go as soon as it isn't needed. The
 * phone drops the lock when the app goes to the background, so it is asked for again when the
 * app comes back while still needed. Where phones can't, nothing changes.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!wakeLock) return;
    let lock: Sentinel | null = null;
    let done = false;
    const take = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await wakeLock.request("screen");
        if (done) void got.release().catch(() => {});
        else lock = got;
      } catch {
        // Refused (battery saver, say): the screen may dim as usual.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void take();
    };
    void take();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
