import { z } from "zod";

import { isMonth } from "@/lib/finance/budget";
import { parseAmount, type Minor } from "@/lib/finance/money";

export type AssignmentErrorKey = "invalidAmount" | "notFound" | "generic";

export const assignmentInputSchema = z.object({
  month: z.string().refine(isMonth),
  categoryId: z.uuid(),
  amount: z.string().max(40),
});

export type AssignmentInput = z.input<typeof assignmentInputSchema>;

/** An assigned amount as typed: blank means 0 (nothing assigned). Null if it isn't an amount. */
export function parseAssignedAmount(text: string, currency: string): Minor | null {
  const trimmed = text.trim();
  return parseAmount(trimmed === "" ? "0" : trimmed, currency);
}
