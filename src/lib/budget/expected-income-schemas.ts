import { z } from "zod";

import { SUPPORTED_CURRENCIES } from "@/config/app";
import { isIsoDate } from "@/lib/dates";
import { parseAmount, type Minor } from "@/lib/finance/money";
import type { Messages } from "@/lib/i18n";

export const EXPECTED_NOTE_MAX_LENGTH = 200;

export type ExpectedIncomeErrorKey = keyof Messages["budget"]["expected"]["errors"];

type ParseResult<T> = { ok: true; data: T } | { ok: false; error: ExpectedIncomeErrorKey };

const optionalId = z.union([z.literal(""), z.uuid()]);

const expectedIncomeFormSchema = z.object({
  amount: z.string().max(40),
  /** Used when there's no account; with one, the account's currency wins. */
  currency: z.enum(SUPPORTED_CURRENCIES),
  /** "" = no account yet. */
  accountId: optionalId,
  /** "" = no category yet. */
  categoryId: optionalId,
  date: z.string(),
  note: z.string().trim().max(EXPECTED_NOTE_MAX_LENGTH),
});

export type ExpectedIncomeFormInput = z.input<typeof expectedIncomeFormSchema>;

export type ExpectedIncomeFormData = {
  /** Positive, minor units of `currency`. */
  amount: Minor;
  currency: string;
  accountId: string | null;
  categoryId: string | null;
  date: string;
  note: string | null;
};

function firstIssueError(error: z.ZodError): ExpectedIncomeErrorKey {
  const field = error.issues[0]?.path[0];
  if (field === "note") return "noteTooLong";
  if (field === "accountId") return "accountNotFound";
  if (field === "categoryId") return "categoryMismatch";
  if (field === "date") return "invalidDate";
  if (field === "amount" || field === "currency") return "invalidAmount";
  return "generic";
}

/** A positive amount as typed, or null. */
function positiveAmount(text: string, currency: string): Minor | null {
  const value = parseAmount(text.trim(), currency);
  return value !== null && value > 0n ? value : null;
}

/** The account id from raw form input, so the action can look up its currency first. */
export function expectedIncomeAccountId(input: unknown): string | null {
  const parsed = z.object({ accountId: z.uuid() }).safeParse(input);
  return parsed.success ? parsed.data.accountId : null;
}

/**
 * Validates the add/edit form (#54). `accountCurrency` is the chosen account's
 * currency (null without an account): the amount is in it, so an item expected
 * into an account always matches it.
 */
export function parseExpectedIncomeForm(
  input: unknown,
  accountCurrency: string | null,
): ParseResult<ExpectedIncomeFormData> {
  const parsed = expectedIncomeFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueError(parsed.error) };
  const { amount, accountId, categoryId, date, note } = parsed.data;
  const currency = accountId !== "" && accountCurrency ? accountCurrency : parsed.data.currency;

  const value = positiveAmount(amount, currency);
  if (value === null) return { ok: false, error: "invalidAmount" };
  if (!isIsoDate(date)) return { ok: false, error: "invalidDate" };

  return {
    ok: true,
    data: {
      amount: value,
      currency,
      accountId: accountId === "" ? null : accountId,
      categoryId: categoryId === "" ? null : categoryId,
      date,
      note: note === "" ? null : note,
    },
  };
}

const receiveFormSchema = z.object({
  /** "" = not chosen yet: an income always goes into an account. */
  accountId: optionalId,
  amount: z.string().max(40),
  /** "" = not chosen yet: income needs a category, as in the transaction form. */
  categoryId: optionalId,
  date: z.string(),
  note: z.string().trim().max(EXPECTED_NOTE_MAX_LENGTH),
});

export type ReceiveFormInput = z.input<typeof receiveFormSchema>;

export type ReceiveFormData = {
  accountId: string;
  /** What arrived: positive, minor units of the account's currency. */
  amount: Minor;
  categoryId: string;
  date: string;
  note: string | null;
};

/** Validates "Mark received" (#54). The amount is in `accountCurrency`. */
export function parseReceiveForm(input: unknown, accountCurrency: string): ParseResult<ReceiveFormData> {
  const parsed = receiveFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueError(parsed.error) };
  const { accountId, amount, categoryId, date, note } = parsed.data;

  if (accountId === "") return { ok: false, error: "missingAccount" };
  const value = positiveAmount(amount, accountCurrency);
  if (value === null) return { ok: false, error: "invalidAmount" };
  if (categoryId === "") return { ok: false, error: "missingCategory" };
  if (!isIsoDate(date)) return { ok: false, error: "invalidDate" };

  return {
    ok: true,
    data: { accountId, amount: value, categoryId, date, note: note === "" ? null : note },
  };
}

/** Maps a database error from saving expected income to a form error. */
export function expectedIncomeErrorFromDb(code: string | undefined): ExpectedIncomeErrorKey {
  // receive_expected_income: the item is gone or no longer expected.
  if (code === "P0002") return "notFound";
  // The guards: an account, category or transaction that isn't the user's or doesn't fit.
  if (code === "23514") return "categoryMismatch";
  return "generic";
}
