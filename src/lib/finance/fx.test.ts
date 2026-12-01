import { describe, expect, it } from "vitest";

import { D } from "./decimal";
import {
  convertMinor,
  crossRate,
  impliedRate,
  isRateStale,
  quotedRate,
  type FxRates,
} from "./fx";
import { minor } from "./money";

// TRM certified for 2026-11-25 (datos.gov.co) and the ECB rate that day
// (Frankfurter): public rates, no personal data.
const RATES: FxRates = new Map([
  ["COP", { ratePerUsd: new D("3592.03"), date: "2026-11-25" }],
  ["EUR", { ratePerUsd: new D("0.91449"), date: "2026-11-24" }],
  ["JPY", { ratePerUsd: new D("150"), date: "2026-11-25" }],
]);

describe("crossRate", () => {
  it("is the quote's rate per USD when converting from USD", () => {
    expect(crossRate("USD", "COP", RATES)).toEqual({ rate: new D("3592.03"), date: "2026-11-25" });
  });

  it("crosses through USD and dates the result by the older rate", () => {
    // 3592.03 / 0.91449 = 3927.9051711883…
    const result = crossRate("EUR", "COP", RATES);
    expect(result?.rate.toFixed(10)).toBe("3927.9051711883");
    expect(result?.date).toBe("2026-11-24");
  });

  it("is exactly 1 with no date for the same currency", () => {
    expect(crossRate("COP", "COP", new Map())).toEqual({ rate: new D(1), date: null });
    expect(crossRate("USD", "USD", new Map())).toEqual({ rate: new D(1), date: null });
  });

  it("is null when a side has no rate", () => {
    expect(crossRate("MXN", "COP", RATES)).toBeNull();
    expect(crossRate("USD", "MXN", RATES)).toBeNull();
  });
});

describe("convertMinor", () => {
  // Expected values computed independently with Python's decimal (40 digits, half-up).
  it.each([
    // [label, amount, from, to, expected]
    ["US$ 200 → $ 718.406 COP", 20_000n, "USD", "COP", 71_840_600n],
    ["€ 100 → $ 392.790,52 COP (392.790,5171…)", 10_000n, "EUR", "COP", 39_279_052n],
    ["$ 1.000.000 COP → US$ 278,39 (278,3941…)", 100_000_000n, "COP", "USD", 27_839n],
    ["$ 1.000.000 COP → € 254,59 (254,5886…)", 100_000_000n, "COP", "EUR", 25_459n],
    ["card owes $ 500.000 COP → −US$ 139,20 (−139,1970…)", -50_000_000n, "COP", "USD", -13_920n],
    ["¥ 1.500 (no decimals) → US$ 10,00", 1_500n, "JPY", "USD", 1_000n],
    ["US$ 10,01 → ¥ 1.502 (1.501,5 rounds half-up)", 1_001n, "USD", "JPY", 1_502n],
  ] as const)("%s", (_label, amount, from, to, expected) => {
    expect(convertMinor(minor(amount), from, to, RATES)?.amount).toBe(expected);
  });

  it("rounds half away from zero for debts too", () => {
    const rates: FxRates = new Map([["COP", { ratePerUsd: new D("4000"), date: "2026-11-25" }]]);
    // 60 COP / 4000 = 0,015 USD = 1,5 cents
    expect(convertMinor(minor(6_000n), "COP", "USD", rates)?.amount).toBe(2n);
    expect(convertMinor(minor(-6_000n), "COP", "USD", rates)?.amount).toBe(-2n);
  });

  it("returns the amount unchanged for the same currency", () => {
    expect(convertMinor(minor(12_345n), "COP", "COP", new Map())).toEqual({
      amount: 12_345n,
      rateDate: null,
    });
  });

  it("carries the date of the rate it used", () => {
    expect(convertMinor(minor(10_000n), "EUR", "COP", RATES)?.rateDate).toBe("2026-11-24");
  });

  it("is null without a rate", () => {
    expect(convertMinor(minor(100n), "MXN", "COP", RATES)).toBeNull();
  });
});

describe("isRateStale", () => {
  it("is fresh up to 4 days old (a long weekend for the ECB)", () => {
    expect(isRateStale("2026-11-25", "2026-11-25")).toBe(false);
    expect(isRateStale("2026-11-21", "2026-11-25")).toBe(false);
  });

  it("is stale from 5 days old", () => {
    expect(isRateStale("2026-11-20", "2026-11-25")).toBe(true);
  });

  it("counts across month and year ends", () => {
    expect(isRateStale("2026-12-29", "2027-01-02")).toBe(false);
    expect(isRateStale("2026-12-28", "2027-01-02")).toBe(true);
  });

  it("accepts a custom limit", () => {
    expect(isRateStale("2026-11-24", "2026-11-25", 0)).toBe(true);
  });
});

describe("impliedRate", () => {
  // Units of the "in" currency per 1 unit of the "out" currency, in major units,
  // rounded half-up to the 10 decimals of transactions.fx_rate (SPEC §7).
  // Expected values computed independently with Python's decimal.
  it.each([
    // [label, out, outCurrency, in, inCurrency, expected]
    ["US$ 100 → $ 392.150 COP", 10_000n, "USD", 39_215_000n, "COP", "3921.5000000000"],
    ["$ 1.000.000 COP → US$ 278,39", 100_000_000n, "COP", 27_839n, "USD", "0.0002783900"],
    ["€ 100 → US$ 109,35", 10_000n, "EUR", 10_935n, "USD", "1.0935000000"],
    ["¥ 1.500 (no decimals) → US$ 10,00", 1_500n, "JPY", 1_000n, "USD", "0.0066666667"],
    ["US$ 10,00 → ¥ 1.500", 1_000n, "USD", 1_500n, "JPY", "150.0000000000"],
  ] as const)("%s", (_label, out, outCurrency, inAmount, inCurrency, expected) => {
    expect(impliedRate(minor(out), outCurrency, minor(inAmount), inCurrency)?.toFixed(10)).toBe(
      expected,
    );
  });

  it("is null when the rate rounds to zero at 10 decimals", () => {
    // $ 1.000.000.000.000 COP → US$ 0,01: 1e-14
    expect(impliedRate(minor(100_000_000_000_000n), "COP", minor(1n), "USD")).toBeNull();
  });

  it("is null when the rate doesn't fit numeric(20,10)", () => {
    // US$ 0,01 → ¥ 1.000.000.000: 1e11
    expect(impliedRate(minor(1n), "USD", minor(1_000_000_000n), "JPY")).toBeNull();
  });

  it("rejects amounts that aren't positive", () => {
    expect(() => impliedRate(minor(0n), "USD", minor(100n), "COP")).toThrow(RangeError);
    expect(() => impliedRate(minor(100n), "USD", minor(-100n), "COP")).toThrow(RangeError);
  });
});

describe("quotedRate", () => {
  it("quotes 1 unit of the out currency when it's worth more", () => {
    const quote = quotedRate(minor(10_000n), "USD", minor(39_215_000n), "COP");
    expect(quote.base).toBe("USD");
    expect(quote.quote).toBe("COP");
    expect(quote.rate.toFixed(2)).toBe("3921.50");
  });

  it("flips so the rate is ≥ 1 when sending the weaker currency", () => {
    // 1.000.000 / 278,39 = 3592,0830489600…
    const quote = quotedRate(minor(100_000_000n), "COP", minor(27_839n), "USD");
    expect(quote.base).toBe("USD");
    expect(quote.quote).toBe("COP");
    expect(quote.rate.toFixed(10)).toBe("3592.0830489601");
  });

  it("works from the amounts, not the rounded stored rate", () => {
    // ¥ 1.500 → US$ 10: exactly 150, not 1 / 0,0066666667
    const quote = quotedRate(minor(1_500n), "JPY", minor(1_000n), "USD");
    expect(quote).toMatchObject({ base: "USD", quote: "JPY" });
    expect(quote.rate.toString()).toBe("150");
  });
});
