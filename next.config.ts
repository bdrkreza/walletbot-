import type { NextConfig } from "next";
import pkg from "./package.json";

/**
 * This deploy's build, baked into the app and the server alike (lib/app-version): an app opened
 * before a deploy sees the server's build differ and offers the update (components/UpdateNotice).
 */
const build = (process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 7);

const nextConfig: NextConfig = {
  env: {
    APP_VERSION: pkg.version,
    APP_BUILD: build,
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Detects a lost connection, retries navigations and Server Actions once it is back,
    // and gives the offline bar its state (components/OfflineSync).
    useOffline: true,
    // A screen visited in the last few minutes opens again at once from memory, with no loading
    // shape, as an app's tabs do. Never out of date for long: every save (revalidatePath) and a
    // change heard from another phone (components/LiveRefresh) clears it.
    staleTimes: { dynamic: 180 },
  },
  async headers() {
    return [
      {
        // No other site may show the app inside a frame (and trick a tap on it).
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // The service worker must always be fetched fresh, or an old one keeps running.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // The old entries list now lives on the home page, and its debts tab on /dues.
  async redirects() {
    return [
      { source: "/entries", has: [{ type: "query", key: "t", value: "debts" }], destination: "/dues", permanent: false },
      { source: "/entries", destination: "/", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
