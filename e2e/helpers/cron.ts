import { readFileSync } from "node:fs";

import { expect, type APIRequestContext } from "@playwright/test";

/**
 * The CRON_SECRET `pnpm dev` uses: from the env, else from .env.local (which
 * Next loads but Playwright doesn't). Local only, like the rest of e2e.
 */
function cronSecret(): string {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  let file = "";
  try {
    file = readFileSync(".env.local", "utf8");
  } catch {
    // No .env.local: fall through to the error below.
  }
  const value = /^CRON_SECRET=(.*)$/m.exec(file)?.[1]?.trim().replace(/^(["'])(.*)\1$/, "$2");
  if (!value) throw new Error("Set CRON_SECRET in .env.local (see .env.example) to run the cron e2e tests.");
  return value;
}

/** Calls a cron route the way Vercel Cron does and expects it to succeed. */
export async function runCron(request: APIRequestContext, path: `/api/cron/${string}`) {
  const response = await request.get(path, { headers: { authorization: `Bearer ${cronSecret()}` } });
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}
