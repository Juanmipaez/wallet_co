import { describe, expect, it } from "vitest";

import {
  expectedIncomeAccountId,
  expectedIncomeErrorFromDb,
  parseExpectedIncomeForm,
  parseReceiveForm,
} from "@/lib/budget/expected-income-schemas";

const ACCOUNT = "a0000000-0000-4000-8000-000000000001";
const CATEGORY = "a4000000-0000-4000-8000-000000000001";

describe("parseExpectedIncomeForm", () => {
  const valid = {
    amount: "1.200.000",
    currency: "COP",
    accountId: "",
    categoryId: "",
    date: "2026-12-20",
    note: "  Pago proyecto ",
  };

  it("parses an item with no account or category", () => {
    expect(parseExpectedIncomeForm(valid, null)).toEqual({
      ok: true,
      data: {
        amount: 120_000_000n,
        currency: "COP",
        accountId: null,
        categoryId: null,
        date: "2026-12-20",
        note: "Pago proyecto",
      },
    });
  });

  it("uses the account's currency when there is an account", () => {
    const result = parseExpectedIncomeForm({ ...valid, amount: "500", accountId: ACCOUNT }, "USD");
    expect(result).toMatchObject({ ok: true, data: { amount: 50_000n, currency: "USD", accountId: ACCOUNT } });
  });

  it("keeps the category and leaves a blank note out", () => {
    const result = parseExpectedIncomeForm({ ...valid, categoryId: CATEGORY, note: " " }, null);
    expect(result).toMatchObject({ ok: true, data: { categoryId: CATEGORY, note: null } });
  });

  it("rejects a missing, zero or negative amount", () => {
    expect(parseExpectedIncomeForm({ ...valid, amount: "" }, null)).toEqual({ ok: false, error: "invalidAmount" });
    expect(parseExpectedIncomeForm({ ...valid, amount: "0" }, null)).toEqual({ ok: false, error: "invalidAmount" });
    expect(parseExpectedIncomeForm({ ...valid, amount: "-5" }, null)).toEqual({ ok: false, error: "invalidAmount" });
  });

  it("rejects a bad date, a long note and an unknown currency", () => {
    expect(parseExpectedIncomeForm({ ...valid, date: "2026-02-30" }, null)).toEqual({ ok: false, error: "invalidDate" });
    expect(parseExpectedIncomeForm({ ...valid, note: "x".repeat(201) }, null)).toEqual({
      ok: false,
      error: "noteTooLong",
    });
    expect(parseExpectedIncomeForm({ ...valid, currency: "XYZ" }, null)).toEqual({ ok: false, error: "invalidAmount" });
  });

  it("rejects ids that aren't uuids", () => {
    expect(parseExpectedIncomeForm({ ...valid, accountId: "x" }, null)).toEqual({ ok: false, error: "accountNotFound" });
    expect(parseExpectedIncomeForm({ ...valid, categoryId: "x" }, null)).toEqual({
      ok: false,
      error: "categoryMismatch",
    });
  });
});

describe("expectedIncomeAccountId", () => {
  it("reads a chosen account and ignores a blank one", () => {
    expect(expectedIncomeAccountId({ accountId: ACCOUNT })).toBe(ACCOUNT);
    expect(expectedIncomeAccountId({ accountId: "" })).toBeNull();
    expect(expectedIncomeAccountId(null)).toBeNull();
  });
});

describe("parseReceiveForm", () => {
  const valid = { accountId: ACCOUNT, amount: "1.180.000", categoryId: CATEGORY, date: "2026-12-21", note: "" };

  it("parses what arrived in the account's currency", () => {
    expect(parseReceiveForm(valid, "COP")).toEqual({
      ok: true,
      data: { accountId: ACCOUNT, amount: 118_000_000n, categoryId: CATEGORY, date: "2026-12-21", note: null },
    });
  });

  it("needs an account, an amount and a category", () => {
    expect(parseReceiveForm({ ...valid, accountId: "" }, "COP")).toEqual({ ok: false, error: "missingAccount" });
    expect(parseReceiveForm({ ...valid, amount: "0" }, "COP")).toEqual({ ok: false, error: "invalidAmount" });
    expect(parseReceiveForm({ ...valid, categoryId: "" }, "COP")).toEqual({ ok: false, error: "missingCategory" });
  });

  it("rejects a bad date", () => {
    expect(parseReceiveForm({ ...valid, date: "21/12/2026" }, "COP")).toEqual({ ok: false, error: "invalidDate" });
  });
});

describe("expectedIncomeErrorFromDb", () => {
  it("maps the database's errors", () => {
    expect(expectedIncomeErrorFromDb("P0002")).toBe("notFound");
    expect(expectedIncomeErrorFromDb("23514")).toBe("categoryMismatch");
    expect(expectedIncomeErrorFromDb("42501")).toBe("generic");
    expect(expectedIncomeErrorFromDb(undefined)).toBe("generic");
  });
});
