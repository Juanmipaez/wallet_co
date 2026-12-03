"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { dbBigint, dbNumeric } from "@/lib/db/amounts";
import { loadQuickAddData, type QuickAddData } from "@/lib/db/quick-add";
import { createClient } from "@/lib/db/server";
import {
  parseTransactionForm,
  parseTransferForm,
  safeReturnPath,
  transactionAccountId,
  transactionErrorFromDb,
  transferAccountIds,
  type TransactionErrorKey,
  type TransactionFormData,
  type TransactionFormInput,
  type TransferFormData,
  type TransferFormInput,
} from "@/lib/transactions/schemas";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Validates the form against the chosen account: the amount is parsed in that
 * account's currency, and a card expense needs its installments, so the
 * account is looked up first (RLS: only the user's).
 */
async function parseForAccount(
  supabase: Client,
  input: TransactionFormInput,
): Promise<{ ok: true; data: TransactionFormData } | { ok: false; error: TransactionErrorKey }> {
  const accountId = transactionAccountId(input);
  if (!accountId) return { ok: false, error: "accountNotFound" };
  const { data: account, error } = await supabase
    .from("accounts")
    .select("currency, type")
    .eq("id", accountId)
    .maybeSingle();
  if (error) return { ok: false, error: "generic" };
  if (!account) return { ok: false, error: "accountNotFound" };
  return parseTransactionForm(input, account.currency, account.type);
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

/**
 * Makes `names` the transaction's labels, creating any that don't exist yet
 * (#22). A second request after the row is saved: losing labels never changes
 * a balance, so this isn't worth a function that writes both (see ADR 0007).
 */
async function saveLabels(supabase: Client, transactionId: string, names: string[]) {
  const { data: found, error } = await supabase.rpc("set_transaction_labels", {
    transaction_id: transactionId,
    names,
  });
  return !error && found;
}

/**
 * create_card_purchase / update_card_purchase arguments: a card expense and its
 * installments are written together (#38, ADR 0007).
 */
function toCardPurchaseArgs(
  data: TransactionFormData,
  cardPurchase: NonNullable<TransactionFormData["cardPurchase"]>,
) {
  return {
    account_id: data.accountId,
    date: data.date,
    amount_minor: dbBigint(data.amount),
    category_id: data.categoryId,
    installments: cardPurchase.installments,
    is_international: cardPurchase.isInternational,
    // Omitted = null (the functions' default), which also clears a note on edit.
    note: data.note ?? undefined,
  };
}

/** Inserts the row (and a card expense's installments); returns the new id. */
async function insertRow(
  supabase: Client,
  data: TransactionFormData,
): Promise<{ id: string } | { error: TransactionErrorKey }> {
  if (data.cardPurchase) {
    const { data: id, error } = await supabase.rpc(
      "create_card_purchase",
      toCardPurchaseArgs(data, data.cardPurchase),
    );
    return error ? { error: transactionErrorFromDb(error.code) } : { id };
  }
  // user_id comes from its default (auth.uid()); RLS and transactions_guard check the rest.
  const { data: row, error } = await supabase
    .from("transactions")
    .insert(toRow(data))
    .select("id")
    .single();
  return error ? { error: transactionErrorFromDb(error.code) } : row;
}

/** Validates and inserts one transaction; shared by the full form and quick-add. */
async function insertTransaction(
  supabase: Client,
  input: TransactionFormInput,
): Promise<ActionResult<{ id: string }, TransactionErrorKey>> {
  const parsed = await parseForAccount(supabase, input);
  if (!parsed.ok) return parsed;

  const data = await insertRow(supabase, parsed.data);
  if ("error" in data) return { ok: false, error: data.error };

  if (parsed.data.labels.length > 0 && !(await saveLabels(supabase, data.id, parsed.data.labels))) {
    // Without its labels the user would have to find and fix it: undo instead, so they retry.
    await supabase.from("transactions").delete().eq("id", data.id);
    return { ok: false, error: "generic" };
  }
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

/**
 * Rewrites the row (and a card expense's installments). Anything that isn't a
 * card expense any more loses its installments in the database
 * (transactions_card_purchase trigger). False if there's no such row.
 */
async function updateRow(
  supabase: Client,
  id: string,
  data: TransactionFormData,
): Promise<boolean | { error: TransactionErrorKey }> {
  if (data.cardPurchase) {
    const { data: found, error } = await supabase.rpc("update_card_purchase", {
      transaction_id: id,
      ...toCardPurchaseArgs(data, data.cardPurchase),
    });
    return error ? { error: transactionErrorFromDb(error.code) } : found;
  }
  const { data: rows, error } = await supabase
    .from("transactions")
    .update(toRow(data))
    .eq("id", id)
    .select("id");
  return error ? { error: transactionErrorFromDb(error.code) } : rows.length > 0;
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
  const found = await updateRow(supabase, id, parsed.data);
  if (typeof found !== "boolean") return { ok: false, error: found.error };
  if (!found) return { ok: false, error: "notFound" };
  // The row is saved; on failure the form stays open and saving again is safe.
  if (!(await saveLabels(supabase, id, parsed.data.labels))) return { ok: false, error: "generic" };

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

// ---------------------------------------------------------------------------
// Transfers (#21). Both legs are written together by the create_transfer /
// update_transfer database functions and deleted together by group id, so a
// transfer is never half-saved (SPEC §5.2, ADR 0007).
// ---------------------------------------------------------------------------

/** Validates the transfer form against both accounts' currencies (RLS: only the user's). */
async function parseForTransfer(
  supabase: Client,
  input: TransferFormInput,
): Promise<{ ok: true; data: TransferFormData } | { ok: false; error: TransactionErrorKey }> {
  const ids = transferAccountIds(input);
  // Without both ids the parser reports which one is missing.
  if (!ids) return parseTransferForm(input, { from: "", to: "" });
  const { data: accounts, error } = await supabase
    .from("accounts")
    .select("id, currency")
    .in("id", [ids.fromAccountId, ids.toAccountId]);
  if (error) return { ok: false, error: "generic" };
  const from = accounts.find((account) => account.id === ids.fromAccountId);
  const to = accounts.find((account) => account.id === ids.toAccountId);
  if (!from) return { ok: false, error: "accountNotFound" };
  if (!to) return { ok: false, error: "missingToAccount" };
  return parseTransferForm(input, { from: from.currency, to: to.currency });
}

function toTransferArgs(data: TransferFormData) {
  return {
    from_account_id: data.fromAccountId,
    to_account_id: data.toAccountId,
    amount_out_minor: dbBigint(data.amountOut),
    amount_in_minor: dbBigint(data.amountIn),
    // Exact decimal string, never a float. Null for a same-currency transfer:
    // the generated types don't allow null for function args, but PostgREST does.
    fx_rate: data.fxRate === null ? (null as unknown as number) : dbNumeric(data.fxRate),
    date: data.date,
    // Omitted = null (the functions' default), which also clears a note on edit.
    note: data.note ?? undefined,
  };
}

/** Validates and saves both legs; shared by the full form and quick-add. */
async function insertTransfer(
  supabase: Client,
  input: TransferFormInput,
): Promise<ActionResult<{ groupId: string }, TransactionErrorKey>> {
  const parsed = await parseForTransfer(supabase, input);
  if (!parsed.ok) return parsed;
  const { data, error } = await supabase.rpc("create_transfer", toTransferArgs(parsed.data));
  if (error) return { ok: false, error: "generic" };
  return { ok: true, data: { groupId: data } };
}

export async function createTransfer(
  input: TransferFormInput,
  returnTo: string,
): Promise<ActionResult<never, TransactionErrorKey>> {
  const result = await insertTransfer(await createClient(), input);
  if (!result.ok) return result;

  redirect(safeReturnPath(returnTo));
}

/** Quick-add save for a transfer. No redirect: Undo needs the group id. */
export async function quickAddTransfer(
  input: TransferFormInput,
): Promise<ActionResult<{ groupId: string }, TransactionErrorKey>> {
  return insertTransfer(await createClient(), input);
}

export async function updateTransfer(
  groupId: string,
  input: TransferFormInput,
  returnTo: string,
): Promise<ActionResult<never, TransactionErrorKey>> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const parsed = await parseForTransfer(supabase, input);
  if (!parsed.ok) return parsed;

  const { data: found, error } = await supabase.rpc("update_transfer", {
    transfer_group_id: groupId,
    ...toTransferArgs(parsed.data),
  });
  if (error) return { ok: false, error: "generic" };
  if (!found) return { ok: false, error: "notFound" };

  redirect(safeReturnPath(returnTo));
}

/** Deletes both legs in one statement. Also quick-add's Undo for a transfer. */
export async function undoTransfer(
  groupId: string,
): Promise<ActionResult<null, TransactionErrorKey>> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("transfer_group_id", groupId)
    .select("id");
  if (error) return { ok: false, error: "generic" };
  if (data.length === 0) return { ok: false, error: "notFound" };
  return { ok: true, data: null };
}

export async function deleteTransfer(
  groupId: string,
  returnTo: string,
): Promise<ActionResult<never, TransactionErrorKey>> {
  const result = await undoTransfer(groupId);
  if (!result.ok) return result;

  redirect(safeReturnPath(returnTo));
}
