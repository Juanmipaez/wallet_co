"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import {
  assignmentInputSchema,
  parseAssignedAmount,
  type AssignmentErrorKey,
  type AssignmentInput,
} from "@/lib/budget/schemas";
import { dbBigint } from "@/lib/db/amounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { createClient } from "@/lib/db/server";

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
