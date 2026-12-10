import { describe, expect, it } from "vitest";

import { appliesGmf, gmfBreakdown, gmfFee, GMF_ELIGIBLE_TYPES, gmfCanApply } from "./gmf";
import { minor } from "./money";

describe("gmfFee", () => {
  it("charges 4 per 1.000 on 100.000 COP: the balance drops 100.400 (#36)", () => {
    // 100.000,00 COP = 10.000.000 minor → fee 400,00 COP = 40.000 minor.
    expect(gmfFee(minor(-10_000_000n))).toBe(-40_000n);
  });

  it("rounds up to the minor unit (SPEC §6.4)", () => {
    // 12.345,00 COP → 0,004 × 1.234.500 = 4.938 minor exactly.
    expect(gmfFee(minor(-1_234_500n))).toBe(-4_938n);
    // 1.234,01 COP → 0,004 × 123.401 = 493,604 → 494 minor.
    expect(gmfFee(minor(-123_401n))).toBe(-494n);
    // 1 minor unit → 0,004 → 1 minor unit.
    expect(gmfFee(minor(-1n))).toBe(-1n);
  });

  it("is the same for the absolute amount, whatever its sign", () => {
    expect(gmfFee(minor(10_000_000n))).toBe(-40_000n);
  });

  it("is always negative: a fee takes money out", () => {
    for (const amount of [1n, 999n, 1_000n, 250_000_000_000n]) {
      expect(gmfFee(minor(-amount)) < 0n).toBe(true);
    }
  });
});

describe("appliesGmf", () => {
  const outflow = {
    kind: "expense",
    amount: minor(-10_000_000n),
    currency: "COP",
    gmfExempt: false,
  } as const;

  it("applies to an expense from a non-exempt COP account", () => {
    expect(appliesGmf(outflow)).toBe(true);
  });

  it("applies to the outgoing leg of a transfer, not the incoming one", () => {
    expect(appliesGmf({ ...outflow, kind: "transfer" })).toBe(true);
    expect(appliesGmf({ ...outflow, kind: "transfer", amount: minor(10_000_000n) })).toBe(false);
  });

  it("never applies to exempt or non-COP accounts", () => {
    expect(appliesGmf({ ...outflow, gmfExempt: true })).toBe(false);
    expect(appliesGmf({ ...outflow, currency: "USD" })).toBe(false);
  });

  it("never applies to income, adjustments or engine rows", () => {
    for (const kind of ["income", "adjustment", "interest", "fee", "installment_interest"] as const) {
      expect(appliesGmf({ ...outflow, kind }), kind).toBe(false);
    }
  });
});

describe("gmfCanApply", () => {
  it("is offered for COP savings, checking and wallets only", () => {
    expect(GMF_ELIGIBLE_TYPES).toEqual(["savings", "checking", "wallet"]);
    expect(gmfCanApply("savings", "COP")).toBe(true);
    expect(gmfCanApply("wallet", "COP")).toBe(true);
    expect(gmfCanApply("savings", "USD")).toBe(false);
    expect(gmfCanApply("credit_card", "COP")).toBe(false);
    expect(gmfCanApply("cash", "COP")).toBe(false);
  });
});

describe("gmfBreakdown", () => {
  it("shows 0,4 % of the outflow and the fee rounded up (SPEC §6.4)", () => {
    // 1.234,01 COP → 0,004 × 123.401 = 493,604 → 494 minor.
    const breakdown = gmfBreakdown(minor(-123_401n));
    expect(breakdown.base).toBe(123_401n);
    expect(breakdown.rate.toString()).toBe("0.004");
    expect(breakdown.exact.toString()).toBe("493.604");
    expect(breakdown.fee).toBe(-494n);
  });

  it("agrees with gmfFee", () => {
    for (const amount of [1n, 999n, 1_000n, 10_000_000n, 1_234_500n]) {
      expect(gmfBreakdown(minor(-amount)).fee).toBe(gmfFee(minor(-amount)));
    }
  });
});
