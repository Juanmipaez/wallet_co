import { describe, expect, it } from "vitest";

import {
  ACCOUNT_TYPES,
  accountsTotal,
  isDebtType,
  openingBalanceFromInput,
  openingBalanceToInput,
} from "@/lib/finance/accounts";
import { D } from "@/lib/finance/decimal";
import type { FxRates } from "@/lib/finance/fx";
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
  // TRM 2026-11-25 and the ECB rate of 2026-11-24 (public rates).
  const rates: FxRates = new Map([
    ["COP", { ratePerUsd: new D("3592.03"), date: "2026-11-25" }],
    ["EUR", { ratePerUsd: new D("0.91449"), date: "2026-11-24" }],
  ]);

  it("adds balances in the base currency, debts included", () => {
    const result = accountsTotal(
      [
        { currency: "COP", balance: minor(2_000_000_00n) }, // Nu: 2.000.000
        { currency: "COP", balance: minor(-56_190_500n) }, // BBVA card: -561.905
        { currency: "COP", balance: minor(15_000_000n) }, // cash: 150.000
      ],
      "COP",
      new Map(),
    );
    // Expected: 2.000.000 − 561.905 + 150.000 = 1.588.095
    expect(result).toEqual({ total: 158_809_500n, converted: [], missing: [] });
  });

  it("converts other currencies at their rate and says which date it used", () => {
    const result = accountsTotal(
      [
        { currency: "COP", balance: minor(100_000_000n) }, // 1.000.000 COP
        { currency: "USD", balance: minor(15_000n) }, // US$ 150 …
        { currency: "USD", balance: minor(5_000n) }, // … + US$ 50 = US$ 200 → 718.406
        { currency: "EUR", balance: minor(10_000n) }, // € 100 → 392.790,52
      ],
      "COP",
      rates,
    );
    // Expected: 1.000.000 + 718.406 + 392.790,52 = 2.111.196,52
    expect(result).toEqual({
      total: 211_119_652n,
      converted: [
        { currency: "EUR", rateDate: "2026-11-24" },
        { currency: "USD", rateDate: "2026-11-25" },
      ],
      missing: [],
    });
  });

  it("sums each currency before converting, so it rounds once per currency", () => {
    // 200 accounts with 1 COP each: one alone is 0,0278 US cents and would round
    // to 0. Summed first, 200 COP = 5,5679 cents → 6.
    const accounts = Array.from({ length: 200 }, () => ({ currency: "COP", balance: minor(100n) }));
    expect(accountsTotal(accounts, "USD", rates).total).toBe(6n);
  });

  it("converts into a USD or EUR base too", () => {
    const result = accountsTotal(
      [
        { currency: "COP", balance: minor(100_000_000n) }, // → US$ 278,39
        { currency: "USD", balance: minor(1_000n) }, // US$ 10
      ],
      "USD",
      rates,
    );
    expect(result.total).toBe(28_839n);
  });

  it("leaves currencies without a rate out of the total and lists them", () => {
    const result = accountsTotal(
      [
        { currency: "COP", balance: minor(100n) },
        { currency: "MXN", balance: minor(5_000n) },
        { currency: "USD", balance: minor(1n) },
      ],
      "COP",
      new Map(),
    );
    expect(result).toEqual({ total: 100n, converted: [], missing: ["MXN", "USD"] });
  });

  it("is zero with no accounts", () => {
    expect(accountsTotal([], "COP", rates)).toEqual({ total: 0n, converted: [], missing: [] });
  });
});
