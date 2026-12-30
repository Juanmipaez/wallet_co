"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isDeleteConfirmation, type DeleteAccountErrorKey } from "@/lib/auth/delete-account";
import { ACCOUNT_DELETED_PATH } from "@/lib/auth/routes";
import { createClient } from "@/lib/db/server";
import type { Messages } from "@/lib/i18n";
import { updateLocaleSchema, type UpdateLocaleInput } from "@/lib/profile/schemas";

export type LanguageErrorKey = keyof Messages["settings"]["language"]["errors"];

/**
 * Saves the UI language to `profiles.locale` (#73) and refreshes the client
 * router, so the page, the shell and <html lang> re-render in the new
 * language (ADR 0015) without signing out.
 */
export async function updateLocale(
  input: UpdateLocaleInput,
): Promise<ActionResult<null, LanguageErrorKey>> {
  const parsed = updateLocaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };

  const user = await getCurrentUser();
  const supabase = await createClient();
  // RLS + column grants: users can update only their own row's locale.
  const { error } = await supabase
    .from("profiles")
    .update({ locale: parsed.data.locale })
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "generic" };

  refresh();
  return { ok: true, data: null };
}

const deleteAccountInput = z.object({
  confirmation: z.string().refine(isDeleteConfirmation),
});

/**
 * Deletes the signed-in user and all their data (#78, ADR 0014), then signs
 * this device out and lands on the login page. The database function only
 * ever deletes auth.uid(): no id is sent and no service-role key is used.
 */
export async function deleteAccount(input: {
  confirmation: string;
}): Promise<ActionResult<never, DeleteAccountErrorKey>> {
  if (!deleteAccountInput.safeParse(input).success) return { ok: false, error: "mismatch" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { ok: false, error: "generic" };

  // The user no longer exists; "local" clears this device's session cookies
  // without depending on the server (which no longer knows the session).
  await supabase.auth.signOut({ scope: "local" });
  redirect(ACCOUNT_DELETED_PATH);
}
