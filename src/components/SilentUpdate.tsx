"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { versionLabel } from "@/lib/app-version";
import { isStaleAppError, mendWithNewVersion, newerBuild, prepareOnce, preparingStarted, reloadIntoNew, UPDATED_KEY } from "@/lib/new-version";
import { updateHeld } from "@/lib/update-hold";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";

export { updateNow } from "@/lib/new-version";

/**
 * Asked at most this often: on every move to another screen, when the app comes back to the
 * screen, and every half hour. A tiny question, so a new version is heard of soon after it is
 * out, and the old app spends little time talking to the new server.
 */
const CHECK_GAP = 2 * 60_000;
const CHECK_EVERY = 30 * 60_000;

/** Whether the new version is ready to be put in (its pages kept), once a newer build is seen. */
let ready = false;
let last = 0;

async function check() {
  if (ready || preparingStarted() || document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < CHECK_GAP) return;
  last = Date.now();
  if (!(await newerBuild())) return;
  // Ready even when not every page could be kept: the reload is out of sight, and the pages still
  // missing come over the network then.
  await prepareOnce();
  ready = true;
}

/**
 * A new version deployed while the app is open (an installed app can stay open for days) is put in
 * quietly: no bar, no button, no loading. Its pages are kept in the background while the user goes
 * on in the old one; the app then reloads itself only while it is out of sight (another app is
 * opened, the phone is locked), and only when nothing is open, being typed or being sent
 * (lib/update-hold). Coming back, the new app is there at once from the phone, on the same screen,
 * scrolled where it was. Never put in on the spot, it simply waits for the next such moment, or
 * for the next time the app is opened, which opens the new version anyway.
 *
 * Until then the old app talks to the new server. Without Vercel's Skew Protection (a paid plan),
 * a file of the old version may be gone or a Server Action unknown: such an error puts the new
 * version in at once (lib/new-version: mendWithNewVersion) instead of showing it.
 * Production only: in development every reload is a "new build".
 */
export default function SilentUpdate() {
  const pathname = usePathname();

  // On every move to another screen (at most every CHECK_GAP).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") void check();
  }, [pathname]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const onHide = () => {
      if (document.visibilityState === "hidden" && ready && !updateHeld()) reloadIntoNew();
    };
    const onShow = () => void check();
    // A file of an old version gone, or a Server Action the new server lacks.
    const onError = (e: ErrorEvent | PromiseRejectionEvent) => {
      const error = "reason" in e ? e.reason : (e.error ?? e.message);
      if (isStaleAppError(error)) void mendWithNewVersion();
    };
    const first = setTimeout(check, 5000);
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener("visibilitychange", onHide);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onShow);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onError);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onShow);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onError);
    };
  }, []);
  return null;
}

/** After the app put a new version in: said once, quietly (inside the app's shell, for its toasts). */
export function UpdatedNote() {
  const { toast } = useAppUI();
  const t = useT();
  useEffect(() => {
    let updated = false;
    try {
      updated = localStorage.getItem(UPDATED_KEY) === "1";
      localStorage.removeItem(UPDATED_KEY);
    } catch {
      return;
    }
    if (!updated) return;
    // Once the screen has settled, not over its first paint.
    const timer = setTimeout(() => toast(t(`অ্যাপ নতুন হয়েছে · ${versionLabel()}`, `The app is up to date · ${versionLabel()}`)), 1200);
    return () => clearTimeout(timer);
  }, [toast, t]);
  return null;
}
