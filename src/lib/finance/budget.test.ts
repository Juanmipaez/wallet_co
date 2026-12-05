import { describe, expect, it } from "vitest";

import {
  addMonths,
  assignedRollup,
  budgetMonths,
  budgetStart,
  isBudgetCashType,
  isMonth,
  monthEnd,
  monthOf,
  monthStart,
  ratesOnDate,
  toBaseAtDates,
  type DatedRateRow,
} from "./budget";
import { minor, type Minor } from "./money";

const m = (value: bigint): Minor => minor(value);

describe("isBudgetCashType", () => {
  it("counts cash, savings, checking and wallet accounts as money to assign", () => {
    expect(isBudgetCashType("savings")).toBe(true);
    expect(isBudgetCashType("wallet")).toBe(true);
    expect(isBudgetCashType("credit_card")).toBe(false);
    expect(isBudgetCashType("cdt")).toBe(false);
  });
});

describe("month helpers", () => {
  it("validates YYYY-MM months", () => {
    expect(isMonth("2026-12")).toBe(true);
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-1")).toBe(false);
    expect(isMonth("2026-12-01")).toBe(false);
  });

  it("takes the month of a date", () => {
    expect(monthOf("2026-12-05")).toBe("2026-12");
  });

  it("moves across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-05", -17)).toBe("2024-12");
  });

  it("gives the first and last day, leap years included", () => {
    expect(monthStart("2026-12")).toBe("2026-12-01");
    expect(monthEnd("2026-12")).toBe("2026-12-31");
    expect(monthEnd("2028-02")).toBe("2028-02-29");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
  });

  it("starts the budget at the earliest of the first budget month and the viewed month", () => {
    expect(budgetStart(null, "2026-12")).toBe("2026-12");
    expect(budgetStart("2026-10", "2026-12")).toBe("2026-10");
    expect(budgetStart("2026-12", "2026-11")).toBe("2026-11");
  });
});

// Made-up rates: COP per USD on a few days.
const ROWS: DatedRateRow[] = [
  { quote: "COP", ratePerUsd: "4000", date: "2026-11-28" },
  { quote: "COP", ratePerUsd: "4100", date: "2026-12-10" },
  { quote: "EUR", ratePerUsd: "0.9", date: "2026-12-01" },
];

describe("ratesOnDate", () => {
  it("uses each currency's last rate on or before the date", () => {
    const rates = ratesOnDate(ROWS, "2026-12-09");
    expect(rates.get("COP")?.ratePerUsd.toString()).toBe("4000");
    expect(rates.get("COP")?.date).toBe("2026-11-28");
    expect(rates.get("EUR")?.ratePerUsd.toString()).toBe("0.9");
  });

  it("switches to a new rate on its day", () => {
    expect(ratesOnDate(ROWS, "2026-12-10").get("COP")?.ratePerUsd.toString()).toBe("4100");
  });

  it("leaves out currencies with no rate yet", () => {
    const rates = ratesOnDate(ROWS, "2026-11-30");
    expect(rates.has("COP")).toBe(true);
    expect(rates.has("EUR")).toBe(false);
  });
});

describe("toBaseAtDates", () => {
  it("adds base-currency amounts exactly", () => {
    const result = toBaseAtDates(
      [
        { date: "2026-12-01", currency: "COP", amount: m(400_000_000n) },
        { date: "2026-12-02", currency: "COP", amount: m(500_000n) },
      ],
      "COP",
      ROWS,
    );
    expect(result).toEqual({ total: 400_500_000n, missing: [] });
  });

  it("converts each amount at its date's rate", () => {
    // US$100 on 9 Dec at 4.000 = 400.000; US$100 on 10 Dec at 4.100 = 410.000.
    const result = toBaseAtDates(
      [
        { date: "2026-12-09", currency: "USD", amount: m(10_000n) },
        { date: "2026-12-10", currency: "USD", amount: m(10_000n) },
      ],
      "COP",
      ROWS,
    );
    expect(result.total).toBe(81_000_000n);
  });

  it("rounds once per day and currency, not per transaction", () => {
    // Three US$0,01 on one day at 4.000,5 COP/USD: 120,015 → 120,02 COP rounded
    // once, not 40,005 → 40,01 three times (120,03).
    const rows: DatedRateRow[] = [{ quote: "COP", ratePerUsd: "4000.5", date: "2026-12-01" }];
    const one = { date: "2026-12-01", currency: "USD", amount: m(1n) };
    expect(toBaseAtDates([one, one, one], "COP", rows).total).toBe(12_002n);
  });

  it("reports currencies it can't convert and leaves them out", () => {
    const result = toBaseAtDates(
      [
        { date: "2026-12-01", currency: "COP", amount: m(100n) },
        { date: "2026-12-01", currency: "MXN", amount: m(500n) },
        { date: "2026-11-01", currency: "EUR", amount: m(500n) },
      ],
      "COP",
      ROWS,
    );
    expect(result).toEqual({ total: 100n, missing: ["EUR", "MXN"] });
  });
});

describe("budgetMonths", () => {
  // The plan's example (#52): savings opened 1 Nov with 2.000.000, a 300.000
  // expense in Nov, budget starts in Dec.
  it("follows the #52 example", () => {
    const months = budgetMonths({
      start: "2026-12",
      through: "2027-01",
      startingMoney: m(170_000_000n),
      // 4.000.000 salary + 5.000 interest + US$100 at 4.000.
      received: new Map([["2026-12", m(440_500_000n)]]),
      // Mercado 1.000.000 + Arriendo 1.500.000.
      assigned: new Map([["2026-12", m(250_000_000n)]]),
    });
    expect(months).toEqual([
      {
        month: "2026-12",
        carryover: 170_000_000n,
        received: 440_500_000n,
        assigned: 250_000_000n,
        toAssign: 360_500_000n,
      },
      { month: "2027-01", carryover: 360_500_000n, received: 0n, assigned: 0n, toAssign: 360_500_000n },
    ]);
  });

  it("goes negative when more is assigned than there is", () => {
    const [december] = budgetMonths({
      start: "2026-12",
      through: "2026-12",
      startingMoney: m(0n),
      received: new Map([["2026-12", m(100n)]]),
      assigned: new Map([["2026-12", m(150n)]]),
    });
    expect(december?.toAssign).toBe(-50n);
  });

  it("carries a negative To assign into the next month", () => {
    const months = budgetMonths({
      start: "2026-11",
      through: "2026-12",
      startingMoney: m(0n),
      received: new Map([["2026-12", m(100n)]]),
      assigned: new Map([["2026-11", m(30n)]]),
    });
    expect(months.map((month) => month.toAssign)).toEqual([-30n, 70n]);
  });

  it("ignores months outside the range", () => {
    const months = budgetMonths({
      start: "2026-12",
      through: "2026-12",
      startingMoney: m(10n),
      received: new Map([
        ["2026-11", m(999n)],
        ["2027-01", m(999n)],
      ]),
      assigned: new Map([["2027-01", m(5n)]]),
    });
    expect(months).toHaveLength(1);
    expect(months[0]?.toAssign).toBe(10n);
  });

  it("is empty when the range is backwards", () => {
    expect(
      budgetMonths({
        start: "2026-12",
        through: "2026-11",
        startingMoney: m(0n),
        received: new Map(),
        assigned: new Map(),
      }),
    ).toEqual([]);
  });
});

describe("assignedRollup", () => {
  const categories = [
    { id: "food", parentId: null },
    { id: "market", parentId: "food" },
    { id: "restaurants", parentId: "food" },
    { id: "rent", parentId: null },
  ];

  it("adds children's amounts to their parent's own amount", () => {
    const rollup = assignedRollup(
      categories,
      new Map([
        ["food", m(100n)],
        ["market", m(50n)],
        ["restaurants", m(25n)],
      ]),
    );
    expect(rollup.get("food")).toEqual({ own: 100n, total: 175n });
    expect(rollup.get("market")).toEqual({ own: 50n, total: 50n });
    expect(rollup.get("rent")).toEqual({ own: 0n, total: 0n });
  });

  it("works when only children have money", () => {
    const rollup = assignedRollup(categories, new Map([["market", m(50n)]]));
    expect(rollup.get("food")).toEqual({ own: 0n, total: 50n });
  });
});
