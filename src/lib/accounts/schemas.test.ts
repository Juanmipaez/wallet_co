import { describe, expect, it } from "vitest";

import { ACCOUNT_COLORS, parseAccountForm } from "@/lib/accounts/schemas";

const valid = {
  name: "  Nu  ",
  type: "savings",
  currency: "COP",
  amount: "2.000.000",
  openingDate: "2026-11-20",
  color: ACCOUNT_COLORS[0],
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
      },
    });
  });

  it("stores what you owe on a credit card as a negative balance", () => {
    const result = parseAccountForm({ ...valid, type: "credit_card", amount: "561.905" });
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
    const overpaid = parseAccountForm({ ...valid, type: "credit_card", amount: "-10.000" });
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
    [{ color: "#000000" }, "generic"],
  ] as const)("rejects %j with %s", (override, error) => {
    expect(parseAccountForm({ ...valid, ...override })).toEqual({ ok: false, error });
  });
});
