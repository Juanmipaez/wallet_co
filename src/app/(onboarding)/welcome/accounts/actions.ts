"use server";

import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { todayInTimeZone } from "@/lib/dates";
import { accountInsertRow } from "@/lib/db/accounts";
import { listPresets } from "@/lib/db/presets";
import { getProfilePrefs } from "@/lib/db/profile";
import { createClient } from "@/lib/db/server";
import { getMessages } from "@/lib/i18n";
import {
  parsePresetAccounts,
  presetAccountsInputSchema,
  type PresetAccountsInput,
} from "@/lib/presets/schemas";

/**
 * The first accounts, from bank presets (#74, optional step after the
 * welcome screen). Each choice is validated with the account form's rules;
 * all accounts are inserted in one statement, so it's all or nothing. The
 * form runs the same validation first and shows a mistake next to its
 * account, so here any failure is just "generic".
 */
export async function createPresetAccounts(
  input: PresetAccountsInput,
): Promise<ActionResult<never, "generic">> {
  const parsed = presetAccountsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };

  const [prefs, presets] = await Promise.all([getProfilePrefs(), listPresets()]);
  const accounts = parsePresetAccounts(
    presets,
    parsed.data.accounts,
    getMessages(prefs.locale).accounts.types,
    todayInTimeZone(new Date(), prefs.timezone),
  );
  if (!accounts.ok) return { ok: false, error: "generic" };

  const supabase = await createClient();
  // user_id comes from its default (auth.uid()); RLS checks it.
  const { error } = await supabase.from("accounts").insert(accounts.data.map(accountInsertRow));
  if (error) return { ok: false, error: "generic" };

  redirect("/");
}
