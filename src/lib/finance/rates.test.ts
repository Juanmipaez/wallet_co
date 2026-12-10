import { describe, expect, it } from "vitest";

import { D } from "./decimal";
import {
  eaToDaily,
  eaToMonthly,
  eaToMv,
  formatPercent,
  mvToEa,
  parsePercent,
  rateOn,
  type RatePeriod,
} from "./rates";

describe("eaToDaily", () => {
  it("converts 9,35 % E.A. with a 365-day year (SPEC §6.2 fixture)", () => {
    // (1 + 0.0935)^(1/365) − 1
    expect(eaToDaily(new D("0.0935"), 365).toFixed(12)).toBe("0.000244916456");
  });

  it("gives ≈ 489,83 COP a day on 2.000.000 COP (SPEC §6.2)", () => {
    const daily = eaToDaily(new D("0.0935"), 365).times(2_000_000);
    expect(daily.toFixed(2)).toBe("489.83");
  });

  it("uses the day count: a 360-day year gives a higher daily rate", () => {
    expect(eaToDaily(new D("0.0935"), 360).toFixed(12)).toBe("0.000248318496");
  });

  it("compounds back to the E.A. rate over the year", () => {
    const daily = eaToDaily(new D("0.2921"), 365);
    expect(daily.plus(1).pow(365).minus(1).toFixed(12)).toBe("0.292100000000");
  });

  it("is 0 for a 0 % rate", () => {
    expect(eaToDaily(new D(0), 365).isZero()).toBe(true);
  });
});

describe("eaToMonthly / eaToMv", () => {
  it("converts 9,35 % E.A. to a monthly rate", () => {
    expect(eaToMonthly(new D("0.0935")).toFixed(12)).toBe("0.007476440146");
  });

  it("gives BBVA's 29,21 % E.A. as ≈ 2,16 % M.V.", () => {
    expect(eaToMv(new D("0.2921")).toFixed(10)).toBe("0.0215853991");
  });

  it("M.V. is the monthly periodic rate, the same as eaToMonthly", () => {
    const ea = new D("0.1834");
    expect(eaToMv(ea).equals(eaToMonthly(ea))).toBe(true);
  });
});

describe("mvToEa", () => {
  it("compounds a monthly rate over 12 months", () => {
    // 1.0216^12 − 1
    expect(mvToEa(new D("0.0216")).toFixed(10)).toBe("0.2923216233");
  });

  it("round-trips with eaToMv", () => {
    for (const value of ["0", "0.0935", "0.2921", "0.5"]) {
      const ea = new D(value);
      expect(mvToEa(eaToMv(ea)).toFixed(20)).toBe(ea.toFixed(20));
    }
  });
});

describe("rateOn", () => {
  const history: RatePeriod[] = [
    { rateEa: new D("0.11"), effectiveFrom: "2026-10-15" },
    { rateEa: new D("0.0935"), effectiveFrom: "2026-09-01" },
    { rateEa: new D("0.1"), effectiveFrom: "2026-10-01" },
  ];

  it("returns the latest rate that started on or before the date, in any input order", () => {
    expect(rateOn(history, "2026-10-14")?.toString()).toBe("0.1");
    expect(rateOn(history, "2026-12-31")?.toString()).toBe("0.11");
  });

  it("applies a rate from its effective day itself", () => {
    expect(rateOn(history, "2026-10-15")?.toString()).toBe("0.11");
    expect(rateOn(history, "2026-09-01")?.toString()).toBe("0.0935");
  });

  it("is null before the first rate or with no history", () => {
    expect(rateOn(history, "2026-08-31")).toBeNull();
    expect(rateOn([], "2026-10-01")).toBeNull();
  });
});

describe("parsePercent", () => {
  it("parses a typed percentage into a fraction", () => {
    expect(parsePercent("9,35")?.toString()).toBe("0.0935");
    expect(parsePercent("9.35")?.toString()).toBe("0.0935");
    expect(parsePercent(" 29,21 % ")?.toString()).toBe("0.2921");
    expect(parsePercent("12")?.toString()).toBe("0.12");
    expect(parsePercent("0")?.toString()).toBe("0");
  });

  it("accepts up to 6 decimals (8 as a fraction, the column's precision)", () => {
    expect(parsePercent("2,158540")?.toString()).toBe("0.0215854");
    expect(parsePercent("2,1585399")).toBeNull();
  });

  it("rejects anything that isn't a plain non-negative number", () => {
    for (const input of ["", "-5", "abc", "9,3,5", "1.000,5", "5%%", ","]) {
      expect(parsePercent(input), input).toBeNull();
    }
  });
});

describe("formatPercent", () => {
  it("shows a fraction as a percentage in the locale", () => {
    expect(formatPercent(new D("0.0935"), "es-CO")).toBe("9,35%");
    expect(formatPercent(new D("0.0935"), "en")).toBe("9.35%");
  });

  it("shows at most 2 decimals and drops trailing zeros", () => {
    expect(formatPercent(new D("0.0215853991"), "es-CO")).toBe("2,16%");
    expect(formatPercent(new D("0.12"), "es-CO")).toBe("12%");
  });

  it("shows more decimals when asked, for a daily rate", () => {
    expect(formatPercent(eaToDaily(new D("0.0935"), 365), "es-CO", 6)).toBe("0,024492%");
  });
});
