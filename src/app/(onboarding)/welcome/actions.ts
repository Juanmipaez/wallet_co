"use server";

import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import type { Messages } from "@/lib/i18n";
import { onboardingSchema, type OnboardingInput } from "@/lib/profile/schemas";

export type WelcomeErrorKey = keyof Messages["welcome"]["errors"];

/** redeem_invite_code's refusals, as welcome errors. */
const INVITE_ERRORS: Record<string, WelcomeErrorKey> = {
  invalid: "invalidCode",
  expired: "codeExpired",
  used_up: "codeUsedUp",
};

/**
 * Redeems the invite code (when the user needs one), saves the welcome step to
 * the profile, marks the user onboarded, and goes home.
 */
export async function completeOnboarding(
  input: OnboardingInput,
): Promise<ActionResult<never, WelcomeErrorKey>> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "name") return { ok: false, error: "invalidName" };
    if (field === "inviteCode") return { ok: false, error: "invalidCode" };
    return { ok: false, error: "generic" };
  }

  const user = await getCurrentUser();
  const supabase = await createClient();

  // Always called: the database knows whether this user needs a code, and
  // returns 'ok' without using one when they don't (ADR 0012).
  const { data: inviteStatus, error: inviteError } = await supabase.rpc("redeem_invite_code", {
    code: parsed.data.inviteCode,
  });
  if (inviteError) return { ok: false, error: "generic" };
  if (inviteStatus !== "ok") {
    return { ok: false, error: INVITE_ERRORS[inviteStatus] ?? "generic" };
  }

  // RLS + column grants: users can update only these columns of their own row.
  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.name,
      base_currency: parsed.data.currency,
      timezone: parsed.data.timezone,
    })
    .eq("user_id", user.id);
  if (profileError) return { ok: false, error: "generic" };

  const { error: metadataError } = await supabase.auth.updateUser({
    data: { onboarded: true },
  });
  if (metadataError) return { ok: false, error: "generic" };

  // Get a new access token that carries the flags (onboarded, no
  // invite_required), so the proxy lets the user in now.
  await supabase.auth.refreshSession();

  redirect("/");
}
