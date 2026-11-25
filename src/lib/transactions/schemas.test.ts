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
    expect(parseTransactionForm(valid, "COP")).toEqual({
      ok: true,
      data: {
        kind: "expense",
        amount: -2_500_000n, // 25.000 COP
        accountId: ACCOUNT_ID,
        categoryId: CATEGORY_ID,
        date: "2026-11-21",
        note: "Mercado del mes",
        labels: [],
      },
    });
  });

  it("cleans up label names: trimmed, no blanks, no repeats ignoring case", () => {
    const result = parseTransactionForm(
      { ...valid, labels: [" Viaje ", "", "viaje", "Regalo"] },
      "COP",
    );
    expect(result.ok && result.data.labels).toEqual(["Viaje", "Regalo"]);
  });

  it("rejects a label that is too long or too many labels", () => {
    expect(parseTransactionForm({ ...valid, labels: ["x".repeat(31)] }, "COP")).toEqual({
      ok: false,
      error: "labelTooLong",
    });
    const eleven = Array.from({ length: 11 }, (_, i) => `label ${i}`);
    expect(parseTransactionForm({ ...valid, labels: eleven }, "COP")).toEqual({
      ok: false,
      error: "tooManyLabels",
    });
  });

  it("parses an income as a positive amount", () => {
    const result = parseTransactionForm({ ...valid, kind: "income", amount: "1,5m" }, "COP");
    expect(result.ok && result.data.amount).toBe(150_000_000n);
  });

  it("accepts a quick-add pad expression", () => {
    const result = parseTransactionForm({ ...valid, amount: "25k+3.500×2" }, "COP");
    expect(result.ok && result.data.amount).toBe(-3_200_000n);
  });

  it("uses the account's currency for decimals", () => {
    const result = parseTransactionForm({ ...valid, amount: "12,50" }, "USD");
    expect(result.ok && result.data.amount).toBe(-1_250n);
  });

  it("stores an empty note as null", () => {
    const result = parseTransactionForm({ ...valid, note: "   " }, "COP");
    expect(result.ok && result.data.note).toBeNull();
  });

  it.each(["", "0", "abc", "-5.000", "1.23.4", "5−10", "5÷0", "25k+"])("rejects the amount %j", (amount) => {
    expect(parseTransactionForm({ ...valid, amount }, "COP")).toEqual({
      ok: false,
      error: "invalidAmount",
    });
  });

  it("requires a category", () => {
    expect(parseTransactionForm({ ...valid, categoryId: "" }, "COP")).toEqual({
      ok: false,
      error: "missingCategory",
    });
  });

  it("rejects an invalid date", () => {
    expect(parseTransactionForm({ ...valid, date: "2026-02-30" }, "COP")).toEqual({
      ok: false,
      error: "invalidDate",
    });
  });

  it("rejects a note over 200 characters", () => {
    expect(parseTransactionForm({ ...valid, note: "x".repeat(201) }, "COP")).toEqual({
      ok: false,
      error: "noteTooLong",
    });
  });

  it("rejects a missing account", () => {
    expect(parseTransactionForm({ ...valid, accountId: "nope" }, "COP")).toEqual({
      ok: false,
      error: "accountNotFound",
    });
  });

  it("rejects kinds users can't record here", () => {
    expect(parseTransactionForm({ ...valid, kind: "fee" }, "COP")).toEqual({
      ok: false,
      error: "generic",
    });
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
        amount: 15_000_000n, // 150.000 COP
        fromAccountId: ACCOUNT_ID,
        toAccountId: TO_ACCOUNT_ID,
        date: "2026-11-20",
        note: "Pago tarjeta",
      },
    });
  });

  it("accepts a quick-add pad expression", () => {
    const result = parseTransferForm({ ...validTransfer, amount: "100k+50k" }, cop);
    expect(result.ok && result.data.amount).toBe(15_000_000n);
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

  it("rejects accounts in different currencies (until #23)", () => {
    expect(parseTransferForm(validTransfer, { from: "COP", to: "USD" })).toEqual({
      ok: false,
      error: "currencyMismatch",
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

  it("allows Activity filtered by a label", () => {
    expect(safeReturnPath(`/activity?label=${ACCOUNT_ID}`)).toBe(`/activity?label=${ACCOUNT_ID}`);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/accounts/x",
    "/settings",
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
