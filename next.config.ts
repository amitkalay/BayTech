import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Read from disk at run time, so the build can't find them by itself.
  outputFileTracingIncludes: {
    "/api/browser-check": ["./node_modules/@sparticuz/chromium/bin/**", "./node_modules/playwright-core/browsers.json", "./extension/form.js"],
    "/api/account/applications/send": ["./node_modules/@sparticuz/chromium/bin/**", "./node_modules/playwright-core/browsers.json", "./extension/form.js"],
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
