import { z } from "zod";

import { isIsoDate } from "@/lib/dates";
import type { AccountType } from "@/lib/finance/accounts";
import { evaluateAmount } from "@/lib/finance/calc";
import { MAX_INSTALLMENTS } from "@/lib/finance/engine-settings";
import { impliedRate } from "@/lib/finance/fx";
import type { Minor } from "@/lib/finance/money";
import { ENTRY_KINDS, signedAmount, type EntryKind } from "@/lib/finance/transactions";
import type { Messages } from "@/lib/i18n";
import { normalizeLabelNames } from "@/lib/labels/schemas";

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
  /** Label names, existing or new (#22). Omitted = none. */
  labels: z.array(z.string()).max(50).default([]),
  /**
   * Card expenses only (#38): required then, ignored otherwise. The form sends
   * the card's default unless the user changed it.
   */
  installments: z.int().min(1).max(MAX_INSTALLMENTS).optional(),
  isInternational: z.boolean().default(false),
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
  /** Trimmed, without repeats ignoring case; set with set_transaction_labels. */
  labels: string[];
  /**
   * Set for an expense on a credit card (#38), saved with it in card_purchases;
   * null for anything else.
   */
  cardPurchase: { installments: number; isInternational: boolean } | null;
};

/** The account id from raw form input, so the action can look up its currency first. */
export function transactionAccountId(input: unknown): string | null {
  const parsed = z.object({ accountId: z.uuid() }).safeParse(input);
  return parsed.success ? parsed.data.accountId : null;
}

/**
 * Validates the transaction form (full form and quick-add). The amount is typed
 * positive in the account's currency, as a number (25k, 1,5m) or a pad
 * expression (25k+3.500×2); the kind gives it its sign. An expense on a credit
 * card also needs its installments.
 */
export function parseTransactionForm(
  input: unknown,
  currency: string,
  accountType: AccountType,
): { ok: true; data: TransactionFormData } | { ok: false; error: TransactionErrorKey } {
  const parsed = transactionFormSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "note") return { ok: false, error: "noteTooLong" };
    if (field === "accountId") return { ok: false, error: "accountNotFound" };
    if (field === "categoryId") return { ok: false, error: "missingCategory" };
    if (field === "labels") return { ok: false, error: "tooManyLabels" };
    if (field === "installments") return { ok: false, error: "invalidInstallments" };
    return { ok: false, error: "generic" };
  }
  const { kind, amount, accountId, categoryId, date, note, installments, isInternational } =
    parsed.data;

  // A plain amount or a pad expression ("25k+3.500×2"); always positive.
  const magnitude = evaluateAmount(amount, currency);
  if (magnitude === null) return { ok: false, error: "invalidAmount" };
  if (categoryId === "") return { ok: false, error: "missingCategory" };
  if (!isIsoDate(date)) return { ok: false, error: "invalidDate" };
  const labels = normalizeLabelNames(parsed.data.labels);
  if (!labels.ok) return labels;
  const isCardPurchase = kind === "expense" && accountType === "credit_card";
  if (isCardPurchase && installments === undefined) {
    return { ok: false, error: "invalidInstallments" };
  }

  return {
    ok: true,
    data: {
      kind,
      amount: signedAmount(kind, magnitude),
      accountId,
      categoryId,
      date,
      note: note === "" ? null : note,
      labels: labels.names,
      cardPurchase:
        isCardPurchase && installments !== undefined ? { installments, isInternational } : null,
    },
  };
}

const transferFormSchema = z.object({
  amount: z.string(),
  fromAccountId: z.uuid(),
  /** "" = not chosen yet. */
  toAccountId: z.union([z.literal(""), z.uuid()]),
  /** Cross-currency only: what the "to" account received, in its currency (#23). */
  receivedAmount: z.string().trim().default(""),
  date: z.string(),
  note: z.string().trim().max(NOTE_MAX_LENGTH),
});

export type TransferFormInput = z.input<typeof transferFormSchema>;

export type TransferFormData = {
  /** Positive: what leaves the "from" account, in its currency's minor units. */
  amountOut: Minor;
  /** Positive: what enters the "to" account, in its currency's minor units. */
  amountIn: Minor;
  /**
   * Cross-currency only: the implied rate as an exact decimal string with 10
   * decimals ("to" units per 1 "from" unit, SPEC §7). Null for one currency.
   */
  fxRate: string | null;
  fromAccountId: string;
  toAccountId: string;
  date: string;
  note: string | null;
};

/** Both account ids from raw input, so the action can look up their currencies first. */
export function transferAccountIds(
  input: unknown,
): { fromAccountId: string; toAccountId: string } | null {
  const parsed = z.object({ fromAccountId: z.uuid(), toAccountId: z.uuid() }).safeParse(input);
  return parsed.success ? parsed.data : null;
}

/**
 * Validates the transfer form (full form and quick-add). The amount is typed
 * positive, as a number or a pad expression, in the "from" account's currency.
 * Between currencies (#23) the received amount is required too, in the "to"
 * account's currency, and the implied rate comes from the two amounts.
 */
export function parseTransferForm(
  input: unknown,
  currencies: { from: string; to: string },
): { ok: true; data: TransferFormData } | { ok: false; error: TransactionErrorKey } {
  const parsed = transferFormSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "note") return { ok: false, error: "noteTooLong" };
    if (field === "fromAccountId") return { ok: false, error: "accountNotFound" };
    if (field === "toAccountId") return { ok: false, error: "missingToAccount" };
    return { ok: false, error: "generic" };
  }
  const { amount, receivedAmount, fromAccountId, toAccountId, date, note } = parsed.data;

  if (toAccountId === "") return { ok: false, error: "missingToAccount" };
  if (toAccountId === fromAccountId) return { ok: false, error: "sameAccount" };
  const amountOut = evaluateAmount(amount, currencies.from);
  if (amountOut === null) return { ok: false, error: "invalidAmount" };

  let amountIn = amountOut;
  let fxRate: string | null = null;
  if (currencies.from !== currencies.to) {
    if (receivedAmount === "") return { ok: false, error: "missingReceivedAmount" };
    const received = evaluateAmount(receivedAmount, currencies.to);
    if (received === null) return { ok: false, error: "invalidReceivedAmount" };
    const rate = impliedRate(amountOut, currencies.from, received, currencies.to);
    if (rate === null) return { ok: false, error: "invalidReceivedAmount" };
    amountIn = received;
    fxRate = rate.toFixed(10);
  }

  if (!isIsoDate(date)) return { ok: false, error: "invalidDate" };

  return {
    ok: true,
    data: {
      amountOut,
      amountIn,
      fxRate,
      fromAccountId,
      toAccountId,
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

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const RETURN_PATH = new RegExp(`^/(activity(\\?label=${UUID})?|accounts/${UUID})?$`);

/**
 * Where to go after saving: Home (#57), the Activity tab (filtered by a label
 * or not) or an account's page. Anything else → Activity.
 */
export function safeReturnPath(value: unknown): string {
  return typeof value === "string" && RETURN_PATH.test(value) ? value : "/activity";
}
