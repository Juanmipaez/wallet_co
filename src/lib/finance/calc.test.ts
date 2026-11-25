import { describe, expect, it } from "vitest";

import { evaluateAmount, isCalcOperator, trimTrailingOperator } from "./calc";

describe("evaluateAmount", () => {
  it.each([
    // [expression, currency, expected minor units]
    ["25.000", "COP", 2_500_000n],
    ["25k", "COP", 2_500_000n],
    ["25k+3.500×2", "COP", 3_200_000n], // × before +: 25.000 + 7.000
    ["2+3×4", "COP", 1_400n], // 14
    ["100−20−30", "COP", 5_000n], // left to right: 50
    ["100÷2÷5", "COP", 1_000n], // left to right: 10
    ["1,5m−500k", "COP", 100_000_000n], // 1.000.000
    ["100.000÷3", "COP", 3_333_333n], // 33.333,33 (rounded once, at the end)
    ["2÷3", "COP", 67n], // 0,666… → 0,67 half-up
    ["10÷4", "COP", 250n], // 2,5 exactly
    ["12,50×2", "USD", 2_500n], // 25.00
    ["1000÷3", "JPY", 333n], // no minor unit: 333,33… → 333
    ["1000÷6", "JPY", 167n], // 166,66… → 167 half-up
    [" 25k * 2 ", "COP", 5_000_000n], // ASCII operators and spaces
    ["50k-20k", "COP", 3_000_000n], // ASCII hyphen as minus
    ["120k/4", "COP", 3_000_000n],
  ])("evaluates %j in %s to %s", (expression, currency, expected) => {
    expect(evaluateAmount(expression, currency)).toBe(expected);
  });

  it("rounds only once, at the end (no drift from intermediate rounding)", () => {
    // 1÷3 = 0,333… ; ×3 = 1 exactly. Rounding the intermediate would give 0,99.
    expect(evaluateAmount("1÷3×3", "COP")).toBe(100n);
  });

  it.each([
    ["", "empty"],
    ["+5", "leading operator"],
    ["5+", "trailing operator"],
    ["5++3", "two operators in a row"],
    ["5÷0", "division by zero"],
    ["5−10", "negative result"],
    ["5−5", "zero result"],
    ["abc", "not a number"],
    ["1.23.4", "badly grouped number"],
    ["1,234", "more decimals than COP allows"],
    ["9.999.999.999.999×10", "beyond the amount limit"],
  ])("returns null for %j (%s)", (expression) => {
    expect(evaluateAmount(expression, "COP")).toBeNull();
  });
});

describe("trimTrailingOperator", () => {
  it("drops a trailing operator so a half-typed expression still previews", () => {
    expect(trimTrailingOperator("25k+")).toBe("25k");
    expect(trimTrailingOperator("25k+3")).toBe("25k+3");
    expect(trimTrailingOperator("")).toBe("");
  });
});

describe("isCalcOperator", () => {
  it("recognizes the pad's operators", () => {
    expect(["+", "−", "×", "÷"].every(isCalcOperator)).toBe(true);
    expect(isCalcOperator("5")).toBe(false);
    expect(isCalcOperator("k")).toBe(false);
  });
});
