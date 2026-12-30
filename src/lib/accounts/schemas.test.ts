import { describe, expect, it } from "vitest";

import {
  ACCOUNT_COLORS,
  ENGINE_FORM_DEFAULTS,
  engineFormValues,
  parseAccountForm,
  parseRateForm,
  parseReconcileAmount,
} from "@/lib/accounts/schemas";

const valid = {
  name: "  Nu  ",
  type: "savings",
  currency: "COP",
  amount: "2.000.000",
  openingDate: "2026-11-20",
  color: ACCOUNT_COLORS[0],
  engine: ENGINE_FORM_DEFAULTS,
  paysGmf: false,
};

const card = {
  ...valid,
  type: "credit_card",
  amount: "0",
  engine: { ...ENGINE_FORM_DEFAULTS, statementDay: "30", dueDay: "15" },
};

describe("parseAccountForm", () => {
  it("parses a savings account with a positive balance", () => {
    expect(parseAccountForm(valid)).toEqual({
      ok: true,
      data: {
        name: "Nu",
        type: "savings",
        currency: "COP",
        openingBalance: 200_000_000n, // 2.000.000 COP in minor units
        openingDate: "2026-11-20",
        color: ACCOUNT_COLORS[0],
        engineSettings: { interest_enabled: false, day_count: 365 },
        gmfExempt: true,
        presetCode: null,
      },
    });
  });

  it("keeps the preset the form started from (#74)", () => {
    const result = parseAccountForm({ ...valid, presetCode: "nu" });
    expect(result.ok && result.data.presetCode).toBe("nu");
  });

  it("accepts a preset's color, not only the swatches, and lower-cases it", () => {
    const result = parseAccountForm({ ...valid, color: "#820AD1" });
    expect(result.ok && result.data.color).toBe("#820ad1");
  });

  it("stores what you owe on a credit card as a negative balance", () => {
    const result = parseAccountForm({ ...card, amount: "561.905" });
    expect(result.ok && result.data.openingBalance).toBe(-56_190_500n);
  });

  it("accepts k/m shortcuts", () => {
    const result = parseAccountForm({ ...valid, amount: "1,5m" });
    expect(result.ok && result.data.openingBalance).toBe(150_000_000n);
  });

  it("allows a negative amount (overdrawn account, overpaid card)", () => {
    const overdrawn = parseAccountForm({ ...valid, amount: "-5.000" });
    expect(overdrawn.ok && overdrawn.data.openingBalance).toBe(-500_000n);
    // A card where the bank owes you 10.000: "you owe -10.000" → balance +10.000
    const overpaid = parseAccountForm({ ...card, amount: "-10.000" });
    expect(overpaid.ok && overpaid.data.openingBalance).toBe(1_000_000n);
  });

  it("treats an empty amount as zero", () => {
    const result = parseAccountForm({ ...valid, amount: "  " });
    expect(result.ok && result.data.openingBalance).toBe(0n);
  });

  it.each([
    [{ name: "   " }, "invalidName"],
    [{ name: "x".repeat(61) }, "invalidName"],
    [{ amount: "abc" }, "invalidAmount"],
    [{ amount: "--5000" }, "invalidAmount"],
    [{ openingDate: "2026-02-30" }, "invalidDate"],
    [{ type: "piggy_bank" }, "generic"],
    [{ currency: "MXN" }, "generic"],
    [{ color: "red" }, "generic"],
    [{ color: "#12345" }, "generic"],
    [{ presetCode: "Not A Code" }, "generic"],
  ] as const)("rejects %j with %s", (override, error) => {
    expect(parseAccountForm({ ...valid, ...override })).toEqual({ ok: false, error });
  });
});

describe("parseAccountForm engine settings", () => {
  it("saves interest settings for savings, checking and wallets", () => {
    const result = parseAccountForm({
      ...valid,
      type: "wallet",
      engine: { ...ENGINE_FORM_DEFAULTS, interestEnabled: true, dayCount: "360" },
    });
    expect(result.ok && result.data.engineSettings).toEqual({
      interest_enabled: true,
      day_count: 360,
    });
  });

  it("saves a card with only the statement and due days", () => {
    const result = parseAccountForm(card);
    expect(result.ok && result.data.engineSettings).toEqual({
      statement_day: 30,
      due_day: 15,
      default_installments: 1,
      interest_day_count: 365,
      interest_count_inclusive: true,
    });
  });

  it("saves every card field, with the limit as a string of minor units", () => {
    const result = parseAccountForm({
      ...card,
      engine: {
        ...card.engine,
        creditLimit: "5m",
        defaultInstallments: "12",
        defaultInstallmentsInternational: "36",
        interestDayCount: "360",
        interestCountInclusive: false,
        cardLast4: " 1234 ",
      },
    });
    expect(result.ok && result.data.engineSettings).toEqual({
      statement_day: 30,
      due_day: 15,
      credit_limit_minor: "500000000",
      default_installments: 12,
      default_installments_international: 36,
      interest_day_count: 360,
      interest_count_inclusive: false,
      card_last4: "1234",
    });
  });

  it("saves {} for manual-balance types, whatever the form held", () => {
    const result = parseAccountForm({ ...card, type: "cash" });
    expect(result.ok && result.data.engineSettings).toEqual({});
  });

  it("ignores the other type's fields (changing the type resets the settings)", () => {
    const result = parseAccountForm({
      ...card,
      engine: { ...card.engine, interestEnabled: true },
    });
    expect(result.ok && "interest_enabled" in result.data.engineSettings).toBe(false);
  });

  it.each([
    [{ statementDay: "" }, "invalidStatementDay"],
    [{ statementDay: "0" }, "invalidStatementDay"],
    [{ statementDay: "32" }, "invalidStatementDay"],
    [{ dueDay: "15,5" }, "invalidDueDay"],
    [{ creditLimit: "abc" }, "invalidCreditLimit"],
    [{ defaultInstallments: "0" }, "invalidInstallments"],
    [{ defaultInstallments: "" }, "invalidInstallments"],
    [{ defaultInstallmentsInternational: "49" }, "invalidInstallments"],
    [{ cardLast4: "123" }, "invalidLast4"],
    [{ cardLast4: "4111111111111111" }, "invalidLast4"],
  ] as const)("rejects card fields %j with %s", (override, error) => {
    expect(parseAccountForm({ ...card, engine: { ...card.engine, ...override } })).toEqual({
      ok: false,
      error,
    });
  });
});

describe("parseAccountForm GMF", () => {
  it("saves a COP savings account that pays the 4×1000 as not exempt", () => {
    const result = parseAccountForm({ ...valid, paysGmf: true });
    expect(result.ok && result.data.gmfExempt).toBe(false);
  });

  it("is exempt unless the user says it pays", () => {
    const result = parseAccountForm(valid);
    expect(result.ok && result.data.gmfExempt).toBe(true);
  });

  it.each([
    ["a credit card", { ...card, paysGmf: true }],
    ["cash", { ...valid, type: "cash", paysGmf: true }],
    ["a USD account", { ...valid, currency: "USD", paysGmf: true }],
  ])("keeps %s exempt even if the hidden checkbox was ticked", (_, input) => {
    const result = parseAccountForm(input);
    expect(result.ok && result.data.gmfExempt).toBe(true);
  });
});

describe("engineFormValues", () => {
  it("fills the form from stored card settings", () => {
    const stored = {
      statement_day: 30,
      due_day: 15,
      credit_limit_minor: "500000000",
      default_installments: 12,
      interest_day_count: 360,
      interest_count_inclusive: false,
      card_last4: "1234",
    };
    expect(engineFormValues("credit_card", stored, "COP")).toEqual({
      ...ENGINE_FORM_DEFAULTS,
      statementDay: "30",
      dueDay: "15",
      creditLimit: "5.000.000",
      defaultInstallments: "12",
      interestDayCount: "360",
      interestCountInclusive: false,
      cardLast4: "1234",
    });
  });

  it("fills the form from stored interest settings", () => {
    expect(engineFormValues("savings", { interest_enabled: true, day_count: 360 }, "COP")).toEqual({
      ...ENGINE_FORM_DEFAULTS,
      interestEnabled: true,
      dayCount: "360",
    });
  });

  it("gives the defaults for an unconfigured account", () => {
    expect(engineFormValues("credit_card", {}, "COP")).toEqual(ENGINE_FORM_DEFAULTS);
    expect(engineFormValues("cash", {}, "COP")).toEqual(ENGINE_FORM_DEFAULTS);
  });

  it("round-trips through parseAccountForm", () => {
    const parsed = parseAccountForm({
      ...card,
      engine: { ...card.engine, creditLimit: "2,5m", cardLast4: "9876" },
    });
    if (!parsed.ok) throw new Error(parsed.error);
    const again = parseAccountForm({
      ...card,
      engine: engineFormValues("credit_card", parsed.data.engineSettings, "COP"),
    });
    expect(again.ok && again.data.engineSettings).toEqual(parsed.data.engineSettings);
  });
});

describe("parseRateForm", () => {
  it("stores an E.A. rate as a fraction with 8 decimals", () => {
    expect(parseRateForm({ rate: "9,35", basis: "ea", effectiveFrom: "2026-11-01" })).toEqual({
      ok: true,
      data: { rateEa: "0.09350000", effectiveFrom: "2026-11-01" },
    });
  });

  it("converts an M.V. rate to E.A. (2,16 % M.V. → 29,23 % E.A.)", () => {
    // 1.0216^12 − 1 = 0.29232162…
    expect(parseRateForm({ rate: "2,16", basis: "mv", effectiveFrom: "2026-11-01" })).toEqual({
      ok: true,
      data: { rateEa: "0.29232162", effectiveFrom: "2026-11-01" },
    });
  });

  it("allows 0 % (the bank stopped paying interest)", () => {
    const result = parseRateForm({ rate: "0", basis: "ea", effectiveFrom: "2026-11-01" });
    expect(result.ok && result.data.rateEa).toBe("0.00000000");
  });

  it.each([
    [{ rate: "" }, "invalidRate"],
    [{ rate: "-3" }, "invalidRate"],
    [{ rate: "abc" }, "invalidRate"],
    [{ rate: "100,01" }, "invalidRate"],
    // 6 % M.V. is ≈ 101 % E.A.: over the limit once converted.
    [{ rate: "6", basis: "mv" }, "invalidRate"],
    [{ effectiveFrom: "2026-02-30" }, "invalidDate"],
    [{ basis: "nmv" }, "generic"],
  ] as const)("rejects %j with %s", (override, error) => {
    expect(
      parseRateForm({ rate: "9,35", basis: "ea", effectiveFrom: "2026-11-01", ...override }),
    ).toEqual({ ok: false, error });
  });
});

describe("parseReconcileAmount", () => {
  it("parses what the user typed, es-CO style and with k/m", () => {
    expect(parseReconcileAmount("1.050.000", "COP")).toBe(105_000_000n);
    expect(parseReconcileAmount("520k", "COP")).toBe(52_000_000n);
    expect(parseReconcileAmount(" 12,5 ", "USD")).toBe(1_250n);
  });

  it("accepts 0 and a leading minus (an overdrawn account)", () => {
    expect(parseReconcileAmount("0", "COP")).toBe(0n);
    expect(parseReconcileAmount("-1.000", "COP")).toBe(-100_000n);
  });

  it("rejects an empty field and typos", () => {
    expect(parseReconcileAmount("", "COP")).toBeNull();
    expect(parseReconcileAmount("  ", "COP")).toBeNull();
    expect(parseReconcileAmount("abc", "COP")).toBeNull();
    expect(parseReconcileAmount("1,234", "COP")).toBeNull();
  });
});
