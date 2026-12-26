// My Wallet service worker: lets the app open without a connection, and opens the right page
// when a reminder notification is tapped. Shows the nightly reminder pushed by /api/cron/reminder.
// Registered by components/OfflineSync (production only).
//
//   /_next/static/*, icons   cache first: their names change whenever their content does
//   pages                    network first, the last copy from this phone when offline; kept
//                            by path, and never a page whose address has a query string (a
//                            shared SMS arrives as /chat?text=…, which must not stay on the phone)
//   in-app page changes      (RSC requests) straight to the network; offline, when a copy of the
//                            page is kept, a non-page answer makes Next load it in full, which
//                            the kept copy then answers
//   POST /api/share          something shared into the app: a photo is kept for the chat to take
//                            (receiveShare), text goes on to /chat?text=…
//   Server Actions           straight to the network; when they can't reach it, each failure after
//                            the first is passed on a little later (actionWithBackoff)
//   everything else          straight to the network (API calls, data)
//
// The app asks ("warm") for the main pages to be fetched and kept while online, so they open
// offline even if only ever reached by tapping a link. Kept sparingly, for the phone's data and
// the server: all of them at most every FULL_EVERY; in between only the CORE pages, and only
// after something was saved (any POST from the app), at most every CORE_EVERY. Every kept page
// carries the time it was saved (SAVED_AT), shown in the offline bar.
//
// Entries saved offline: the app keeps a copy of its list in IndexedDB (lib/offline-queue,
// lib/idb-kv) and asks for a Background Sync. When the connection comes back, even with the app
// closed, the phone wakes this worker ("sync"), which sends them to /api/offline-sync and notes
// the ids it sent for the app to take off its list.
//
// Kept fresh with the app closed: on an installed app Chrome may wake this worker about once a
// day (Periodic Background Sync, "warm-pages", asked for by lib/offline-pages). It keeps what
// "warm" would, the home page at least, so the app opened offline shows yesterday, not last week.

// Raised when a file keeps its name but changes (the app icon): phones then drop the old copies.
const STATIC = "static-v4";
const PAGES = "pages-v3";
/** Files kept in STATIC at most: each deploy adds new ones, the oldest go first. */
const STATIC_MAX = 400;
const SAVED_AT = "x-saved-at";
const META = "meta-v1";
const META_KEY = "/__sw-meta";
/** A photo shared into the app waits here until the chat picks it up, then it is deleted. */
const SHARE = "share-v1";
const SHARED_PHOTO = "/__shared-photo";
const FULL_EVERY = 12 * 3600_000;
const CORE_EVERY = 30 * 60_000;
/** The pages looked at most: kept fresh after each change. (/entries is not one: it redirects home.) */
const CORE_PATHS = ["/", "/balance"];
/** Kept by a full "warm": the pages of the bottom bar and the account menu. */
const WARM_PATHS = ["/", "/balance", "/budget", "/dashboard", "/dues", "/goals", "/notes", "/calendar", "/year", "/recurring", "/emi", "/account", "/voice"];

// ---------- IndexedDB: the same tiny store as lib/idb-kv.ts (keep the three names the same) ----------
const KV_DB = "walletbot";
const KV_STORE = "kv";
const KV_VERSION = 1;
const QUEUE_KEY = "offline-queue";
const SENT_KEY = "offline-sent";
const SYNC_TAG = "offline-queue";
/** The app's lock for sending the list (components/OfflineSync): one sender at a time. */
const SYNC_LOCK = "walletbot:offline-sync";

function kvOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KV_DB, KV_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(KV_STORE)) req.result.createObjectStore(KV_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Reads a value and writes back what `change` makes of it, in one step. undefined deletes it. */
async function kvUpdate(key, change) {
  const db = await kvOpen();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(KV_STORE, "readwrite");
      const store = tx.objectStore(KV_STORE);
      let next;
      const got = store.get(key);
      got.onsuccess = () => {
        next = change(got.result);
        if (next === undefined) store.delete(key);
        else store.put(next, key);
      };
      tx.oncomplete = () => resolve(next);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

self.addEventListener("sync", (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(sendQueue());
});

/**
 * Sends the entries waiting offline. Throws when they couldn't all go for a passing reason (no
 * connection yet, the server didn't answer, signed out): the phone then tries again later. One
 * refused for what it holds stays for the app, which shows it to be written again.
 */
async function sendQueue() {
  const run = async () => {
    const items = (await kvUpdate(QUEUE_KEY, (v) => v)) || [];
    if (!items.length) return;
    const res = await fetch("/api/offline-sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items }),
      credentials: "same-origin",
      // Signed out, the app answers with a redirect to the login page: not a result.
      redirect: "manual",
    });
    if (!res.ok || !(res.headers.get("content-type") || "").includes("application/json")) throw new Error("not sent");
    const { sent = [], stopped = null, message = "" } = await res.json();
    if (sent.length) {
      const done = new Set(sent);
      await kvUpdate(QUEUE_KEY, (q) => {
        const left = (q || []).filter((x) => !done.has(x.id));
        return left.length ? left : undefined;
      });
      await kvUpdate(SENT_KEY, (old) => [...new Set([...(old || []), ...sent])]);
      // The kept pages don't have these yet.
      await setMeta({ dirty: Date.now() });
    }
    await tellApp(sent.length, message);
    if (stopped === "retry") throw new Error("try again later");
  };
  // Waits for the app if it is sending the same list just now.
  if (self.navigator.locks) await self.navigator.locks.request(SYNC_LOCK, run);
  else await run();
}

/**
 * Tells an open app (it takes the sent ones off its list and says so), or, with none on screen,
 * says it in a quiet notification where notifications are allowed.
 */
async function tellApp(count, message) {
  const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of open) client.postMessage({ type: "offline-sync", sent: count });
  if (!count || !message || open.some((c) => c.visibilityState === "visible")) return;
  try {
    if (self.Notification?.permission !== "granted") return;
    await self.registration.showNotification("My Wallet", {
      body: message,
      tag: "offline-sync",
      silent: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-badge-96.png",
      data: { url: "/" },
    });
  } catch {
    // Saved all the same; the app says so when it opens.
  }
}

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (![STATIC, PAGES, META, SHARE].includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === "POST" && url.pathname === "/api/share") {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== "GET") {
    // Something may have been saved (a Server Action or an API call): the kept pages are behind.
    // Only noted; the request itself goes on untouched.
    // Vercel's own reports (Speed Insights, /_vercel/) change nothing.
    if (req.method === "POST" && !url.pathname.startsWith("/auth/") && !url.pathname.startsWith("/_vercel/")) event.waitUntil(setMeta({ dirty: Date.now() }));
    if (req.method === "POST" && req.headers.has("next-action")) event.respondWith(actionWithBackoff(req));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(req));
    return;
  }

  const isPage = !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/auth/");
  if (req.mode === "navigate" && isPage) {
    event.respondWith(networkFirst(req, event));
    return;
  }

  // An in-app page change (not a prefetch): see rscOrFullLoad.
  if (isPage && req.headers.get("rsc") === "1" && !req.headers.has("next-router-prefetch") && !req.headers.has("next-router-segment-prefetch")) {
    event.respondWith(rscOrFullLoad(req));
  }
});

/**
 * Offline, Next would hold an in-app page change until the connection is back. When this phone
 * keeps a copy of the page, answer with something that isn't a page payload instead: Next then
 * loads the page in full, and networkFirst answers that with the copy. No copy: the error, and
 * Next waits as before.
 */
async function rscOrFullLoad(req) {
  try {
    return await fetch(req);
  } catch (error) {
    const url = new URL(req.url);
    const hit = await (await caches.open(PAGES)).match(url.origin + url.pathname);
    if (hit) return new Response("offline", { status: 503, headers: { "content-type": "text/plain" } });
    throw error;
  }
}

/**
 * A Server Action that can't reach the server. Next (experimental.useOffline) then checks the
 * connection with a HEAD request and, as soon as that answers (or takes over 200 ms, which it
 * counts as online), sends the same action again, with no wait between. Where the HEAD gets
 * through but the POST doesn't (a flaky mobile network, a captive portal, a proxy), that is the
 * same action again and again, many times a second, for the battery and the data. So the first
 * failure is passed on at once (the app learns it is offline as soon as it can), and each one
 * after it a little later: 1, 2, 4 s and so on, at most ACTION_WAIT_MAX. One that gets through,
 * or a minute without failures, starts it over.
 */
const ACTION_WAIT_MAX = 30_000;
let actionFails = 0;
let lastActionFail = 0;

async function actionWithBackoff(req) {
  try {
    const res = await fetch(req);
    actionFails = 0;
    return res;
  } catch (error) {
    const now = Date.now();
    if (now - lastActionFail > 60_000) actionFails = 0;
    lastActionFail = now;
    const wait = actionFails === 0 ? 0 : Math.min(ACTION_WAIT_MAX, 500 * 2 ** actionFails);
    actionFails++;
    if (wait) await new Promise((done) => setTimeout(done, wait));
    throw error;
  }
}

/** The response as kept: the same, plus when it was saved. */
function stamped(body, res) {
  const headers = new Headers(res.headers);
  headers.set(SAVED_AT, String(Date.now()));
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * The scripts, styles and fonts a kept page needs, so it also works (not only shows) offline, and
 * opens at once: a page whose styles aren't on the phone isn't drawn until they come over the
 * network, and Android's splash stays up all that while. True when every one is kept.
 */
async function keepAssets(html) {
  const found = new Set(html.match(/\/_next\/static\/[A-Za-z0-9_\-.~/]+?\.(?:js|css|woff2)/g) || []);
  const cache = await caches.open(STATIC);
  for (const path of found) {
    if (await cache.match(path)) continue;
    try {
      const res = await cacheFirst(new Request(path));
      if (!res.ok) return false;
    } catch {
      return false; // The connection went: the next warm finishes it.
    }
  }
  return true;
}

/**
 * Keeps a page that just came, once its files are kept too: each deploy names its files anew, so a
 * page kept without them would open on the splash until they come. Until then (or if they can't be
 * had) the page kept before stays, whose files are here.
 */
async function keepPage(key, res) {
  try {
    const html = await res.text();
    if (!(await keepAssets(html))) return;
    const cache = await caches.open(PAGES);
    const before = await cache.match(key);
    await cache.put(key, stamped(html, res));
    const was = before && buildOf(await before.text());
    const now = buildOf(html);
    if (was && now && was !== now) await newBuild(key);
  } catch {
    // Not kept this time: the one kept before stays.
  }
}

/** The build a page is from, as Next writes it into the page ("b":"…"); null when it can't be told. */
function buildOf(html) {
  const found = html.match(/\\?"b\\?":\\?"([A-Za-z0-9_-]{6,})\\?"/);
  return found ? found[1] : null;
}

/**
 * A new version is out: every other kept page is of the old one, and opening one would show the
 * old app and then load again, maybe more than once, as each page found the server newer. They go,
 * and all are kept anew in the background (the login page stays: it is shown when signed out).
 */
async function newBuild(except) {
  const cache = await caches.open(PAGES);
  for (const req of await cache.keys()) {
    if (req.url !== except && new URL(req.url).pathname !== "/login") await cache.delete(req);
  }
  await setMeta({ full: 0, core: 0 });
  warmOnce({ full: true }).catch(() => {});
}

/** When the pages were last all kept (full), the core ones kept (core), and something saved (dirty). */
async function getMeta() {
  try {
    const hit = await (await caches.open(META)).match(META_KEY);
    return { full: 0, core: 0, dirty: 0, ...(hit ? await hit.json() : {}) };
  } catch {
    return { full: 0, core: 0, dirty: 0 };
  }
}

async function setMeta(change) {
  const next = { ...(await getMeta()), ...change };
  await (await caches.open(META)).put(META_KEY, new Response(JSON.stringify(next), { headers: { "content-type": "application/json" } }));
}

/** Fetches these pages one by one and keeps them. False at the first sign of no connection. */
async function keepPages(paths) {
  const cache = await caches.open(PAGES);
  for (const path of paths) {
    let res;
    try {
      res = await fetch(path, { credentials: "same-origin", cache: "no-store", headers: { accept: "text/html" } });
    } catch {
      return false;
    }
    if (new URL(res.url).pathname === "/login") {
      // Signed out meanwhile: keep nothing of this account.
      await forget();
      return false;
    }
    if (!res.ok || res.redirected || !(res.headers.get("content-type") || "").includes("text/html")) continue;
    const html = await res.text();
    // Its files first (keepPage): a page is never kept without them.
    if (!(await keepAssets(html))) return false;
    await cache.put(self.location.origin + path, stamped(html, res));
  }
  return true;
}

/**
 * Keeps what is due: every page when the last full round is FULL_EVERY old (or `full` is asked,
 * as after a change of language); else the core pages when something was saved since they were
 * kept and CORE_EVERY has passed (or `core` is asked, as after offline entries were sent).
 */
async function warm({ full = false, core = false } = {}) {
  const meta = await getMeta();
  const now = Date.now();
  if (full || now - meta.full > FULL_EVERY) {
    if (await keepPages(WARM_PATHS)) await setMeta({ full: now, core: now });
  } else if (core || (meta.dirty > meta.core && now - meta.core > CORE_EVERY)) {
    if (await keepPages(CORE_PATHS)) await setMeta({ core: now });
  }
}

async function forget() {
  await caches.delete(PAGES);
  await caches.delete(META);
}

/**
 * A new version is out and the app will put it in (components/SilentUpdate, lib/new-version).
 * Home and the page on screen are kept first, with their scripts and styles, and every page still
 * of the old version goes (it would open the old app again): `ready` is told then, and the reload
 * opens the new app at once from the phone. The other main pages are kept after, in the
 * background: all of them, one by one, take longer than anyone should wait for a reload.
 * Meanwhile Next loads in full any page the old app moves to (the server is newer), and with the
 * old copies gone that lands on the new app, once.
 */
async function prepare(paths, ready) {
  const asked = paths.filter((p) => typeof p === "string" && p.startsWith("/") && !p.includes("?"));
  const first = [...new Set(["/", ...asked])];
  const ok = await keepPages(first);
  await dropOtherBuilds();
  ready(ok);
  if (!ok) return;
  if (await keepPages(WARM_PATHS.filter((p) => !first.includes(p)))) {
    await dropOtherBuilds();
    const at = Date.now();
    await setMeta({ full: at, core: at });
  }
}

/** Drops every kept page not of the kept home page's build (the login page stays). */
async function dropOtherBuilds() {
  const cache = await caches.open(PAGES);
  const home = await cache.match(self.location.origin + "/");
  const now = home && buildOf(await home.text());
  if (!now) return;
  for (const req of await cache.keys()) {
    if (new URL(req.url).pathname === "/login") continue;
    const kept = await cache.match(req);
    if (!kept || buildOf(await kept.text()) !== now) await cache.delete(req);
  }
}

let warming = null;

/** Keeps what is due, one round at a time however many ask (tabs, or the phone). */
function warmOnce(ask) {
  if (!warming) warming = warm(ask).finally(() => (warming = null));
  return warming;
}

/** The tag lib/offline-pages registers. */
const WARM_TAG = "warm-pages";

self.addEventListener("periodicsync", (event) => {
  if (event.tag !== WARM_TAG) return;
  // Data Saver: only the pages opened are kept, as in the app.
  if (self.navigator.connection?.saveData) return;
  event.waitUntil(warmOnce({ core: true }).catch(() => {}));
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "warm") {
    event.waitUntil(warmOnce({ full: !!data.full, core: !!data.core }));
  } else if (data.type === "prepare") {
    // Answered, once Home and the page on screen are kept, with whether they are (lib/new-version).
    let told = false;
    const tell = (ok) => {
      if (told) return;
      told = true;
      event.ports[0]?.postMessage(ok);
    };
    event.waitUntil(
      prepare(Array.isArray(data.paths) ? data.paths : [], tell)
        .catch(() => {})
        .finally(() => tell(false)),
    );
  } else if (data.type === "forget") {
    // Answered when done, for whoever waits on it (the update button when the new version could not be readied, lib/new-version).
    event.waitUntil(forget().finally(() => event.ports[0]?.postMessage("done")));
  } else if (data.type === "fresh?" && event.source) {
    // A page asks, once it is listening, whether it opened on a kept copy and the fresh one is in.
    const state = staleClients.get(event.source.id);
    if (state !== undefined) event.source.postMessage({ type: state ? "page-fresh" : "page-copy" });
  }
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const cache = await caches.open(STATIC);
    await cache.put(req, res.clone());
    const keys = await cache.keys();
    for (const old of keys.slice(0, Math.max(0, keys.length - STATIC_MAX))) await cache.delete(old);
  }
  return res;
}

/**
 * The pages showing a kept copy while the fresh one comes: false until it is in, then true. The
 * page is told twice over: a message when it comes (lost if the page wasn't listening yet), and
 * the answer to the page's own question ("fresh?") once it is. The page acts on the first.
 */
const staleClients = new Map();

async function tellClient(id, type) {
  const client = id && (await self.clients.get(id));
  client?.postMessage({ type });
}

/**
 * Signed out for sure: the phone has no session cookie. Only where the worker can read cookies
 * (cookieStore, Chrome on Android); elsewhere nothing is assumed and the server decides.
 */
async function signedOut() {
  if (!self.cookieStore) return false;
  try {
    const all = await self.cookieStore.getAll();
    return !all.some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  } catch {
    return false;
  }
}

/**
 * Opening a page. The server is in Sydney, and when no one has used the app for a while it has
 * gone to sleep and takes three seconds or more to wake: that wait was what made opening the app
 * slow. So a page kept on this phone shows at once, and the fresh one is fetched behind it; when
 * it is in, the page is told and shows it in place (OfflineSync), saying "updating" meanwhile.
 * The login page is kept too (it holds nothing of anyone's), and shown at once when the phone is
 * surely signed out.
 */
async function networkFirst(req, event) {
  const url = new URL(req.url);
  const key = url.origin + url.pathname;
  // The fresh page being kept: the app is told it is in only once it is, so a reload Next makes
  // then (as after a deploy) opens the new page and not the old copy again.
  let keeping = Promise.resolve();
  const fresh = (async () => {
    const res = await fetch(req);
    const final = new URL(res.url);
    if (final.pathname === "/login") {
      // Signed out: forget every page kept for this account, and keep the login page itself.
      await forget();
      if (res.ok && !final.search) event.waitUntil(keepPage(url.origin + "/login", res.clone()));
    } else if (res.ok && !res.redirected && !url.search) {
      // Kept behind the page's answer, never holding it up: its files have to come first.
      keeping = keepPage(key, res.clone());
      event.waitUntil(keeping);
    }
    return res;
  })();
  const cache = await caches.open(PAGES);
  const out = await signedOut();
  // Signed out for sure: no account page is shown from the copy, only the login page.
  if (!url.search && (url.pathname === "/login") === out) {
    const kept = await cache.match(key);
    if (kept) {
      // A page kept before its files were kept with it (keepPage): any missing come now, behind it.
      event.waitUntil(kept.clone().text().then(keepAssets).catch(() => {}));
      const id = event.resultingClientId;
      if (url.pathname !== "/login") staleClients.set(id, false);
      event.waitUntil(
        fresh.then(
          async () => {
            await keeping;
            if (!staleClients.has(id)) return;
            staleClients.set(id, true);
            // Forget it after a while, so the list doesn't grow over a long day.
            setTimeout(() => staleClients.delete(id), 60_000);
            return tellClient(id, "page-fresh");
          },
          () => {
            // No fresh page (offline): the copy is what there is; the app says so itself.
            staleClients.delete(id);
            return tellClient(id, "page-copy-only");
          },
        ),
      );
      return kept;
    }
  }
  // Surely signed out and this page isn't kept: straight to the kept login page, without waiting
  // for the server to say so.
  if (out && url.pathname !== "/login" && (await cache.match(url.origin + "/login"))) {
    event.waitUntil(fresh.catch(() => {}));
    return Response.redirect("/login", 302);
  }
  try {
    return await fresh;
  } catch (error) {
    const hit = await cache.match(key);
    if (hit) return hit;
    // A page never opened on this phone: go to the home page (kept or not), rather than showing
    // the home page's copy under this page's address.
    if (url.pathname !== "/" && (await cache.match(url.origin + "/"))) return Response.redirect("/", 302);
    throw error;
  }
}

/**
 * Something shared into the app from another app (manifest share_target). A page cannot be handed
 * a file through its address, so a photo is kept here for the chat to take (/chat?shared=photo);
 * text goes on as /chat?text=…, as it always has. 303: the chat opens as an ordinary page.
 */
async function receiveShare(req) {
  const to = new URL("/chat", self.location.origin);
  try {
    const form = await req.formData();
    const photo = form.get("photo");
    if (photo && typeof photo !== "string" && photo.size > 0 && photo.type.startsWith("image/")) {
      const cache = await caches.open(SHARE);
      await cache.put(SHARED_PHOTO, new Response(photo, { headers: { "content-type": photo.type } }));
      to.searchParams.set("shared", "photo");
    } else {
      for (const key of ["title", "text"]) {
        const value = form.get(key);
        if (typeof value === "string" && value.trim()) to.searchParams.set(key, value.slice(0, 1000));
      }
    }
  } catch {
    // An unreadable share: the chat opens empty rather than an error page.
  }
  return Response.redirect(to.href, 303);
}

self.addEventListener("push", (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch {
    msg = { body: event.data ? event.data.text() : "" };
  }
  // A dot on the app's icon until the app is opened, which then shows the true count
  // (components/HeaderBar, lib/badge) or clears it.
  try {
    self.navigator.setAppBadge?.().catch(() => {});
  } catch {
    // Icons here can't carry a badge.
  }
  // Buttons under the notification (Android shows two): each opens its own screen.
  const actions = (Array.isArray(msg.actions) ? msg.actions : [])
    .filter((a) => a && typeof a.action === "string" && typeof a.title === "string" && typeof a.url === "string")
    .slice(0, 2);
  event.waitUntil(
    self.registration.showNotification(msg.title || "My Wallet", {
      body: msg.body || "",
      tag: msg.tag || "push",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-badge-96.png",
      actions: actions.map(({ action, title }) => ({ action, title })),
      data: { url: msg.url || "/", actions: Object.fromEntries(actions.map((a) => [a.action, a.url])) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // A button's own screen, or the notification's when the notification itself was tapped.
  const data = event.notification.data || {};
  const url = (event.action && data.actions?.[event.action]) || data.url || "/";
  const target = new URL(url, self.location.origin);
  // Only this app's own pages, whatever a message asked for.
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of open) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target.href);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
