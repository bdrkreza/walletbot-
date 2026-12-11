/**
 * The main pages kept on this phone for offline use: the service worker (public/sw.js) fetches
 * and keeps them when asked here. Asked at most once per WARM_GAP unless forced.
 */
const PAGES = "pages-v3";
const SAVED_AT = "x-saved-at";
const WARM_KEY = "walletbot:pages-warmed";
const WARM_GAP = 10 * 60_000;

/** Asks the service worker to fetch and keep the main pages (online, and only so often). */
export function warmPages(force = false) {
  if (typeof navigator === "undefined" || !navigator.onLine || !("serviceWorker" in navigator)) return;
  try {
    if (!force && Date.now() - Number(localStorage.getItem(WARM_KEY) || 0) < WARM_GAP) return;
    localStorage.setItem(WARM_KEY, String(Date.now()));
  } catch {
    // No storage: ask anyway.
  }
  void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "warm" })).catch(() => {});
}

/** On logout: no page of this account stays on the phone. */
export function forgetPages() {
  try {
    localStorage.removeItem(WARM_KEY);
  } catch {
    // Nothing kept.
  }
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) navigator.serviceWorker.controller?.postMessage({ type: "forget" });
  if (typeof caches !== "undefined") void caches.delete(PAGES).catch(() => {});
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
