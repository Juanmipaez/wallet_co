import { describe, expect, it } from "vitest";

import { minor } from "./money";
import { entryFromAmount, signedAmount, transferLegs } from "./transactions";

describe("signedAmount", () => {
  it("makes an expense negative (money out)", () => {
    expect(signedAmount("expense", minor(2_500_000n))).toBe(-2_500_000n);
  });

  it("keeps an income positive (money in)", () => {
    expect(signedAmount("income", minor(30_000_000n))).toBe(30_000_000n);
  });

  it("rejects zero and negative magnitudes", () => {
    expect(() => signedAmount("expense", minor(0n))).toThrow(RangeError);
    expect(() => signedAmount("income", minor(-1n))).toThrow(RangeError);
  });

  it("keeps amounts beyond Number.MAX_SAFE_INTEGER exact", () => {
    expect(signedAmount("expense", minor(9_007_199_254_740_993n))).toBe(-9_007_199_254_740_993n);
  });
});

describe("entryFromAmount", () => {
  it("reads a negative amount as an expense", () => {
    expect(entryFromAmount(minor(-2_500_000n))).toEqual({
      kind: "expense",
      magnitude: 2_500_000n,
    });
  });

  it("reads a positive amount as an income", () => {
    expect(entryFromAmount(minor(30_000_000n))).toEqual({
      kind: "income",
      magnitude: 30_000_000n,
    });
  });

  it("round-trips with signedAmount", () => {
    const amount = signedAmount("expense", minor(123_456n));
    const { kind, magnitude } = entryFromAmount(amount);
    expect(signedAmount(kind, magnitude)).toBe(amount);
  });
});

describe("transferLegs", () => {
  it("takes the amount out of one account and puts it into the other", () => {
    // Pay 150.000 COP of the card from the wallet.
    expect(transferLegs(minor(15_000_000n))).toEqual({ from: -15_000_000n, to: 15_000_000n });
  });

  it("legs always cancel out", () => {
    const { from, to } = transferLegs(minor(123_457n));
    expect(from + to).toBe(0n);
  });

  it("rejects zero and negative magnitudes", () => {
    expect(() => transferLegs(minor(0n))).toThrow(RangeError);
    expect(() => transferLegs(minor(-1n))).toThrow(RangeError);
  });

  it("keeps amounts beyond Number.MAX_SAFE_INTEGER exact", () => {
    expect(transferLegs(minor(9_007_199_254_740_993n)).from).toBe(-9_007_199_254_740_993n);
  });
});
