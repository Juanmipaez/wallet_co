import { convertMinor, type FxRates } from "./fx";
import { minor, sumMinor, type Minor } from "./money";

/** The `account_type` enum (SPEC §5.2). Keep in step with the migration. */
export const ACCOUNT_TYPES = [
  "cash",
  "savings",
  "checking",
  "wallet",
  "credit_card",
  "loan",
  "cdt",
  "investment",
  "other",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Accounts where the balance is normally money you owe. */
export function isDebtType(type: AccountType): boolean {
  return type === "credit_card" || type === "loan";
}

/**
 * The form asks "how much do you owe" for debts and "how much do you have"
 * otherwise, always as a positive number. The stored balance follows the sign
 * convention: money you owe is negative.
 */
export function openingBalanceFromInput(type: AccountType, typed: Minor): Minor {
  return isDebtType(type) ? minor(-typed) : typed;
}

/** Inverse of `openingBalanceFromInput`, to pre-fill the edit form. */
export function openingBalanceToInput(type: AccountType, balance: Minor): Minor {
  return isDebtType(type) ? minor(-balance) : balance;
}

export type AccountsTotal = {
  /** Sum of balances in the base currency, other currencies converted at `rates`. */
  total: Minor;
  /** Other currencies included in the total, with the date of the rate used (oldest first). */
  converted: { currency: string; rateDate: string }[];
  /** Currencies left out because there's no rate for them yet. */
  missing: string[];
};

/**
 * Net worth in the base currency (SPEC §7: at today's rate). Balances are
 * summed per currency first, exactly, so each currency is converted and
 * rounded once.
 */
export function accountsTotal(
  accounts: readonly { currency: string; balance: Minor }[],
  baseCurrency: string,
  rates: FxRates,
): AccountsTotal {
  const byCurrency = new Map<string, Minor>();
  for (const { currency, balance } of accounts) {
    byCurrency.set(currency, minor((byCurrency.get(currency) ?? 0n) + balance));
  }

  const parts: Minor[] = [];
  const converted: AccountsTotal["converted"] = [];
  const missing: string[] = [];
  for (const [currency, sum] of byCurrency) {
    const result = convertMinor(sum, currency, baseCurrency, rates);
    if (!result) {
      missing.push(currency);
      continue;
    }
    parts.push(result.amount);
    if (result.rateDate !== null) converted.push({ currency, rateDate: result.rateDate });
  }

  converted.sort((a, b) => a.rateDate.localeCompare(b.rateDate) || a.currency.localeCompare(b.currency));
  return { total: sumMinor(parts), converted, missing: missing.sort() };
}
