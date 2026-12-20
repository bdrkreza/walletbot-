"use client";

import { useEffect, useSyncExternalStore } from "react";
import { seenDevice } from "@/app/[lang]/(app)/device-actions";
import { deviceKey } from "@/lib/devices";

/**
 * Once each time the app is opened: tells the server this phone is in use (for the Account page's
 * list, and the "signed in on a new phone" alert on the others). Waits a moment, so the screen
 * the user came for loads first.
 */
export default function DeviceCheck() {
  useEffect(() => {
    const key = deviceKey();
    if (!key) return;
    const timer = setTimeout(async () => {
      let endpoint: string | null = null;
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        endpoint = (await reg?.pushManager?.getSubscription())?.endpoint ?? null;
      } catch {}
      seenDevice(key, endpoint).catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, []);
  return null;
}

/** This phone's key in a logging-out form, so it leaves the list of signed-in phones. */
export function DeviceField() {
  const key = useSyncExternalStore(
    () => () => {},
    () => deviceKey() ?? "",
    () => "",
  );
  return <input type="hidden" name="device" value={key} />;
}
