"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import {
  parseAccountForm,
  type AccountErrorKey,
  type AccountFormInput,
} from "@/lib/accounts/schemas";
import { dbBigint } from "@/lib/db/amounts";
import { createClient } from "@/lib/db/server";

const ACCOUNTS_PATH = "/accounts";

export async function createAccount(
  input: AccountFormInput,
): Promise<ActionResult<never, AccountErrorKey>> {
  const parsed = parseAccountForm(input);
  if (!parsed.ok) return parsed;
  const { name, type, currency, openingBalance, openingDate, color } = parsed.data;

  const supabase = await createClient();
  // user_id comes from its default (auth.uid()); RLS checks it.
  const { error } = await supabase.from("accounts").insert({
    name,
    type,
    currency,
    color,
    opening_balance_minor: dbBigint(openingBalance),
    opening_date: openingDate,
  });
  if (error) return { ok: false, error: "generic" };

  redirect(ACCOUNTS_PATH);
}

export async function updateAccount(
  id: string,
  input: AccountFormInput,
): Promise<ActionResult<never, AccountErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const parsed = parseAccountForm(input);
  if (!parsed.ok) return parsed;
  const { name, type, currency, openingBalance, openingDate, color } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .update({
      name,
      type,
      currency,
      color,
      opening_balance_minor: dbBigint(openingBalance),
      opening_date: openingDate,
    })
    .eq("id", id)
    .select("id");
  // 23514: accounts_guard, the currency can't change once there are transactions.
  if (error) return { ok: false, error: error.code === "23514" ? "currencyLocked" : "generic" };
  if (data.length === 0) return { ok: false, error: "notFound" };

  redirect(`${ACCOUNTS_PATH}/${id}`);
}

/** Archive hides an account from the list and the total; nothing is deleted. */
export async function setAccountArchived(
  id: string,
  archived: boolean,
): Promise<ActionResult<never, AccountErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: "generic" };
  if (data.length === 0) return { ok: false, error: "notFound" };

  redirect(ACCOUNTS_PATH);
}
