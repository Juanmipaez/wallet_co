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
  /** Sum of balances already in the base currency. */
  total: Minor;
  /** Currencies left out of the total because there's no FX conversion yet (#23). */
  otherCurrencies: string[];
};

export function accountsTotal(
  accounts: readonly { currency: string; balance: Minor }[],
  baseCurrency: string,
): AccountsTotal {
  const inBase = accounts.filter((account) => account.currency === baseCurrency);
  const others = new Set(
    accounts
      .filter((account) => account.currency !== baseCurrency)
      .map((account) => account.currency),
  );
  return {
    total: sumMinor(inBase.map((account) => account.balance)),
    otherCurrencies: [...others].sort(),
  };
}
