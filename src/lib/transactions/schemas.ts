import { z } from "zod";

import { isIsoDate } from "@/lib/dates";
import { evaluateAmount } from "@/lib/finance/calc";
import type { Minor } from "@/lib/finance/money";
import { ENTRY_KINDS, signedAmount, type EntryKind } from "@/lib/finance/transactions";
import type { Messages } from "@/lib/i18n";

export const NOTE_MAX_LENGTH = 200;

export type TransactionErrorKey = keyof Messages["transactions"]["form"]["errors"];

const transactionFormSchema = z.object({
  kind: z.enum(ENTRY_KINDS),
  amount: z.string(),
  accountId: z.uuid(),
  /** "" = not chosen yet. */
  categoryId: z.union([z.literal(""), z.uuid()]),
  date: z.string(),
  note: z.string().trim().max(NOTE_MAX_LENGTH),
});

export type TransactionFormInput = z.input<typeof transactionFormSchema>;

export type TransactionFormData = {
  kind: EntryKind;
  /** Signed: negative for expenses. Minor units of the account's currency. */
  amount: Minor;
  accountId: string;
  categoryId: string;
  date: string;
  note: string | null;
};

/** The account id from raw form input, so the action can look up its currency first. */
export function transactionAccountId(input: unknown): string | null {
  const parsed = z.object({ accountId: z.uuid() }).safeParse(input);
  return parsed.success ? parsed.data.accountId : null;
}

/**
 * Validates the transaction form (full form and quick-add). The amount is typed
 * positive in the account's currency, as a number (25k, 1,5m) or a pad
 * expression (25k+3.500×2); the kind gives it its sign.
 */
export function parseTransactionForm(
  input: unknown,
  currency: string,
): { ok: true; data: TransactionFormData } | { ok: false; error: TransactionErrorKey } {
  const parsed = transactionFormSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "note") return { ok: false, error: "noteTooLong" };
    if (field === "accountId") return { ok: false, error: "accountNotFound" };
    if (field === "categoryId") return { ok: false, error: "missingCategory" };
    return { ok: false, error: "generic" };
  }
  const { kind, amount, accountId, categoryId, date, note } = parsed.data;

  // A plain amount or a pad expression ("25k+3.500×2"); always positive.
  const magnitude = evaluateAmount(amount, currency);
  if (magnitude === null) return { ok: false, error: "invalidAmount" };
  if (categoryId === "") return { ok: false, error: "missingCategory" };
  if (!isIsoDate(date)) return { ok: false, error: "invalidDate" };

  return {
    ok: true,
    data: {
      kind,
      amount: signedAmount(kind, magnitude),
      accountId,
      categoryId,
      date,
      note: note === "" ? null : note,
    },
  };
}

/** Maps a Postgres error code from a transaction write to a form error. */
export function transactionErrorFromDb(code: string | undefined): TransactionErrorKey {
  // transactions_guard: the category doesn't exist, isn't theirs or has the wrong kind.
  if (code === "23514") return "categoryMismatch";
  return "generic";
}

const RETURN_PATH = /^\/(activity|accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** Where to go after saving: the Activity tab or an account's page. Anything else → Activity. */
export function safeReturnPath(value: unknown): string {
  return typeof value === "string" && RETURN_PATH.test(value) ? value : "/activity";
}
