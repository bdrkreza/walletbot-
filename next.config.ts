import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
