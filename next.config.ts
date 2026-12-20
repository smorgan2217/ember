import type { NextConfig } from "next";
import pkg from "./package.json";

// Cache Components is off on purpose: every Ember page sits behind sign-in and
// reads the session, so nothing benefits from prerendering. See docs/DECISIONS.md.
const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  // The service worker must never be kept stale by the browser, or updates would wait a day.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] }];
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
