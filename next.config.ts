import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Files /api/analyze reads with node:fs at runtime (not imports), so the serverless trace must include them:
  // cached-mode replays, the saved Tavily /extract pages (offline fallback), and registry page snapshots.
  outputFileTracingIncludes: {
    "/api/analyze": ["./fixtures/runs/*.jsonl", "./fixtures/raw/core-pages-extract.json", "./data/registry-pages/*.json"],
  },
  partialPrefetching: true,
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
