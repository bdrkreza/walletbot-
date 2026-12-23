/**
 * Putting a new version of the app in (components/SilentUpdate, the account page's button, and
 * the error screen): told by /api/version, readied by the service worker (public/sw.js: the
 * "prepare" message keeps the new version's pages with their files), then a reload that opens
 * the new app at once from the phone.
 */
import { keepScrollForReload } from "./scroll-spots";
import { APP_BUILD } from "./app-version";

/** Set just before the app reloads itself for a new version, so the new one can say so once. */
export const UPDATED_KEY = "walletbot:updated";
/** How long the service worker is given to keep Home and the page on screen of the new version. */
const PREPARE_MS = 20_000;
/** The last time a broken screen was mended by a reload: at most once a minute, never a loop. */
const MENDED_KEY = "walletbot:mended";
const MEND_EVERY = 60_000;

/** The server's build when it differs from this copy's, else null (or when it can't be told). */
export async function newerBuild(): Promise<string | null> {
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
 * Has the service worker keep the new version's Home and the page on screen, with their files, and
 * drop the old version's pages, so the reload opens the new app at once (the other pages follow in
 * the background). True when it did; `wait` caps the wait.
 */
export async function prepareNewVersion(wait = PREPARE_MS): Promise<boolean> {
  const worker = await freshWorker();
  if (!worker) return false;
  return new Promise((done) => {
    const channel = new MessageChannel();
    const t = setTimeout(() => done(false), wait);
    channel.port1.onmessage = (e) => {
      clearTimeout(t);
      done(e.data === true);
    };
    worker.postMessage({ type: "prepare", paths: [location.pathname] }, [channel.port2]);
  });
}

/** Puts the new version in now: where each screen was scrolled kept, and a word left for after. */
export function reloadIntoNew() {
  keepScrollForReload();
  try {
    localStorage.setItem(UPDATED_KEY, "1");
  } catch {
    // Not said after: no harm.
  }
  window.location.reload();
}

let preparing: Promise<boolean> | null = null;

/** The new version readied once, however many ask; asked again if that failed. */
export function prepareOnce(): Promise<boolean> {
  preparing ??= prepareNewVersion().then((ok) => {
    if (!ok) preparing = null;
    return ok;
  });
  return preparing;
}

/** Whether a new version has been asked to be readied (it may still be on its way). */
export const preparingStarted = () => preparing !== null;

/**
 * Checks for a new version now (the account page's button): "latest" when there is none,
 * "offline" when it can't be told, else the new version is readied and put in at once.
 */
export async function updateNow(): Promise<"latest" | "offline" | "updating"> {
  if (!navigator.onLine) return "offline";
  if (!(await newerBuild())) return "latest";
  // Not readied in time: the kept pages go, so the reload fetches the new app rather than opening
  // the old copy again.
  if (!(await prepareOnce())) await forgetPages();
  reloadIntoNew();
  return "updating";
}

/** Has the service worker drop every kept page (public/sw.js "forget"); a few seconds at most. */
async function forgetPages(): Promise<void> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return;
  await new Promise<void>((done) => {
    const channel = new MessageChannel();
    const t = setTimeout(done, 3000);
    channel.port1.onmessage = () => {
      clearTimeout(t);
      done();
    };
    worker.postMessage({ type: "forget" }, [channel.port2]);
  });
}

/**
 * An error that comes of this copy being older than the server (a new version deployed while the
 * app was open): a script or style of this version no longer there, or a Server Action the new
 * server doesn't have.
 */
export function isStaleAppError(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null;
  const text = `${e?.name ?? ""} ${e?.message ?? (typeof error === "string" ? error : "")}`;
  return /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed|Failed to find Server Action|Server Action .* was not found|older or newer deployment/i.test(text);
}

/**
 * Mends a screen broken by a new version: when the server is indeed newer, the new version is put
 * in at once (readied for a few seconds at most), so the user lands on it rather than on an error.
 * False when it isn't that (a real failure, or mended a moment ago): the error is shown as usual.
 */
export async function mendWithNewVersion(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const last = Number(sessionStorage.getItem(MENDED_KEY) ?? 0);
    if (Date.now() - last < MEND_EVERY) return false;
  } catch {
    return false;
  }
  if (!(await newerBuild())) return false;
  try {
    sessionStorage.setItem(MENDED_KEY, String(Date.now()));
  } catch {
    return false;
  }
  await Promise.race([prepareOnce(), new Promise((done) => setTimeout(done, 8000))]);
  reloadIntoNew();
  return true;
}
