import { defineConfig } from "@playwright/test";

import baseConfig, { PHONE } from "./playwright.config";

/**
 * Captures the README screenshots (`pnpm screenshots`) into docs/screenshots/.
 * Separate from the e2e config so `pnpm test:e2e` doesn't rewrite the images.
 * Needs the local stack (`supabase start`), like the e2e tests.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "screenshots.ts",
  workers: 2,
  reporter: "list",
  use: {
    baseURL: baseConfig.use?.baseURL,
    reducedMotion: "reduce",
  },
  projects: [
    { name: "light", use: { ...PHONE, colorScheme: "light" } },
    { name: "dark", use: { ...PHONE, colorScheme: "dark" } },
  ],
  webServer: baseConfig.webServer,
});
