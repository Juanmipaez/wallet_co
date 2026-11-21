import { describe, expect, it } from "vitest";

import {
  ACCOUNT_TYPES,
  accountsTotal,
  isDebtType,
  openingBalanceFromInput,
  openingBalanceToInput,
} from "@/lib/finance/accounts";
import { minor } from "@/lib/finance/money";

describe("ACCOUNT_TYPES", () => {
  it("matches the account_type enum in SPEC §5.2", () => {
    expect(ACCOUNT_TYPES).toEqual([
      "cash",
      "savings",
      "checking",
      "wallet",
      "credit_card",
      "loan",
      "cdt",
      "investment",
      "other",
    ]);
  });
});

describe("isDebtType", () => {
  it("is true only for credit cards and loans", () => {
    expect(ACCOUNT_TYPES.filter(isDebtType)).toEqual(["credit_card", "loan"]);
  });
});

describe("openingBalanceFromInput", () => {
  it("stores what you owe on a card as a negative balance (sign convention)", () => {
    // "¿Cuánto debes hoy?" 561.905 → balance -561.905
    expect(openingBalanceFromInput("credit_card", minor(56_190_500n))).toBe(-56_190_500n);
    expect(openingBalanceFromInput("loan", minor(1_000_000_00n))).toBe(-1_000_000_00n);
  });

  it("stores what you have in other accounts as positive", () => {
    expect(openingBalanceFromInput("wallet", minor(2_000_000_00n))).toBe(2_000_000_00n);
    expect(openingBalanceFromInput("cash", minor(0n))).toBe(0n);
  });

  it("round-trips through openingBalanceToInput for the edit form", () => {
    for (const type of ACCOUNT_TYPES) {
      const typed = minor(56_190_500n);
      expect(openingBalanceToInput(type, openingBalanceFromInput(type, typed))).toBe(typed);
    }
  });

  it("shows an overpaid card (credit in your favor) as a negative amount owed", () => {
    // A card balance of +10.000 means the bank owes you; the edit form shows "you owe -10.000".
    expect(openingBalanceToInput("credit_card", minor(1_000_000n))).toBe(-1_000_000n);
  });
});

describe("accountsTotal", () => {
  it("adds balances in the base currency, debts included", () => {
    const result = accountsTotal(
      [
        { currency: "COP", balance: minor(2_000_000_00n) }, // Nu: 2.000.000
        { currency: "COP", balance: minor(-56_190_500n) }, // BBVA card: -561.905
        { currency: "COP", balance: minor(15_000_000n) }, // cash: 150.000
      ],
      "COP",
    );
    // Expected: 2.000.000 − 561.905 + 150.000 = 1.588.095
    expect(result).toEqual({ total: 158_809_500n, otherCurrencies: [] });
  });

  it("leaves other currencies out of the total and lists them (until FX, #23)", () => {
    const result = accountsTotal(
      [
        { currency: "COP", balance: minor(100n) },
        { currency: "USD", balance: minor(5_000n) },
        { currency: "EUR", balance: minor(1n) },
        { currency: "USD", balance: minor(1n) },
      ],
      "COP",
    );
    expect(result).toEqual({ total: 100n, otherCurrencies: ["EUR", "USD"] });
  });

  it("is zero with no accounts", () => {
    expect(accountsTotal([], "COP")).toEqual({ total: 0n, otherCurrencies: [] });
  });
});
