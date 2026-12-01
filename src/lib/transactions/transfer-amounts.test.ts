import { describe, expect, it } from "vitest";

import { D } from "@/lib/finance/decimal";
import {
  formatRate,
  ratesFromRows,
  suggestReceived,
  typedRate,
} from "@/lib/transactions/transfer-amounts";

// Made-up but realistic rates per USD.
const RATES = ratesFromRows([
  { quote: "COP", ratePerUsd: "3921.5", date: "2026-11-30" },
  { quote: "EUR", ratePerUsd: "0.9", date: "2026-11-27" },
]);

describe("ratesFromRows", () => {
  it("builds exact Decimal rates keyed by currency", () => {
    expect(RATES.get("COP")).toEqual({ ratePerUsd: new D("3921.5"), date: "2026-11-30" });
    expect(RATES.size).toBe(2);
  });
});

describe("suggestReceived", () => {
  it("converts the typed amount at the stored rate, as editable text", () => {
    // US$ 100 × 3.921,5 = $ 392.150
    expect(suggestReceived("100", "USD", "COP", RATES)).toBe("392.150");
  });

  it("reads pad expressions like the amount field does", () => {
    // 1.000.000 COP / 3.921,5 = 255,00…  → US$ 255,00
    expect(suggestReceived("500k+500k", "COP", "USD", RATES)).toBe("255,00");
  });

  it("is empty when there's nothing to convert", () => {
    expect(suggestReceived("", "USD", "COP", RATES)).toBe("");
    expect(suggestReceived("abc", "USD", "COP", RATES)).toBe("");
    expect(suggestReceived("100", "USD", "JPY", RATES)).toBe(""); // no JPY rate
    expect(suggestReceived("100", "COP", "COP", RATES)).toBe(""); // not cross-currency
  });
});

describe("typedRate", () => {
  it("quotes the rate implied by the two typed amounts", () => {
    expect(typedRate("100", "392.150", "USD", "COP")).toEqual({
      base: "USD",
      quote: "COP",
      rate: new D("3921.5"),
    });
  });

  it("is null until both amounts are valid", () => {
    expect(typedRate("100", "", "USD", "COP")).toBeNull();
    expect(typedRate("", "392.150", "USD", "COP")).toBeNull();
    expect(typedRate("100", "0", "USD", "COP")).toBeNull();
  });
});

describe("formatRate", () => {
  it("shows 2 decimals for big rates and 4 for small ones", () => {
    expect(formatRate(new D("3921.5"), "es-CO")).toBe("3.921,50");
    expect(formatRate(new D("1.09351"), "es-CO")).toBe("1,0935");
    expect(formatRate(new D("3921.5"), "en")).toBe("3,921.50");
  });
});
