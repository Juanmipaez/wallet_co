"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { loginErrorFromCode, type LoginErrorKey } from "@/lib/auth/errors";
import { codeSchema, emailSchema, safeRedirectPath } from "@/lib/auth/schemas";
import { createClient } from "@/lib/db/server";
import { originFromHeaders } from "@/lib/request-origin";

/** Step 1: email the user a 6-digit code (creates the account on first use). */
export async function sendEmailCode(
  rawEmail: string,
): Promise<ActionResult<{ email: string }, LoginErrorKey>> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) return { ok: false, error: "invalidEmail" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { shouldCreateUser: true },
  });
  if (error) return { ok: false, error: loginErrorFromCode(error.code) };

  return { ok: true, data: { email: parsed.data } };
}

/** Step 2: check the code. On success the session cookie is set and we redirect. */
export async function verifyEmailCode(input: {
  email: string;
  code: string;
  next: string | null;
}): Promise<ActionResult<never, LoginErrorKey>> {
  const email = emailSchema.safeParse(input.email);
  if (!email.success) return { ok: false, error: "invalidEmail" };
  const code = codeSchema.safeParse(input.code);
  if (!code.success) return { ok: false, error: "invalidCode" };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email: email.data,
    token: code.data,
    type: "email",
  });
  if (error) return { ok: false, error: loginErrorFromCode(error.code) };

  redirect(safeRedirectPath(input.next));
}

/** Google: get the provider URL and send the browser there. */
export async function signInWithGoogle(
  next: string | null,
): Promise<ActionResult<never, LoginErrorKey>> {
  const requestHeaders = await headers();
  const origin =
    requestHeaders.get("origin") ?? originFromHeaders(requestHeaders, "http://localhost:3000");

  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", safeRedirectPath(next));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) {
    return { ok: false, error: error ? loginErrorFromCode(error.code) : "googleUnavailable" };
  }

  redirect(data.url);
}
