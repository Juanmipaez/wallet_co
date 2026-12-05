import { describe, expect, it } from "vitest";

import {
  addMonths,
  categoryProgress,
  daysLeftInMonth,
  expectedCover,
  expectedDueSoon,
  flexibleLeft,
  parentRollup,
  relyingCategories,
  safeToSpend,
  spentByCategory,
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

describe("parentRollup", () => {
  const categories = [
    { id: "food", parentId: null },
    { id: "market", parentId: "food" },
    { id: "restaurants", parentId: "food" },
    { id: "rent", parentId: null },
  ];

  it("adds children's amounts to their parent's own amount", () => {
    const rollup = parentRollup(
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
    const rollup = parentRollup(categories, new Map([["market", m(50n)]]));
    expect(rollup.get("food")).toEqual({ own: 0n, total: 50n });
  });
});

describe("spentByCategory", () => {
  const row = (categoryId: string | null, kind: string, amount: bigint, currency = "COP", date = "2026-12-05") => ({
    categoryId,
    kind,
    date,
    currency,
    amount: m(amount),
  });

  it("adds each category's expenses as positive amounts", () => {
    // Mercado: 120.000 + 45.500.
    const result = spentByCategory(
      [row("market", "expense", -12_000_000n), row("market", "expense", -4_550_000n)],
      "other",
      "COP",
      ROWS,
    );
    expect(result.spent.get("market")).toBe(16_550_000n);
    expect(result.missing).toEqual([]);
  });

  it("counts GMF and card interest in their category", () => {
    const result = spentByCategory(
      [row("fees", "fee", -40_000n), row("fees", "installment_interest", -689_200n)],
      "other",
      "COP",
      ROWS,
    );
    expect(result.spent.get("fees")).toBe(729_200n);
  });

  it("ignores transfers, adjustments and income", () => {
    const result = spentByCategory(
      [
        row(null, "transfer", -50_000_000n),
        row("adjust", "adjustment", -1_000_000n),
        row("salary", "income", 400_000_000n),
        row("savings", "interest", 500_000n),
      ],
      "other",
      "COP",
      ROWS,
    );
    expect(result.spent.size).toBe(0);
  });

  it("converts at the purchase date's rate", () => {
    // US$25 card purchase on 9 Dec at 4.000 COP/USD = 100.000.
    const result = spentByCategory([row("travel", "expense", -2_500n, "USD", "2026-12-09")], "other", "COP", ROWS);
    expect(result.spent.get("travel")).toBe(10_000_000n);
  });

  it("puts expenses without a category in the fallback one", () => {
    const result = spentByCategory([row(null, "expense", -100n)], "other", "COP", ROWS);
    expect(result.spent.get("other")).toBe(100n);
  });

  it("reports currencies without a rate and leaves them out", () => {
    const result = spentByCategory([row("travel", "expense", -100n, "MXN")], "other", "COP", ROWS);
    expect(result.spent.get("travel")).toBe(0n);
    expect(result.missing).toEqual(["MXN"]);
  });
});

describe("categoryProgress", () => {
  it("is what's left of the assigned money", () => {
    expect(categoryProgress(m(30_000_000n), m(16_550_000n))).toEqual({
      assigned: 30_000_000n,
      spent: 16_550_000n,
      left: 13_450_000n,
      percent: 55,
    });
  });

  it("goes negative and caps the bar when overspent", () => {
    expect(categoryProgress(m(10_000_000n), m(13_000_000n))).toEqual({
      assigned: 10_000_000n,
      spent: 13_000_000n,
      left: -3_000_000n,
      percent: 100,
    });
  });

  it("is a full bar when there's spending but nothing assigned", () => {
    expect(categoryProgress(m(0n), m(500n)).percent).toBe(100);
    expect(categoryProgress(m(0n), m(500n)).left).toBe(-500n);
  });

  it("is an empty bar with nothing assigned or spent", () => {
    expect(categoryProgress(m(0n), m(0n))).toEqual({ assigned: 0n, spent: 0n, left: 0n, percent: 0 });
  });

  it("rounds the bar down, so it's only full when all is spent", () => {
    expect(categoryProgress(m(1_000n), m(999n)).percent).toBe(99);
  });
});

describe("parentRollup with spending", () => {
  it("adds children's spending to the parent's own", () => {
    const rollup = parentRollup(
      [
        { id: "food", parentId: null },
        { id: "market", parentId: "food" },
        { id: "restaurants", parentId: "food" },
      ],
      new Map([
        ["food", m(1_000n)],
        ["market", m(16_550_000n)],
        ["restaurants", m(4_000_000n)],
      ]),
    );
    expect(rollup.get("food")?.total).toBe(20_551_000n);
  });
});

describe("expectedCover (#54)", () => {
  it("covers nothing when To assign isn't negative", () => {
    expect(expectedCover(m(50_000_00n), m(1_000_000_00n))).toEqual({ covered: 0n, short: 0n });
    expect(expectedCover(m(0n), m(1_000_000_00n))).toEqual({ covered: 0n, short: 0n });
  });

  it("covers the whole shortfall when enough money is expected", () => {
    // Assigned $300.000 more than there is, $1.000.000 expected.
    expect(expectedCover(m(-300_000_00n), m(1_000_000_00n))).toEqual({ covered: 300_000_00n, short: 0n });
  });

  it("covers part of it and leaves the rest short", () => {
    expect(expectedCover(m(-300_000_00n), m(200_000_00n))).toEqual({ covered: 200_000_00n, short: 100_000_00n });
  });

  it("is all short with nothing expected", () => {
    expect(expectedCover(m(-300_000_00n), m(0n))).toEqual({ covered: 0n, short: 300_000_00n });
  });
});

describe("relyingCategories (#54)", () => {
  const assignments = [
    { categoryId: "rent", amount: m(1_200_000_00n), updatedAt: "2026-12-01T10:00:00Z" },
    { categoryId: "food", amount: m(600_000_00n), updatedAt: "2026-12-03T10:00:00Z" },
    { categoryId: "fun", amount: m(150_000_00n), updatedAt: "2026-12-04T10:00:00Z" },
  ];

  it("marks nothing when nothing is covered by expected money", () => {
    expect(relyingCategories(assignments, m(0n))).toEqual(new Set());
  });

  it("marks the most recently assigned category first", () => {
    expect(relyingCategories(assignments, m(100_000_00n))).toEqual(new Set(["fun"]));
    expect(relyingCategories(assignments, m(150_000_00n))).toEqual(new Set(["fun"]));
  });

  it("goes back in time until the covered money is used up", () => {
    // $150.000 from "fun", the other $50.000 from "food".
    expect(relyingCategories(assignments, m(200_000_00n))).toEqual(new Set(["fun", "food"]));
    expect(relyingCategories(assignments, m(5_000_000_00n))).toEqual(new Set(["fun", "food", "rent"]));
  });

  it("doesn't depend on the order it's given and breaks ties by category id", () => {
    const tied = [
      { categoryId: "b", amount: m(10n), updatedAt: "2026-12-04T10:00:00Z" },
      { categoryId: "a", amount: m(10n), updatedAt: "2026-12-04T10:00:00Z" },
    ];
    expect(relyingCategories(tied, m(10n))).toEqual(new Set(["a"]));
    expect(relyingCategories([...tied].reverse(), m(10n))).toEqual(new Set(["a"]));
    expect(relyingCategories([...assignments].reverse(), m(100_000_00n))).toEqual(new Set(["fun"]));
  });
});

describe("flexibleLeft (#55)", () => {
  const amounts = (entries: Record<string, bigint>) =>
    new Map(Object.entries(entries).map(([id, value]) => [id, m(value)]));
  const transport = { id: "transport", parentId: null, isFixed: false };
  const taxi = { id: "taxi", parentId: "transport", isFixed: false };
  const food = { id: "food", parentId: null, isFixed: false };
  const rent = { id: "rent", parentId: null, isFixed: true };

  it("lets money assigned to a parent cover its children's spending, like the row's bar", () => {
    // $600.000 assigned to Transporte, $100.000 spent in Taxi y apps: $500.000 left.
    const left = flexibleLeft([transport, taxi], amounts({ transport: 600_000_00n }), amounts({ taxi: 100_000_00n }));
    expect(left).toBe(500_000_00n);
  });

  it("doesn't let an overspent group eat into another group's money", () => {
    const left = flexibleLeft(
      [transport, taxi, food],
      amounts({ transport: 100_000_00n, food: 200_000_00n }),
      amounts({ taxi: 150_000_00n, food: 50_000_00n }),
    );
    expect(left).toBe(150_000_00n);
  });

  it("counts a flexible group with spending and nothing assigned as 0", () => {
    expect(flexibleLeft([food], amounts({}), amounts({ food: 80_000_00n }))).toBe(0n);
  });

  it("leaves out fixed categories, their money and their spending", () => {
    const left = flexibleLeft(
      [rent, food],
      amounts({ rent: 1_500_000_00n, food: 600_000_00n }),
      amounts({ rent: 1_500_000_00n, food: 100_000_00n }),
    );
    expect(left).toBe(500_000_00n);
  });

  it("leaves out a fixed child under a flexible parent", () => {
    const home = { id: "home", parentId: null, isFixed: false };
    const utilities = { id: "utilities", parentId: "home", isFixed: true };
    const left = flexibleLeft(
      [home, utilities],
      amounts({ home: 300_000_00n, utilities: 200_000_00n }),
      amounts({ home: 50_000_00n, utilities: 250_000_00n }),
    );
    expect(left).toBe(250_000_00n);
  });

  it("counts a flexible child under a fixed parent", () => {
    const housing = { id: "housing", parentId: null, isFixed: true };
    const decor = { id: "decor", parentId: "housing", isFixed: false };
    const left = flexibleLeft(
      [housing, decor],
      amounts({ housing: 1_000_000_00n, decor: 100_000_00n }),
      amounts({ housing: 1_000_000_00n, decor: 30_000_00n }),
    );
    expect(left).toBe(70_000_00n);
  });

  it("doesn't depend on the order of the categories", () => {
    const left = flexibleLeft([taxi, transport], amounts({ transport: 600_000_00n }), amounts({ taxi: 100_000_00n }));
    expect(left).toBe(500_000_00n);
  });

  it("treats a child whose parent isn't listed as its own group", () => {
    const left = flexibleLeft([taxi], amounts({ taxi: 50_000_00n }), amounts({ taxi: 20_000_00n }));
    expect(left).toBe(30_000_00n);
  });
});

describe("daysLeftInMonth (#55)", () => {
  it("counts today and the rest of the month", () => {
    expect(daysLeftInMonth("2026-12", "2026-12-05")).toBe(27);
    expect(daysLeftInMonth("2026-12", "2026-12-01")).toBe(31);
  });

  it("is 1 on the last day", () => {
    expect(daysLeftInMonth("2026-12", "2026-12-31")).toBe(1);
    expect(daysLeftInMonth("2028-02", "2028-02-29")).toBe(1);
  });

  it("is null when today isn't in the month", () => {
    expect(daysLeftInMonth("2026-11", "2026-12-05")).toBeNull();
    expect(daysLeftInMonth("2027-01", "2026-12-05")).toBeNull();
  });
});

describe("safeToSpend (#55)", () => {
  it("splits the flexible money left over the days left, today included", () => {
    // $540.000 left on 5 Dec: 27 days, $20.000 a day.
    expect(safeToSpend({ month: "2026-12", today: "2026-12-05", flexibleLeft: m(540_000_00n), short: m(0n) })).toEqual(
      { available: 540_000_00n, daysLeft: 27, perDay: 20_000_00n },
    );
  });

  it("is everything left on the last day of the month", () => {
    expect(safeToSpend({ month: "2026-12", today: "2026-12-31", flexibleLeft: m(75_000_00n), short: m(0n) })).toEqual({
      available: 75_000_00n,
      daysLeft: 1,
      perDay: 75_000_00n,
    });
  });

  it("rounds down, so it never says more than there is", () => {
    const result = safeToSpend({ month: "2026-12", today: "2026-12-29", flexibleLeft: m(100n), short: m(0n) });
    expect(result?.perDay).toBe(33n);
  });

  it("takes out assigned money that isn't there or expected", () => {
    const result = safeToSpend({
      month: "2026-12",
      today: "2026-12-22",
      flexibleLeft: m(500_000_00n),
      short: m(200_000_00n),
    });
    expect(result).toEqual({ available: 300_000_00n, daysLeft: 10, perDay: 30_000_00n });
  });

  it("is 0, never negative, when the shortfall is bigger than what's left", () => {
    const result = safeToSpend({
      month: "2026-12",
      today: "2026-12-22",
      flexibleLeft: m(100_000_00n),
      short: m(200_000_00n),
    });
    expect(result).toEqual({ available: 0n, daysLeft: 10, perDay: 0n });
  });

  it("is null for a month other than today's", () => {
    expect(safeToSpend({ month: "2027-01", today: "2026-12-05", flexibleLeft: m(100n), short: m(0n) })).toBeNull();
  });
});

describe("expectedDueSoon (#61)", () => {
  type Item = { id: string; date: string; status: "expected" | "received" | "cancelled" };
  const item = (id: string, date: string, status: Item["status"] = "expected"): Item => ({ id, date, status });
  const today = "2026-12-05";

  it("keeps pending items dated up to `days` from today, overdue ones included", () => {
    const items = [
      item("overdue", "2026-11-20"),
      item("today", "2026-12-05"),
      item("day7", "2026-12-12"),
      item("day8", "2026-12-13"),
    ];
    expect(expectedDueSoon(items, today, 7).map((i) => i.id)).toEqual(["overdue", "today", "day7"]);
  });

  it("leaves out received and cancelled items, even overdue ones", () => {
    const items = [item("received", "2026-12-01", "received"), item("cancelled", "2026-12-03", "cancelled")];
    expect(expectedDueSoon(items, today, 7)).toEqual([]);
  });

  it("sorts oldest first, so overdue items come first, keeping the order of same-day items", () => {
    const items = [item("soon", "2026-12-08"), item("a", "2026-11-30"), item("b", "2026-11-30"), item("late", "2026-11-01")];
    expect(expectedDueSoon(items, today, 7).map((i) => i.id)).toEqual(["late", "a", "b", "soon"]);
  });

  it("crosses month and year ends", () => {
    const items = [item("jan", "2027-01-03"), item("jan-late", "2027-01-04")];
    expect(expectedDueSoon(items, "2026-12-28", 6).map((i) => i.id)).toEqual(["jan"]);
  });

  it("with 0 days keeps only today and overdue items", () => {
    const items = [item("today", today), item("tomorrow", "2026-12-06")];
    expect(expectedDueSoon(items, today, 0).map((i) => i.id)).toEqual(["today"]);
  });
});
