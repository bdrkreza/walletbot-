import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Detects a lost connection, retries navigations and Server Actions once it is back,
    // and gives the offline bar its state (components/OfflineSync).
    useOffline: true,
  },
  async headers() {
    return [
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
