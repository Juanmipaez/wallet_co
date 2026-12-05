import { describe, expect, it } from "vitest";

import {
  parseTransactionForm,
  parseTransferForm,
  transferAccountIds,
  safeReturnPath,
  transactionAccountId,
  transactionErrorFromDb,
} from "@/lib/transactions/schemas";

const ACCOUNT_ID = "a0000000-0000-4000-8000-000000000001";
const CATEGORY_ID = "c0000000-0000-4000-8000-000000000001";

const valid = {
  kind: "expense",
  amount: "25.000",
  accountId: ACCOUNT_ID,
  categoryId: CATEGORY_ID,
  date: "2026-11-21",
  note: "  Mercado del mes  ",
};

describe("parseTransactionForm", () => {
  it("parses an expense as a negative amount in minor units", () => {
    expect(parseTransactionForm(valid, "COP", "savings")).toEqual({
      ok: true,
      data: {
        kind: "expense",
        amount: -2_500_000n, // 25.000 COP
        accountId: ACCOUNT_ID,
        categoryId: CATEGORY_ID,
        date: "2026-11-21",
        note: "Mercado del mes",
        labels: [],
        cardPurchase: null,
      },
    });
  });

  it("cleans up label names: trimmed, no blanks, no repeats ignoring case", () => {
    const result = parseTransactionForm(
      { ...valid, labels: [" Viaje ", "", "viaje", "Regalo"] },
      "COP",
      "savings",
    );
    expect(result.ok && result.data.labels).toEqual(["Viaje", "Regalo"]);
  });

  it("rejects a label that is too long or too many labels", () => {
    expect(parseTransactionForm({ ...valid, labels: ["x".repeat(31)] }, "COP", "savings")).toEqual({
      ok: false,
      error: "labelTooLong",
    });
    const eleven = Array.from({ length: 11 }, (_, i) => `label ${i}`);
    expect(parseTransactionForm({ ...valid, labels: eleven }, "COP", "savings")).toEqual({
      ok: false,
      error: "tooManyLabels",
    });
  });

  it("parses an income as a positive amount", () => {
    const result = parseTransactionForm({ ...valid, kind: "income", amount: "1,5m" }, "COP", "savings");
    expect(result.ok && result.data.amount).toBe(150_000_000n);
  });

  it("accepts a quick-add pad expression", () => {
    const result = parseTransactionForm({ ...valid, amount: "25k+3.500×2" }, "COP", "savings");
    expect(result.ok && result.data.amount).toBe(-3_200_000n);
  });

  it("uses the account's currency for decimals", () => {
    const result = parseTransactionForm({ ...valid, amount: "12,50" }, "USD", "savings");
    expect(result.ok && result.data.amount).toBe(-1_250n);
  });

  it("stores an empty note as null", () => {
    const result = parseTransactionForm({ ...valid, note: "   " }, "COP", "savings");
    expect(result.ok && result.data.note).toBeNull();
  });

  it.each(["", "0", "abc", "-5.000", "1.23.4", "5−10", "5÷0", "25k+"])("rejects the amount %j", (amount) => {
    expect(parseTransactionForm({ ...valid, amount }, "COP", "savings")).toEqual({
      ok: false,
      error: "invalidAmount",
    });
  });

  it("requires a category", () => {
    expect(parseTransactionForm({ ...valid, categoryId: "" }, "COP", "savings")).toEqual({
      ok: false,
      error: "missingCategory",
    });
  });

  it("rejects an invalid date", () => {
    expect(parseTransactionForm({ ...valid, date: "2026-02-30" }, "COP", "savings")).toEqual({
      ok: false,
      error: "invalidDate",
    });
  });

  it("rejects a note over 200 characters", () => {
    expect(parseTransactionForm({ ...valid, note: "x".repeat(201) }, "COP", "savings")).toEqual({
      ok: false,
      error: "noteTooLong",
    });
  });

  it("rejects a missing account", () => {
    expect(parseTransactionForm({ ...valid, accountId: "nope" }, "COP", "savings")).toEqual({
      ok: false,
      error: "accountNotFound",
    });
  });

  it("rejects kinds users can't record here", () => {
    expect(parseTransactionForm({ ...valid, kind: "fee" }, "COP", "savings")).toEqual({
      ok: false,
      error: "generic",
    });
  });

  describe("on a credit card (#38)", () => {
    it("keeps the installments of an expense", () => {
      const result = parseTransactionForm(
        { ...valid, installments: 12, isInternational: true },
        "COP",
        "credit_card",
      );
      expect(result.ok && result.data.cardPurchase).toEqual({
        installments: 12,
        isInternational: true,
      });
    });

    it("isn't international unless the form says so", () => {
      const result = parseTransactionForm({ ...valid, installments: 1 }, "COP", "credit_card");
      expect(result.ok && result.data.cardPurchase).toEqual({
        installments: 1,
        isInternational: false,
      });
    });

    it("requires the installments of an expense", () => {
      expect(parseTransactionForm(valid, "COP", "credit_card")).toEqual({
        ok: false,
        error: "invalidInstallments",
      });
    });

    it.each([0, 49, 1.5])("rejects %j installments", (installments) => {
      expect(parseTransactionForm({ ...valid, installments }, "COP", "credit_card")).toEqual({
        ok: false,
        error: "invalidInstallments",
      });
    });

    it("ignores installments on an income (a refund isn't a purchase)", () => {
      const result = parseTransactionForm(
        { ...valid, kind: "income", installments: 12 },
        "COP",
        "credit_card",
      );
      expect(result.ok && result.data.cardPurchase).toBeNull();
    });
  });

  it("ignores installments on an account that isn't a card", () => {
    const result = parseTransactionForm({ ...valid, installments: 12 }, "COP", "savings");
    expect(result.ok && result.data.cardPurchase).toBeNull();
  });
});

const TO_ACCOUNT_ID = "a0000000-0000-4000-8000-000000000002";

const validTransfer = {
  amount: "150k",
  fromAccountId: ACCOUNT_ID,
  toAccountId: TO_ACCOUNT_ID,
  date: "2026-11-20",
  note: " Pago tarjeta ",
};

const cop = { from: "COP", to: "COP" };

describe("parseTransferForm", () => {
  it("parses the amount as a positive magnitude in minor units", () => {
    expect(parseTransferForm(validTransfer, cop)).toEqual({
      ok: true,
      data: {
        amountOut: 15_000_000n, // 150.000 COP
        amountIn: 15_000_000n, // same currency: the same amount, no rate
        fxRate: null,
        fromAccountId: ACCOUNT_ID,
        toAccountId: TO_ACCOUNT_ID,
        date: "2026-11-20",
        note: "Pago tarjeta",
      },
    });
  });

  it("accepts a quick-add pad expression", () => {
    const result = parseTransferForm({ ...validTransfer, amount: "100k+50k" }, cop);
    expect(result.ok && result.data.amountOut).toBe(15_000_000n);
  });

  it("stores an empty note as null", () => {
    const result = parseTransferForm({ ...validTransfer, note: "" }, cop);
    expect(result.ok && result.data.note).toBeNull();
  });

  it("requires the account the money goes to", () => {
    expect(parseTransferForm({ ...validTransfer, toAccountId: "" }, cop)).toEqual({
      ok: false,
      error: "missingToAccount",
    });
  });

  it("rejects a transfer to the same account", () => {
    expect(
      parseTransferForm({ ...validTransfer, toAccountId: ACCOUNT_ID }, cop),
    ).toEqual({ ok: false, error: "sameAccount" });
  });

  it("ignores a received amount when both accounts share the currency", () => {
    const result = parseTransferForm({ ...validTransfer, receivedAmount: "1" }, cop);
    expect(result.ok && result.data).toMatchObject({
      amountOut: 15_000_000n,
      amountIn: 15_000_000n,
      fxRate: null,
    });
  });

  describe("between currencies (#23)", () => {
    const copToUsd = { from: "COP", to: "USD" };

    it("takes the received amount in the other currency and stores the implied rate", () => {
      // 1.000.000 COP → US$ 278,39: 0,00027839 USD per COP
      const input = { ...validTransfer, amount: "1.000.000", receivedAmount: "278,39" };
      expect(parseTransferForm(input, copToUsd)).toEqual({
        ok: true,
        data: {
          amountOut: 100_000_000n,
          amountIn: 27_839n,
          fxRate: "0.0002783900",
          fromAccountId: ACCOUNT_ID,
          toAccountId: TO_ACCOUNT_ID,
          date: "2026-11-20",
          note: "Pago tarjeta",
        },
      });
    });

    it("reads the received amount with the destination currency's decimals", () => {
      // US$ 10 → ¥ 1.500: JPY has no decimals, so "1.500" is fifteen hundred.
      const input = { ...validTransfer, amount: "10", receivedAmount: "1.500" };
      const result = parseTransferForm(input, { from: "USD", to: "JPY" });
      expect(result.ok && result.data).toMatchObject({
        amountOut: 1_000n,
        amountIn: 1_500n,
        fxRate: "150.0000000000",
      });
    });

    it("requires the received amount", () => {
      expect(parseTransferForm(validTransfer, copToUsd)).toEqual({
        ok: false,
        error: "missingReceivedAmount",
      });
      expect(
        parseTransferForm({ ...validTransfer, receivedAmount: "  " }, copToUsd),
      ).toEqual({ ok: false, error: "missingReceivedAmount" });
    });

    it.each(["0", "abc", "1,234"])("rejects the received amount %j", (receivedAmount) => {
      expect(parseTransferForm({ ...validTransfer, receivedAmount }, copToUsd)).toEqual({
        ok: false,
        error: "invalidReceivedAmount",
      });
    });

    it("rejects amounts whose rate can't be stored (a typo)", () => {
      // $ 1.000.000.000.000 COP → US$ 0,01
      const input = { ...validTransfer, amount: "1.000.000.000.000", receivedAmount: "0,01" };
      expect(parseTransferForm(input, copToUsd)).toEqual({
        ok: false,
        error: "invalidReceivedAmount",
      });
    });
  });

  it.each(["", "0", "abc", "-5.000", "25k+"])("rejects the amount %j", (amount) => {
    expect(parseTransferForm({ ...validTransfer, amount }, cop)).toEqual({
      ok: false,
      error: "invalidAmount",
    });
  });

  it("rejects an invalid date", () => {
    expect(parseTransferForm({ ...validTransfer, date: "2026-13-01" }, cop)).toEqual({
      ok: false,
      error: "invalidDate",
    });
  });

  it("rejects a note over 200 characters", () => {
    expect(parseTransferForm({ ...validTransfer, note: "x".repeat(201) }, cop)).toEqual({
      ok: false,
      error: "noteTooLong",
    });
  });

  it("rejects a missing source account", () => {
    expect(parseTransferForm({ ...validTransfer, fromAccountId: "nope" }, cop)).toEqual({
      ok: false,
      error: "accountNotFound",
    });
  });
});

describe("transferAccountIds", () => {
  it("returns both account ids from raw input", () => {
    expect(transferAccountIds(validTransfer)).toEqual({
      fromAccountId: ACCOUNT_ID,
      toAccountId: TO_ACCOUNT_ID,
    });
  });

  it("returns null when either is missing or not a uuid", () => {
    expect(transferAccountIds({ ...validTransfer, toAccountId: "" })).toBeNull();
    expect(transferAccountIds({ fromAccountId: ACCOUNT_ID })).toBeNull();
    expect(transferAccountIds(null)).toBeNull();
  });
});

describe("transactionAccountId", () => {
  it("returns the account id from raw input", () => {
    expect(transactionAccountId(valid)).toBe(ACCOUNT_ID);
  });

  it("returns null when it's missing or not a uuid", () => {
    expect(transactionAccountId({})).toBeNull();
    expect(transactionAccountId({ accountId: "x" })).toBeNull();
    expect(transactionAccountId(null)).toBeNull();
  });
});

describe("transactionErrorFromDb", () => {
  it("maps the guard trigger's check violation to categoryMismatch", () => {
    expect(transactionErrorFromDb("23514")).toBe("categoryMismatch");
  });

  it("maps anything else to generic", () => {
    expect(transactionErrorFromDb("42501")).toBe("generic");
    expect(transactionErrorFromDb(undefined)).toBe("generic");
  });
});

describe("safeReturnPath", () => {
  it("allows the Activity tab and an account page", () => {
    expect(safeReturnPath("/activity")).toBe("/activity");
    expect(safeReturnPath(`/accounts/${ACCOUNT_ID}`)).toBe(`/accounts/${ACCOUNT_ID}`);
  });

  it("allows Home (#57)", () => {
    expect(safeReturnPath("/")).toBe("/");
  });

  it("allows Activity filtered by a label", () => {
    expect(safeReturnPath(`/activity?label=${ACCOUNT_ID}`)).toBe(`/activity?label=${ACCOUNT_ID}`);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/accounts/x",
    "/settings",
    "",
    "/?next=//evil.example",
    "/activity?label=x",
    "/activity?next=//evil.example",
    undefined,
  ])(
    "falls back to /activity for %j",
    (value) => {
      expect(safeReturnPath(value)).toBe("/activity");
    },
  );
});
