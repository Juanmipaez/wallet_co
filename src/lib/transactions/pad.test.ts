import { describe, expect, it } from "vitest";

import { applyPadKey, PAD_MAX_LENGTH, type PadKey } from "@/lib/transactions/pad";

/** Types a sequence of keys from an empty pad. */
const type = (...keys: PadKey[]) => keys.reduce(applyPadKey, "");

describe("applyPadKey", () => {
  it("appends digits", () => {
    expect(type("2", "5", "0", "0", "0")).toBe("25000");
  });

  it("drops leading zeros but keeps a single 0", () => {
    expect(type("0", "0", "5")).toBe("5");
    expect(type("0")).toBe("0");
    expect(type("1", "+", "0", "7")).toBe("1+7");
  });

  it("adds 000 only after a digit", () => {
    expect(type("2", "5", "000")).toBe("25000");
    expect(type("000")).toBe("");
    expect(type("5", "+", "000")).toBe("5+");
    expect(type("5", "k", "000")).toBe("5k");
    expect(type("0", "000")).toBe("0");
    expect(type("1", ",", "5", "000")).toBe("1,5");
  });

  it("adds k or m once, right after a digit", () => {
    expect(type("2", "5", "k")).toBe("25k");
    expect(type("2", "5", "k", "m")).toBe("25k");
    expect(type("k")).toBe("");
    expect(type("5", "+", "m")).toBe("5+");
    expect(type("2", "5", "k", "3")).toBe("25k"); // nothing after a suffix but an operator
    expect(type("2", "5", "k", "+", "3")).toBe("25k+3");
  });

  it("adds one decimal comma per number, with a leading 0 when needed", () => {
    expect(type("1", ",", "5")).toBe("1,5");
    expect(type("1", ",", "5", ",")).toBe("1,5");
    expect(type(",")).toBe("0,");
    expect(type("5", "+", ",")).toBe("5+0,");
    expect(type("1", ",", "5", "+", "2", ",", "5")).toBe("1,5+2,5");
    expect(type("5", "k", ",")).toBe("5k");
  });

  it("needs a number before an operator and replaces a trailing one", () => {
    expect(type("+")).toBe("");
    expect(type("5", "+", "×")).toBe("5×");
    expect(type("5", "+", "3", "−", "2", "÷", "4")).toBe("5+3−2÷4");
  });

  it("deletes the last character", () => {
    expect(type("2", "5", "k", "⌫")).toBe("25");
    expect(type("5", "+", "⌫")).toBe("5");
    expect(type("⌫")).toBe("");
  });

  it("clears everything", () => {
    expect(type("2", "5", "k", "+", "3", "C")).toBe("");
  });

  it(`stops at ${PAD_MAX_LENGTH} characters`, () => {
    const long = type(...Array<PadKey>(PAD_MAX_LENGTH + 5).fill("9"));
    expect(long).toHaveLength(PAD_MAX_LENGTH);
  });
});
