"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { dbBigint } from "@/lib/db/amounts";
import { loadQuickAddData, type QuickAddData } from "@/lib/db/quick-add";
import { createClient } from "@/lib/db/server";
import {
  parseTransactionForm,
  safeReturnPath,
  transactionAccountId,
  transactionErrorFromDb,
  type TransactionErrorKey,
  type TransactionFormData,
  type TransactionFormInput,
} from "@/lib/transactions/schemas";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Validates the form against the chosen account: the amount is parsed in that
 * account's currency, so the account is looked up first (RLS: only the user's).
 */
async function parseForAccount(
  supabase: Client,
  input: TransactionFormInput,
): Promise<{ ok: true; data: TransactionFormData } | { ok: false; error: TransactionErrorKey }> {
  const accountId = transactionAccountId(input);
  if (!accountId) return { ok: false, error: "accountNotFound" };
  const { data: account, error } = await supabase
    .from("accounts")
    .select("currency")
    .eq("id", accountId)
    .maybeSingle();
  if (error) return { ok: false, error: "generic" };
  if (!account) return { ok: false, error: "accountNotFound" };
  return parseTransactionForm(input, account.currency);
}

function toRow(data: TransactionFormData) {
  return {
    account_id: data.accountId,
    date: data.date,
    amount_minor: dbBigint(data.amount),
    kind: data.kind,
    category_id: data.categoryId,
    note: data.note,
  };
}

/** Validates and inserts one transaction; shared by the full form and quick-add. */
async function insertTransaction(
  supabase: Client,
  input: TransactionFormInput,
): Promise<ActionResult<{ id: string }, TransactionErrorKey>> {
  const parsed = await parseForAccount(supabase, input);
  if (!parsed.ok) return parsed;

  // user_id comes from its default (auth.uid()); RLS and transactions_guard check the rest.
  const { data, error } = await supabase
    .from("transactions")
    .insert(toRow(parsed.data))
    .select("id")
    .single();
  if (error) return { ok: false, error: transactionErrorFromDb(error.code) };
  return { ok: true, data };
}

export async function createTransaction(
  input: TransactionFormInput,
  returnTo: string,
): Promise<ActionResult<never, TransactionErrorKey>> {
  const result = await insertTransaction(await createClient(), input);
  if (!result.ok) return result;

  redirect(safeReturnPath(returnTo));
}

/**
 * Quick-add save (SPEC §8.1). No redirect: the sheet closes, the page refreshes
 * and the toast's Undo needs the new id.
 */
export async function quickAddTransaction(
  input: TransactionFormInput,
): Promise<ActionResult<{ id: string }, TransactionErrorKey>> {
  return insertTransaction(await createClient(), input);
}

/** Quick-add Undo: deletes the transaction just saved. No redirect. */
export async function undoTransaction(
  id: string,
): Promise<ActionResult<null, TransactionErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("transactions").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "generic" };
  if (data.length === 0) return { ok: false, error: "notFound" };
  return { ok: true, data: null };
}

/** Everything the quick-add sheet needs, loaded when it opens (not by the layout). */
export async function getQuickAddData(): Promise<ActionResult<QuickAddData>> {
  try {
    return { ok: true, data: await loadQuickAddData() };
  } catch {
    return { ok: false, error: "generic" };
  }
}

export async function updateTransaction(
  id: string,
  input: TransactionFormInput,
  returnTo: string,
): Promise<ActionResult<never, TransactionErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const parsed = await parseForAccount(supabase, input);
  if (!parsed.ok) return parsed;

  // RLS skips engine rows, so editing one comes back as "not found".
  const { data, error } = await supabase
    .from("transactions")
    .update(toRow(parsed.data))
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: transactionErrorFromDb(error.code) };
  if (data.length === 0) return { ok: false, error: "notFound" };

  redirect(safeReturnPath(returnTo));
}

export async function deleteTransaction(
  id: string,
  returnTo: string,
): Promise<ActionResult<never, TransactionErrorKey>> {
  const result = await undoTransaction(id);
  if (!result.ok) return result;

  redirect(safeReturnPath(returnTo));
}
