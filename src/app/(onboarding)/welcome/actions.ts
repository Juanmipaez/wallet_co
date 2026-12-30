"use server";

import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth/current-user";
import { WELCOME_ACCOUNTS_PATH } from "@/lib/auth/routes";
import { createClient } from "@/lib/db/server";
import type { Messages } from "@/lib/i18n";
import { onboardingSchema, type OnboardingInput } from "@/lib/profile/schemas";

export type WelcomeErrorKey = keyof Messages["welcome"]["errors"];

/**
 * Saves the welcome step to the profile, marks the user onboarded, and goes
 * on to the optional first-accounts step (#74).
 */
export async function completeOnboarding(
  input: OnboardingInput,
): Promise<ActionResult<never, WelcomeErrorKey>> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    const nameFailed = parsed.error.issues.some((issue) => issue.path[0] === "name");
    return { ok: false, error: nameFailed ? "invalidName" : "generic" };
  }

  const user = await getCurrentUser();
  const supabase = await createClient();

  // RLS + column grants: users can update only these columns of their own row.
  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.name,
      base_currency: parsed.data.currency,
      locale: parsed.data.locale,
      timezone: parsed.data.timezone,
    })
    .eq("user_id", user.id);
  if (profileError) return { ok: false, error: "generic" };

  const { error: metadataError } = await supabase.auth.updateUser({
    data: { onboarded: true },
  });
  if (metadataError) return { ok: false, error: "generic" };

  // Get a new access token that carries the flag, so the proxy lets the user in now.
  await supabase.auth.refreshSession();

  redirect(WELCOME_ACCOUNTS_PATH);
}
