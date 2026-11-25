import { describe, expect, it } from "vitest";

import { minor } from "@/lib/finance/money";

import { formatCurrencyList, formatRateDate, totalNotes } from "./notes";

const TODAY = "2026-11-25";

describe("totalNotes", () => {
  it("says which currencies were converted and the oldest rate date", () => {
    const notes = totalNotes(
      {
        total: minor(0n),
        converted: [
          { currency: "EUR", rateDate: "2026-11-24" },
          { currency: "USD", rateDate: "2026-11-25" },
        ],
        missing: [],
      },
      TODAY,
    );
    expect(notes).toEqual({
      converted: { currencies: ["EUR", "USD"], date: "2026-11-24" },
      stale: null,
      missing: [],
    });
  });

  it("splits out rates older than 4 days", () => {
    const notes = totalNotes(
      {
        total: minor(0n),
        converted: [
          { currency: "EUR", rateDate: "2026-11-10" },
          { currency: "USD", rateDate: "2026-11-25" },
        ],
        missing: ["MXN"],
      },
      TODAY,
    );
    expect(notes).toEqual({
      converted: { currencies: ["USD"], date: "2026-11-25" },
      stale: { currencies: ["EUR"], date: "2026-11-10" },
      missing: ["MXN"],
    });
  });

  it("has nothing to say when everything is in the base currency", () => {
    expect(totalNotes({ total: minor(5n), converted: [], missing: [] }, TODAY)).toEqual({
      converted: null,
      stale: null,
      missing: [],
    });
  });
});

describe("formatCurrencyList", () => {
  it("joins codes the way each language does", () => {
    expect(formatCurrencyList(["EUR", "USD"], "es-CO")).toBe("EUR y USD");
    expect(formatCurrencyList(["EUR", "USD"], "en")).toBe("EUR and USD");
    expect(formatCurrencyList(["USD"], "es-CO")).toBe("USD");
  });
});

describe("formatRateDate", () => {
  it("is short, with the year only when it isn't this year's", () => {
    expect(formatRateDate("2026-11-24", TODAY, "es-CO")).toBe("24 de nov");
    expect(formatRateDate("2025-12-31", TODAY, "es-CO")).toBe("31 de dic de 2025");
    expect(formatRateDate("2026-11-24", TODAY, "en")).toBe("Nov 24");
  });
});
