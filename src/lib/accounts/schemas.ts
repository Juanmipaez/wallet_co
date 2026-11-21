import { z } from "zod";

import { SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import { isIsoDate } from "@/lib/dates";
import {
  ACCOUNT_TYPES,
  openingBalanceFromInput,
  type AccountType,
} from "@/lib/finance/accounts";
import { minor, parseAmount, type Minor } from "@/lib/finance/money";
import type { Messages } from "@/lib/i18n";

/** Swatches offered in the account form. */
export const ACCOUNT_COLORS = [
  "#2563eb", // blue
  "#16a34a", // green
  "#9333ea", // purple
  "#dc2626", // red
  "#ea580c", // orange
  "#0891b2", // cyan
] as const;

export const ACCOUNT_NAME_MAX_LENGTH = 60;

export type AccountErrorKey = keyof Messages["accounts"]["form"]["errors"];

const accountFormSchema = z.object({
  name: z.string().trim().min(1).max(ACCOUNT_NAME_MAX_LENGTH),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.enum(SUPPORTED_CURRENCIES),
  amount: z.string(),
  openingDate: z.string(),
  color: z.enum(ACCOUNT_COLORS),
});

export type AccountFormInput = z.input<typeof accountFormSchema>;

export type AccountFormData = {
  name: string;
  type: AccountType;
  currency: Currency;
  /** Signed: negative for debts (cards, loans). */
  openingBalance: Minor;
  openingDate: string;
  color: (typeof ACCOUNT_COLORS)[number];
};

/** Validates the account form and turns the typed amount into a signed balance. */
export function parseAccountForm(
  input: unknown,
): { ok: true; data: AccountFormData } | { ok: false; error: AccountErrorKey } {
  const parsed = accountFormSchema.safeParse(input);
  if (!parsed.success) {
    const nameFailed = parsed.error.issues.some((issue) => issue.path[0] === "name");
    return { ok: false, error: nameFailed ? "invalidName" : "generic" };
  }
  const { name, type, currency, amount, openingDate, color } = parsed.data;

  // A leading "-" is allowed here (unlike quick-add): an overdrawn account, or a
  // card the bank owes you money on, starts on the "wrong" side of zero.
  const trimmed = amount.trim();
  const negative = trimmed.startsWith("-");
  const magnitude =
    trimmed === "" ? minor(0n) : parseAmount(negative ? trimmed.slice(1) : trimmed, currency);
  if (magnitude === null) return { ok: false, error: "invalidAmount" };
  const typed = negative ? minor(-magnitude) : magnitude;
  if (!isIsoDate(openingDate)) return { ok: false, error: "invalidDate" };

  return {
    ok: true,
    data: {
      name,
      type,
      currency,
      openingBalance: openingBalanceFromInput(type, typed),
      openingDate,
      color,
    },
  };
}
