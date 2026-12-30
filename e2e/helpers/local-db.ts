import { execFileSync } from "node:child_process";

import { expect, type Page } from "@playwright/test";

import type { Locale } from "@/config/app";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";

/** The local stack's secret key: from the env, else from `supabase status`. Never a cloud key. */
export function localSecretKey(): string {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(SUPABASE_URL)) {
    throw new Error(`e2e only writes to the local Supabase, not ${SUPABASE_URL}`);
  }
  if (process.env.SUPABASE_SECRET_KEY) return process.env.SUPABASE_SECRET_KEY;
  const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
  return status.SECRET_KEY as string;
}

/** The local stack's publishable key: from the env, else from `supabase status`. */
function localPublishableKey(): string {
  localSecretKey(); // same local-only guard
  if (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));
  return status.PUBLISHABLE_KEY as string;
}

/**
 * The signed-in user's session from @supabase/ssr's cookie: `base64-` plus
 * base64url JSON, split into `.0`, `.1`… chunks when long.
 */
async function sessionOf(page: Page): Promise<{ accessToken: string; userId: string }> {
  const chunks = (await page.context().cookies())
    .map((cookie) => ({ cookie, match: /^sb-.+-auth-token(?:\.(\d+))?$/.exec(cookie.name) }))
    .filter((entry) => entry.match !== null)
    .sort((a, b) => Number(a.match?.[1] ?? 0) - Number(b.match?.[1] ?? 0))
    .map((entry) => entry.cookie.value);
  if (chunks.length === 0) throw new Error("not signed in: no auth cookie");
  const raw = chunks.join("");
  const json = raw.startsWith("base64-")
    ? Buffer.from(raw.slice("base64-".length), "base64url").toString("utf8")
    : raw;
  const session = JSON.parse(json) as { access_token: string; user: { id: string } };
  return { accessToken: session.access_token, userId: session.user.id };
}

/**
 * Sets the signed-in user's `profiles.locale`, as that user (RLS and the
 * column grant allow it). A shortcut for tests about other screens: the
 * picker itself (#73) is tested through the UI in language.spec.ts.
 */
export async function setProfileLocale(page: Page, locale: Locale): Promise<void> {
  const { accessToken, userId } = await sessionOf(page);
  const update = await page.request.patch(`${SUPABASE_URL}/rest/v1/profiles`, {
    headers: {
      apikey: localPublishableKey(),
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
      prefer: "return=representation",
    },
    params: { user_id: `eq.${userId}` },
    data: { locale },
  });
  expect(update.ok(), await update.text()).toBe(true);
  // RLS hides other rows, so a wrong id would update nothing without an error.
  expect(await update.json()).toHaveLength(1);
}
