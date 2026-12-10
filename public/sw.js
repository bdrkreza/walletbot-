// My Wallet service worker: lets the app open without a connection, and opens the right page
// when a reminder notification is tapped. Shows the nightly reminder pushed by /api/cron/reminder.
// Registered by components/OfflineSync (production only).
//
//   /_next/static/*, icons   cache first: their names change whenever their content does
//   pages                    network first, the last copy from this phone when offline
//   everything else          straight to the network (API calls, Server Actions, data)

const STATIC = "static-v1";
const PAGES = "pages-v1";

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
  if (res.ok) (await caches.open(STATIC)).put(req, res.clone());
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    const path = new URL(res.url).pathname;
    if (path === "/login") {
      // Signed out: forget every page kept for this account.
      await caches.delete(PAGES);
    } else if (res.ok && !res.redirected) {
      await cache.put(req, res.clone());
    }
    return res;
  } catch (error) {
    const hit = (await cache.match(req, { ignoreSearch: false })) || (await cache.match("/"));
    if (hit) return hit;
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
