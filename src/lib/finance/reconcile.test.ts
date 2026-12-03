import { describe, expect, it } from "vitest";

import { minor } from "@/lib/finance/money";
import { reconcileDifference, reconciledBalance } from "@/lib/finance/reconcile";

describe("reconciledBalance", () => {
  it("keeps what you have as a positive balance", () => {
    expect(reconciledBalance("savings", minor(105_000_000n))).toBe(105_000_000n);
  });

  it("turns what you owe on a card or loan into a negative balance", () => {
    expect(reconciledBalance("credit_card", minor(52_000_000n))).toBe(-52_000_000n);
    expect(reconciledBalance("loan", minor(1_000_00n))).toBe(-1_000_00n);
  });
});

describe("reconcileDifference", () => {
  it("is positive when the bank has more than the app (savings 1m → 1,05m: +50.000)", () => {
    expect(reconcileDifference("savings", minor(105_000_000n), minor(100_000_000n))).toBe(
      5_000_000n,
    );
  });

  it("is negative when the bank has less than the app", () => {
    expect(reconcileDifference("wallet", minor(95_000_000n), minor(100_000_000n))).toBe(
      -5_000_000n,
    );
  });

  it("is negative when you owe more on a card than the app thinks (500k → 520k: −20.000)", () => {
    expect(reconcileDifference("credit_card", minor(52_000_000n), minor(-50_000_000n))).toBe(
      -2_000_000n,
    );
  });

  it("is positive when you owe less on a card than the app thinks", () => {
    expect(reconcileDifference("credit_card", minor(48_000_000n), minor(-50_000_000n))).toBe(
      2_000_000n,
    );
  });

  it("is 0 when the balances match", () => {
    expect(reconcileDifference("savings", minor(100_000_000n), minor(100_000_000n))).toBe(0n);
    expect(reconcileDifference("credit_card", minor(0n), minor(0n))).toBe(0n);
  });

  it("handles an overdrawn account typed as 0", () => {
    expect(reconcileDifference("checking", minor(0n), minor(-1_000_00n))).toBe(1_000_00n);
  });
});
