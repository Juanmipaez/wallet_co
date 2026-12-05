"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import {
  assignmentInputSchema,
  parseAssignedAmount,
  type AssignmentErrorKey,
  type AssignmentInput,
} from "@/lib/budget/schemas";
import {
  expectedIncomeAccountId,
  expectedIncomeErrorFromDb,
  parseExpectedIncomeForm,
  parseReceiveForm,
  type ExpectedIncomeErrorKey,
  type ExpectedIncomeFormData,
  type ExpectedIncomeFormInput,
  type ReceiveFormInput,
} from "@/lib/budget/expected-income-schemas";
import { receiveReturnPath } from "@/lib/budget/month-param";
import { dbBigint } from "@/lib/db/amounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { createClient } from "@/lib/db/server";
import { isMonth } from "@/lib/finance/budget";

/**
 * Sets the money assigned to an expense category in a month (#52, SPEC §9),
 * in the user's base currency. Blank or 0 removes the assignment.
 * set_budget_assignment creates the month row if needed, in one transaction.
 */
export async function setAssignment(input: AssignmentInput): Promise<ActionResult<null, AssignmentErrorKey>> {
  const parsed = assignmentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalidAmount" };
  const { month, categoryId, amount } = parsed.data;

  const { baseCurrency } = await getProfilePrefs();
  const value = parseAssignedAmount(amount, baseCurrency);
  if (value === null) return { ok: false, error: "invalidAmount" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_budget_assignment", {
    month,
    category_id: categoryId,
    amount_minor: dbBigint(value),
  });
  if (error) {
    // 23514: not one of the user's expense categories, or amount out of range.
    if (error.code === "23514") return { ok: false, error: "notFound" };
    return { ok: false, error: "generic" };
  }

  revalidatePath("/budget");
  return { ok: true, data: null };
}

type Client = Awaited<ReturnType<typeof createClient>>;

/** Where to go after saving expected income: the Budget month the user came from. */
function budgetPath(month: unknown): string {
  return typeof month === "string" && isMonth(month) ? `/budget?month=${month}` : "/budget";
}

/** The chosen account's currency (RLS: only the user's), null if none was chosen, or an error. */
async function accountCurrency(
  supabase: Client,
  input: unknown,
): Promise<{ ok: true; currency: string | null } | { ok: false; error: ExpectedIncomeErrorKey }> {
  const accountId = expectedIncomeAccountId(input);
  if (!accountId) return { ok: true, currency: null };
  const { data, error } = await supabase.from("accounts").select("currency").eq("id", accountId).maybeSingle();
  if (error) return { ok: false, error: "generic" };
  if (!data) return { ok: false, error: "accountNotFound" };
  return { ok: true, currency: data.currency };
}

function toExpectedRow(data: ExpectedIncomeFormData) {
  return {
    date: data.date,
    amount_minor: dbBigint(data.amount),
    currency: data.currency,
    account_id: data.accountId,
    category_id: data.categoryId,
    note: data.note,
  };
}

/** Adds an item of expected income (#54). user_id and status come from their defaults. */
export async function createExpectedIncome(
  input: ExpectedIncomeFormInput,
  month: string,
): Promise<ActionResult<null, ExpectedIncomeErrorKey>> {
  const supabase = await createClient();
  const account = await accountCurrency(supabase, input);
  if (!account.ok) return account;
  const parsed = parseExpectedIncomeForm(input, account.currency);
  if (!parsed.ok) return parsed;

  const { error } = await supabase.from("expected_income").insert(toExpectedRow(parsed.data));
  if (error) return { ok: false, error: expectedIncomeErrorFromDb(error.code) };

  revalidatePath("/budget");
  redirect(budgetPath(month));
}

/** Edits an item that's still expected; received and cancelled ones aren't edited. */
export async function updateExpectedIncome(
  id: string,
  input: ExpectedIncomeFormInput,
  month: string,
): Promise<ActionResult<null, ExpectedIncomeErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const account = await accountCurrency(supabase, input);
  if (!account.ok) return account;
  const parsed = parseExpectedIncomeForm(input, account.currency);
  if (!parsed.ok) return parsed;

  const { data, error } = await supabase
    .from("expected_income")
    .update(toExpectedRow(parsed.data))
    .eq("id", id)
    .eq("status", "expected")
    .select("id");
  if (error) return { ok: false, error: expectedIncomeErrorFromDb(error.code) };
  if (data.length === 0) return { ok: false, error: "notFound" };

  revalidatePath("/budget");
  redirect(budgetPath(month));
}

/**
 * Cancels an expected item, or restores a cancelled one. A received item
 * can't be cancelled: the database's received check rejects it.
 */
export async function setExpectedIncomeCancelled(
  id: string,
  cancelled: boolean,
): Promise<ActionResult<null, ExpectedIncomeErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expected_income")
    .update({ status: cancelled ? "cancelled" : "expected" })
    .eq("id", id)
    .eq("status", cancelled ? "expected" : "cancelled")
    .select("id");
  if (error) return { ok: false, error: expectedIncomeErrorFromDb(error.code) };
  if (data.length === 0) return { ok: false, error: "notFound" };

  revalidatePath("/budget");
  return { ok: true, data: null };
}

/**
 * "Mark received" (#54): records the income that arrived and links the item
 * to it, in one database transaction (receive_expected_income, ADR 0007).
 */
export async function receiveExpectedIncome(
  id: string,
  input: ReceiveFormInput,
  month: string,
  /** "home" when opened from Home (#61): saving goes back there. */
  from?: string,
): Promise<ActionResult<null, ExpectedIncomeErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const supabase = await createClient();
  const account = await accountCurrency(supabase, input);
  if (!account.ok) return account;
  if (account.currency === null) return { ok: false, error: "missingAccount" };
  const parsed = parseReceiveForm(input, account.currency);
  if (!parsed.ok) return parsed;

  const { error } = await supabase.rpc("receive_expected_income", {
    expected_income_id: id,
    account_id: parsed.data.accountId,
    date: parsed.data.date,
    amount_minor: dbBigint(parsed.data.amount),
    category_id: parsed.data.categoryId,
    // Omitted = null (the function's default).
    note: parsed.data.note ?? undefined,
  });
  if (error) return { ok: false, error: expectedIncomeErrorFromDb(error.code) };

  revalidatePath("/");
  revalidatePath("/budget");
  revalidatePath("/activity");
  redirect(receiveReturnPath(month, from));
}
