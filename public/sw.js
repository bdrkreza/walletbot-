// My Wallet service worker: lets the app open without a connection, and opens the right page
// when a reminder notification is tapped. Shows the nightly reminder pushed by /api/cron/reminder.
// Registered by components/OfflineSync (production only).
//
//   /_next/static/*, icons   cache first: their names change whenever their content does
//   pages                    network first, the last copy from this phone when offline; kept
//                            by path, and never a page whose address has a query string (a
//                            shared SMS arrives as /chat?text=…, which must not stay on the phone)
//   everything else          straight to the network (API calls, Server Actions, data)

const STATIC = "static-v2";
const PAGES = "pages-v2";
/** Files kept in STATIC at most: each deploy adds new ones, the oldest go first. */
const STATIC_MAX = 400;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (![STATIC, PAGES].includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Full page loads only; client-side navigations (RSC requests) are left to Next, which
  // retries them once the connection is back.
  if (req.mode === "navigate" && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/auth/")) {
    event.respondWith(networkFirst(req));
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

async function networkFirst(req) {
  const cache = await caches.open(PAGES);
  const url = new URL(req.url);
  const key = url.origin + url.pathname;
  try {
    const res = await fetch(req);
    const path = new URL(res.url).pathname;
    if (path === "/login") {
      // Signed out: forget every page kept for this account.
      await caches.delete(PAGES);
    } else if (res.ok && !res.redirected && !url.search) {
      await cache.put(key, res.clone());
    }
    return res;
  } catch (error) {
    const hit = await cache.match(key);
    if (hit) return hit;
    // A page never opened on this phone: go to the home page (kept or not), rather than showing
    // the home page's copy under this page's address.
    if (url.pathname !== "/" && (await cache.match(url.origin + "/"))) return Response.redirect("/", 302);
    throw error;
  }
}

self.addEventListener("push", (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch {
    msg = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(msg.title || "My Wallet", {
      body: msg.body || "",
      tag: msg.tag || "push",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: msg.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of open) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
