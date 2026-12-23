"use client";

import { useEffect } from "react";
import { APP_BUILD, versionLabel } from "@/lib/app-version";
import { updateHeld } from "@/lib/update-hold";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";
import { keepScrollForReload } from "./ScrollMemory";

/** Asked at most this often, and again whenever the app comes back to the screen. */
const CHECK_EVERY = 30 * 60_000;
/** Set just before the app reloads itself for a new version, so the new one can say so once. */
const UPDATED_KEY = "walletbot:updated";
/** How long the service worker is given to keep the new version's pages. */
const PREPARE_MS = 60_000;

/** The server's build when it differs from this copy's, else null (or when it can't be told). */
async function newerBuild(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store", headers: { accept: "application/json" } });
    if (!res.ok || res.redirected) return null; // signed out meanwhile: the login page, not an answer
    const { build } = (await res.json()) as { build?: string };
    return build && build !== APP_BUILD ? build : null;
  } catch {
    return null;
  }
}

/** The new service worker in place (it takes over at once: public/sw.js), or the old one when there is none. */
async function freshWorker(): Promise<ServiceWorker | null> {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (!reg) return null;
  try {
    await reg.update();
  } catch {
    // Couldn't be fetched: the one there prepares the pages as well as it can.
  }
  const coming = reg.installing ?? reg.waiting;
  if (coming) {
    await new Promise<void>((done) => {
      const t = setTimeout(done, 10_000);
      coming.addEventListener("statechange", () => {
        if (coming.state === "activated" || coming.state === "redundant") {
          clearTimeout(t);
          done();
        }
      });
    });
  }
  return reg.active ?? navigator.serviceWorker.controller;
}

/**
 * Has the service worker keep the new version's pages, the one on screen and the main ones, with
 * their files, so the reload opens the new app at once (public/sw.js: prepare). True when it did.
 */
async function prepare(): Promise<boolean> {
  const worker = await freshWorker();
  if (!worker) return false;
  return new Promise((done) => {
    const channel = new MessageChannel();
    const t = setTimeout(() => done(false), PREPARE_MS);
    channel.port1.onmessage = (e) => {
      clearTimeout(t);
      done(e.data === true);
    };
    worker.postMessage({ type: "prepare", paths: [location.pathname] }, [channel.port2]);
  });
}

/** Puts the new version in now: where each screen was scrolled kept, and a word left for after. */
function reloadIntoNew() {
  keepScrollForReload();
  try {
    localStorage.setItem(UPDATED_KEY, "1");
  } catch {
    // Not said after: no harm.
  }
  window.location.reload();
}

let preparing: Promise<boolean> | null = null;
/** Whether the new version is ready to be put in (its pages kept), once a newer build is seen. */
let ready = false;

/**
 * Checks for a new version now (the account page's button): "latest" when there is none,
 * "offline" when it can't be told, else the new version is readied and put in at once.
 */
export async function updateNow(): Promise<"latest" | "offline" | "updating"> {
  if (!navigator.onLine) return "offline";
  if (!(await newerBuild())) return "latest";
  preparing ??= prepare();
  await preparing;
  reloadIntoNew();
  return "updating";
}

/**
 * A new version deployed while the app is open (an installed app can stay open for days) is put in
 * quietly: no bar, no button, no loading. Its pages are kept in the background while the user goes
 * on in the old one; the app then reloads itself only while it is out of sight (another app is
 * opened, the phone is locked), and only when nothing is open, being typed or being sent
 * (lib/update-hold). Coming back, the new app is there at once from the phone, on the same screen,
 * scrolled where it was. Never put in on the spot, it simply waits for the next such moment, or
 * for the next time the app is opened, which opens the new version anyway. Production only: in
 * development every reload is a "new build".
 */
export default function SilentUpdate() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let last = 0;
    const check = async () => {
      if (ready || preparing || document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < CHECK_EVERY) return;
      last = Date.now();
      if (!(await newerBuild())) return;
      preparing = prepare();
      // Ready even when not every page could be kept: the reload is out of sight, and the pages
      // still missing come over the network then.
      await preparing;
      ready = true;
    };
    const onHide = () => {
      if (document.visibilityState === "hidden" && ready && !updateHeld()) reloadIntoNew();
    };
    // A moment after opening, not over the first paint; then on coming back and every so often.
    const first = setTimeout(check, 5000);
    const timer = setInterval(check, CHECK_EVERY);
    const onShow = () => void check();
    document.addEventListener("visibilitychange", onHide);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onShow);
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
