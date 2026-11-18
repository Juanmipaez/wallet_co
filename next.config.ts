import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Project agent instructions live in CLAUDE.md; don't let `next dev` generate AGENTS.md.
  agentRules: false,
  // Lets a phone on the same Wi-Fi open the dev server (README → "Try it on your iPhone").
  // Dev only: production ignores this.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  cacheComponents: true,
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
