import { defineConfig } from "@playwright/test";

import { AUTH_FILE } from "./e2e/helpers/paths";

const BASE_URL = "http://localhost:3000";

/** A 375 px touch phone (CLAUDE.md: design mobile-first at 375 px). */
export const PHONE = {
  browserName: "chromium",
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "es-CO",
  timezoneId: "America/Bogota",
} as const;

/**
 * End-to-end tests against `pnpm dev` and the local Supabase stack
 * (`supabase start` must be running). Chromium only: Playwright's WebKit
 * isn't supported on every Linux distribution.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // One `next dev` server compiles routes on demand: with Playwright's
  // default (half the CPU cores) it falls behind and tests time out at
  // random (#81). 4 is stable; CI runners have 2 cores. `--workers` overrides.
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Signs up a fresh user once and saves the session for the others.
    { name: "setup", testMatch: /auth\.setup\.ts/, use: PHONE },
    {
      name: "light",
      dependencies: ["setup"],
      use: { ...PHONE, colorScheme: "light", storageState: AUTH_FILE },
    },
    {
      name: "dark",
      dependencies: ["setup"],
      use: { ...PHONE, colorScheme: "dark", storageState: AUTH_FILE },
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
