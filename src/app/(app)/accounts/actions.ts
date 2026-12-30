"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { reconcileReturnPath } from "@/lib/accounts/reconcile-due";
import type { ActionResult } from "@/lib/action-result";
import {
  parseAccountForm,
  parseRateForm,
  parseReconcileAmount,
  type AccountErrorKey,
  type AccountFormInput,
  type RateErrorKey,
  type RateFormInput,
  type ReconcileErrorKey,
} from "@/lib/accounts/schemas";
import { accountInsertRow } from "@/lib/db/accounts";
import { dbBigint, dbNumeric } from "@/lib/db/amounts";
import { createClient } from "@/lib/db/server";
import { ACCOUNT_TYPES } from "@/lib/finance/accounts";
import { reconciledBalance } from "@/lib/finance/reconcile";

const ACCOUNTS_PATH = "/accounts";

export async function createAccount(
  input: AccountFormInput,
): Promise<ActionResult<never, AccountErrorKey>> {
  const parsed = parseAccountForm(input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  // user_id comes from its default (auth.uid()); RLS checks it. An unknown
  // preset code fails the foreign key (23503): a generic error.
  const { error } = await supabase.from("accounts").insert(accountInsertRow(parsed.data));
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
  const { name, type, currency, openingBalance, openingDate, color, engineSettings, gmfExempt } =
    parsed.data;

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
      // Only the chosen type's settings: changing the type resets them.
      engine_settings: engineSettings,
      // Changing the flag applies from then on; existing fees stay (SPEC §6.4).
      gmf_exempt: gmfExempt,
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

/**
 * Adds a rate to an account's history from a date on (SPEC §5.2). A rate
 * already on that date is replaced: a rate change is a new row, never an edit.
 */
export async function saveAccountRate(
  accountId: string,
  input: RateFormInput,
): Promise<ActionResult<null, RateErrorKey>> {
  if (!z.uuid().safeParse(accountId).success) return { ok: false, error: "notFound" };
  const parsed = parseRateForm(input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.from("account_rates").upsert(
    {
      account_id: accountId,
      rate_ea: dbNumeric(parsed.data.rateEa),
      effective_from: parsed.data.effectiveFrom,
    },
    { onConflict: "account_id,effective_from" },
  );
  // 23514: account_rates_guard, the account isn't the user's (or doesn't exist).
  if (error) return { ok: false, error: error.code === "23514" ? "notFound" : "generic" };

  revalidatePath(`${ACCOUNTS_PATH}/${accountId}`);
  return { ok: true, data: null };
}

export async function deleteAccountRate(
  accountId: string,
  rateId: string,
): Promise<ActionResult<null, RateErrorKey>> {
  if (!z.uuid().safeParse(accountId).success || !z.uuid().safeParse(rateId).success) {
    return { ok: false, error: "notFound" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("account_rates")
    .delete()
    .eq("id", rateId)
    .eq("account_id", accountId);
  if (error) return { ok: false, error: "generic" };

  revalidatePath(`${ACCOUNTS_PATH}/${accountId}`);
  return { ok: true, data: null };
}

const reconcileInputSchema = z.object({ amount: z.string().max(40) });

/**
 * Reconcile (#41, SPEC §3.1): the user typed the real bank balance ("how much
 * you have", or "how much you owe" on cards and loans). reconcile_account posts
 * the difference as an adjustment and sets the last-reconciled date, in one
 * database transaction; a difference of 0 only sets the date.
 */
export async function reconcileAccount(
  accountId: string,
  input: z.input<typeof reconcileInputSchema>,
  /** "home" when opened from Home (#63): saving goes back there. */
  from?: string,
): Promise<ActionResult<never, ReconcileErrorKey>> {
  if (!z.uuid().safeParse(accountId).success) return { ok: false, error: "notFound" };
  const parsed = reconcileInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalidAmount" };

  const supabase = await createClient();
  const { data: account, error: readError } = await supabase
    .from("accounts")
    .select("type, currency")
    .eq("id", accountId)
    .maybeSingle();
  if (readError) return { ok: false, error: "generic" };
  if (!account) return { ok: false, error: "notFound" };

  const type = z.enum(ACCOUNT_TYPES).parse(account.type);
  const typed = parseReconcileAmount(parsed.data.amount, account.currency);
  if (typed === null) return { ok: false, error: "invalidAmount" };

  const { error } = await supabase.rpc("reconcile_account", {
    account_id: accountId,
    balance_minor: dbBigint(reconciledBalance(type, typed)),
  });
  if (error) {
    // P0002: not the user's account; 23514: archived (reconcile_account).
    if (error.code === "P0002") return { ok: false, error: "notFound" };
    if (error.code === "23514") return { ok: false, error: "archived" };
    return { ok: false, error: "generic" };
  }

  revalidatePath("/");
  redirect(reconcileReturnPath(accountId, from));
}

/**
 * Dismisses the interest-leak alert of one card purchase (#75, SPEC §6.3).
 * RLS: only the user's own purchases; another's (or a missing one) is notFound.
 */
export async function dismissLeakAlert(
  accountId: string,
  transactionId: string,
): Promise<ActionResult<null, "notFound" | "generic">> {
  if (!z.uuid().safeParse(accountId).success || !z.uuid().safeParse(transactionId).success) {
    return { ok: false, error: "notFound" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("card_purchases")
    .update({ leak_dismissed_at: new Date().toISOString() })
    .eq("transaction_id", transactionId)
    .select("transaction_id");
  if (error) return { ok: false, error: "generic" };
  if (data.length === 0) return { ok: false, error: "notFound" };

  revalidatePath(`${ACCOUNTS_PATH}/${accountId}`);
  return { ok: true, data: null };
}
