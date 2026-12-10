import { describe, expect, it } from "vitest";

import { D } from "./decimal";
import {
  currencyExponent,
  decimalToMinor,
  minorAsDecimal,
  minorToDecimal,
  formatAmountInput,
  formatMoney,
  formatMoneyExact,
  minor,
  parseAmount,
  roundMinor,
  sumMinor,
  toDbAmount,
  toMinor,
} from "@/lib/finance/money";

// Intl uses a no-break space between symbol and number; compare with plain spaces.
const plain = (s: string) => s.replace(/ /g, " ");

describe("currencyExponent", () => {
  it("knows the minor-unit exponent of supported currencies", () => {
    expect(currencyExponent("COP")).toBe(2);
    expect(currencyExponent("USD")).toBe(2);
    expect(currencyExponent("EUR")).toBe(2);
    expect(currencyExponent("JPY")).toBe(0);
  });

  it("throws for an unknown currency", () => {
    expect(() => currencyExponent("XXX")).toThrow(/XXX/);
  });
});

describe("parseAmount (es-CO input)", () => {
  it.each([
    // input, currency, expected minor units
    ["25000", "COP", 2_500_000n],
    ["25.000", "COP", 2_500_000n],
    ["1.234.567", "COP", 123_456_700n],
    ["1.234.567,89", "COP", 123_456_789n],
    ["25k", "COP", 2_500_000n],
    ["25K", "COP", 2_500_000n],
    ["1,5m", "COP", 150_000_000n],
    ["2m", "COP", 200_000_000n],
    ["$ 25.000", "COP", 2_500_000n],
    ["  561.905  ", "COP", 56_190_500n],
    ["0", "COP", 0n],
    ["12,5", "USD", 1_250n],
    ["12.5", "USD", 1_250n], // a lone dot not followed by 3 digits is a decimal point
    ["12.50", "USD", 1_250n],
    ["1.234", "USD", 123_400n], // dot + exactly 3 digits = thousands separator
    ["1500", "JPY", 1_500n],
  ] as const)("%j %s → %s", (input, currency, expected) => {
    expect(parseAmount(input, currency)).toBe(expected);
  });

  it.each([
    ["", "COP"],
    ["   ", "COP"],
    ["abc", "COP"],
    ["k", "COP"],
    ["1..2", "COP"],
    ["1,2,3", "COP"],
    ["-5000", "COP"], // amounts are entered positive; the sign comes from the kind
    ["1,234", "COP"], // 3 decimals don't fit in COP's 2
    ["1,5", "JPY"], // JPY has no minor units
    ["10000000000000", "COP"], // over the 1e13 sanity limit
  ] as const)("rejects %j (%s)", (input, currency) => {
    expect(parseAmount(input, currency)).toBeNull();
  });
});

describe("formatMoneyExact", () => {
  it("shows unrounded minor units with 2 more decimals (SPEC §6.2 day 1)", () => {
    expect(plain(formatMoneyExact(new D("48983.29124"), "COP", "es-CO"))).toBe("$ 489,8329");
  });

  it("keeps at least the currency's decimals and drops trailing zeros beyond them", () => {
    expect(plain(formatMoneyExact(new D("49360"), "COP", "es-CO"))).toBe("$ 493,60");
    expect(plain(formatMoneyExact(new D("49360.4"), "COP", "es-CO"))).toBe("$ 493,604");
    expect(plain(formatMoneyExact(new D("-1250"), "USD", "en"))).toBe("-$12.50");
  });
});

describe("formatMoney", () => {
  it("formats COP without cents when they are zero (SPEC §8.2)", () => {
    expect(plain(formatMoney(minor(123_456_700n), "COP", "es-CO"))).toBe("$ 1.234.567");
  });

  it("shows COP cents when they aren't zero", () => {
    expect(plain(formatMoney(minor(123_456_789n), "COP", "es-CO"))).toBe("$ 1.234.567,89");
  });

  it("formats a debt as a negative amount", () => {
    expect(plain(formatMoney(minor(-56_190_500n), "COP", "es-CO"))).toBe("-$ 561.905");
  });

  it("always shows 2 decimals for USD and EUR", () => {
    expect(plain(formatMoney(minor(1_250n), "USD", "es-CO"))).toBe("US$ 12,50");
    expect(plain(formatMoney(minor(123_450n), "EUR", "es-CO"))).toBe("EUR 1.234,50");
  });

  it("formats zero", () => {
    expect(plain(formatMoney(minor(0n), "COP", "es-CO"))).toBe("$ 0");
  });

  it("formats amounts beyond float precision exactly", () => {
    // 2^53 + 1 minor units: a float would round this.
    expect(plain(formatMoney(minor(9_007_199_254_740_993n), "COP", "es-CO"))).toBe(
      "$ 90.071.992.547.409,93",
    );
  });

  it("follows the locale", () => {
    expect(plain(formatMoney(minor(123_456_700n), "COP", "en"))).toBe("COP 1,234,567");
  });
});

describe("formatAmountInput", () => {
  it.each([
    [56_190_500n, "COP", "561.905"],
    [123_456_789n, "COP", "1.234.567,89"],
    [0n, "COP", "0"],
    [1_250n, "USD", "12,50"],
    [-123_450n, "EUR", "-1.234,50"],
  ] as const)("%s %s → %j", (value, currency, expected) => {
    expect(formatAmountInput(minor(value), currency)).toBe(expected);
  });

  it("round-trips through parseAmount for positive amounts", () => {
    for (const value of [0n, 1n, 99n, 56_190_500n, 123_456_789n, 9_999_999_999_99n]) {
      expect(parseAmount(formatAmountInput(minor(value), "COP"), "COP")).toBe(value);
    }
  });
});

describe("toMinor / toDbAmount (database boundary)", () => {
  it("accepts integer numbers, integer strings and bigints", () => {
    expect(toMinor(56_190_500)).toBe(56_190_500n);
    expect(toMinor("-56190500")).toBe(-56_190_500n);
    expect(toMinor(42n)).toBe(42n);
  });

  it("rejects floats, unsafe integers and non-numeric strings", () => {
    expect(() => toMinor(12.5)).toThrow();
    expect(() => toMinor(2 ** 53)).toThrow();
    expect(() => toMinor("12.5")).toThrow();
    expect(() => toMinor("abc")).toThrow();
  });

  it("serializes to a string so bigint never passes through a float", () => {
    expect(toDbAmount(minor(-9_007_199_254_740_993n))).toBe("-9007199254740993");
  });
});

describe("sumMinor", () => {
  it("adds exactly", () => {
    expect(sumMinor([minor(10n), minor(-3n), minor(9_007_199_254_740_993n)])).toBe(
      9_007_199_254_741_000n,
    );
    expect(sumMinor([])).toBe(0n);
  });
});

describe("minorToDecimal / decimalToMinor", () => {
  it("converts minor units to exact major units", () => {
    expect(minorToDecimal(minor(12_345_678n), "COP").toString()).toBe("123456.78");
    expect(minorToDecimal(minor(-150n), "USD").toString()).toBe("-1.5");
    expect(minorToDecimal(minor(500n), "JPY").toString()).toBe("500");
  });

  it("round-trips without loss", () => {
    const largest = minor(999_999_999_999_999n); // just under the 10^13 major-unit limit
    expect(decimalToMinor(minorToDecimal(largest, "COP"), "COP")).toBe(largest);
    expect(decimalToMinor(minorToDecimal(minor(-1n), "COP"), "COP")).toBe(-1n);
  });

  it("rounds half-up to the currency's minor unit", () => {
    expect(decimalToMinor(new D("0.665"), "COP")).toBe(67n);
    expect(decimalToMinor(new D("0.664"), "COP")).toBe(66n);
    expect(decimalToMinor(new D("166.5"), "JPY")).toBe(167n);
  });

  it("rejects values at or beyond the amount limit", () => {
    expect(decimalToMinor(new D("1e13"), "COP")).toBeNull();
    expect(decimalToMinor(new D("9999999999999.99"), "COP")).toBe(999_999_999_999_999n);
  });
});

describe("minorAsDecimal / roundMinor (rate math in minor units)", () => {
  it("keeps every digit of a large amount", () => {
    expect(minorAsDecimal(minor(9_007_199_254_740_993n)).toString()).toBe("9007199254740993");
  });

  it("rounds half-up to a whole minor unit", () => {
    expect(roundMinor(new D("48983.2912"))).toBe(48_983n);
    expect(roundMinor(new D("48995.5"))).toBe(48_996n);
    expect(roundMinor(new D("0.4999"))).toBe(0n);
    expect(roundMinor(new D("-0.4999"))).toBe(0n);
  });
});
