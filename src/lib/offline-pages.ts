/**
 * The main pages kept on this phone for offline use. The service worker (public/sw.js) decides
 * what is due (all pages twice a day at most, the two most used after a change); this only
 * asks it, and never with Data Saver on.
 */
const PAGES = "pages-v3";
const META = "meta-v1";
const SAVED_AT = "x-saved-at";

/** Data Saver (Chrome on Android): keep only the pages opened, nothing extra. */
const savingData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * Asks the service worker to keep what is due. `full`: every page now (the language changed);
 * `core`: the most used pages now (entries were just sent).
 */
export function warmPages(ask: { full?: boolean; core?: boolean } = {}) {
  if (typeof navigator === "undefined" || !navigator.onLine || !("serviceWorker" in navigator) || savingData()) return;
  void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "warm", ...ask })).catch(() => {});
}

type PeriodicRegistration = ServiceWorkerRegistration & {
  periodicSync?: { register: (tag: string, options: { minInterval: number }) => Promise<void>; unregister: (tag: string) => Promise<void> };
};

/** The tag public/sw.js answers to. */
const WARM_TAG = "warm-pages";

/**
 * Asks the phone to wake the service worker about once a day, the app closed, to keep the main
 * pages fresh (Periodic Background Sync). Chrome allows it only to an installed app it sees used,
 * and picks the times itself; elsewhere this does nothing.
 */
export function askForDailyWarm() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  void (async () => {
    const reg = (await navigator.serviceWorker.ready) as PeriodicRegistration;
    if (!reg.periodicSync) return;
    const state = await navigator.permissions.query({ name: "periodic-background-sync" as PermissionName });
    if (state.state !== "granted") return;
    await reg.periodicSync.register(WARM_TAG, { minInterval: 24 * 3600_000 });
  })().catch(() => {});
}

/** On logout: no page of this account stays on the phone. */
export function forgetPages() {
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    // Nor any waking up to fetch one.
    void navigator.serviceWorker.ready.then((reg) => (reg as PeriodicRegistration).periodicSync?.unregister(WARM_TAG)).catch(() => {});
  }
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) navigator.serviceWorker.controller?.postMessage({ type: "forget" });
  if (typeof caches !== "undefined") {
    void caches.delete(PAGES).catch(() => {});
    void caches.delete(META).catch(() => {});
  }
}

/** When the kept copy of this page was saved (ms), or null when none is kept. */
export async function pageSavedAt(path: string): Promise<number | null> {
  if (typeof caches === "undefined") return null;
  try {
    const hit = await (await caches.open(PAGES)).match(location.origin + path);
    return Number(hit?.headers.get(SAVED_AT)) || null;
  } catch {
    return null;
  }
}
