import { describe, expect, it } from "vitest";

import { eachDay } from "./dates";
import { D } from "./decimal";
import { minor } from "./money";
import { eaToDaily, type RatePeriod } from "./rates";
import {
  dailySavingsInterest,
  savingsInterestDay,
  savingsInterestKey,
  type SavingsInterestInput,
} from "./savings";

/** 2.000.000 COP at 9,35 % E.A. from 2026-11-01 (SPEC §6.2 fixture). */
function input(overrides: Partial<SavingsInterestInput> = {}): SavingsInterestInput {
  return {
    openingBalance: minor(200_000_000n),
    openingDate: "2026-11-01",
    dayCount: 365,
    rates: [{ rateEa: new D("0.0935"), effectiveFrom: "2026-11-01" }],
    flows: [],
    posted: [],
    through: "2026-11-01",
    ...overrides,
  };
}

const amounts = (postings: ReturnType<typeof dailySavingsInterest>) =>
  postings.map((posting) => [posting.date, posting.amount]);

describe("savingsInterestKey", () => {
  it("is interest:<accrual day>", () => {
    expect(savingsInterestKey("2026-11-01")).toBe("interest:2026-11-01");
  });
});

describe("dailySavingsInterest", () => {
  it("posts ≈ 489,83 COP for one day on 2.000.000 COP at 9,35 % E.A. (SPEC §6.2)", () => {
    // 200.000.000 × 0,000244916456 = 48.983,29 minor units → 48.983
    expect(dailySavingsInterest(input())).toEqual([
      { date: "2026-11-01", amount: 48_983n, engineKey: "interest:2026-11-01" },
    ]);
  });

  it("compounds daily and carries the rounding remainder", () => {
    // day 1: 48.983,2912            → 48.983, carry +0,2912
    // day 2: 48.995,2879 + 0,2912   → 48.996, carry −0,4209 (balance now has day 1)
    // day 3: 49.007,2879 − 0,4209   → 49.007
    expect(amounts(dailySavingsInterest(input({ through: "2026-11-03" })))).toEqual([
      ["2026-11-01", 48_983n],
      ["2026-11-02", 48_996n],
      ["2026-11-03", 49_007n],
    ]);
  });

  it("catches up a 10-day gap after the last posting with 10 postings", () => {
    const first = dailySavingsInterest(input({ through: "2026-11-05" }));
    const caughtUp = dailySavingsInterest(
      input({
        posted: first.map(({ date, amount }) => ({ date, amount })),
        through: "2026-11-15",
      }),
    );
    expect(caughtUp.map((posting) => posting.date)).toEqual(eachDay("2026-11-06", "2026-11-15"));
    // Same result as posting all 15 days in one run.
    const allAtOnce = dailySavingsInterest(input({ through: "2026-11-15" }));
    expect([...first, ...caughtUp]).toEqual(allAtOnce);
  });

  it("uses the rate in effect each day when it changes mid-month", () => {
    const rates: RatePeriod[] = [
      { rateEa: new D("0.0935"), effectiveFrom: "2026-11-01" },
      { rateEa: new D("0.0825"), effectiveFrom: "2026-11-16" },
    ];
    const postings = dailySavingsInterest(input({ rates, through: "2026-11-16" }));
    // day 15 at 9,35 %: 49.151,5143 → 49.151; day 16 at 8,25 %: 43.601,9458 → 43.602
    expect(amounts(postings.slice(-2))).toEqual([
      ["2026-11-15", 49_151n],
      ["2026-11-16", 43_602n],
    ]);
  });

  it("uses a 360-day year when the account says so", () => {
    // 200.000.000 × 0,000248318496 = 49.663,70 → 49.664
    expect(amounts(dailySavingsInterest(input({ dayCount: 360 })))).toEqual([["2026-11-01", 49_664n]]);
  });

  it("doesn't drift: 90 rounded postings add up to the unrounded interest within 1 minor unit", () => {
    // 2026-11-01 … 2027-01-29 = 30 + 31 + 29 days.
    const postings = dailySavingsInterest(input({ through: "2027-01-29" }));
    expect(postings).toHaveLength(90);
    // Unrounded interest on the same balances (each day's balance includes the earlier postings).
    const daily = eaToDaily(new D("0.0935"), 365);
    let balance = new D(200_000_000);
    let exact = new D(0);
    let posted = 0n;
    for (const posting of postings) {
      exact = exact.plus(balance.times(daily));
      posted += posting.amount;
      balance = balance.plus(posting.amount.toString());
    }
    expect(exact.minus(posted.toString()).abs().lte(1)).toBe(true);
  });

  it("posts nothing while the rounded amount is 0, but keeps the remainder", () => {
    // 10 COP a day earns 0,2449 minor units: 0 → 0 → 1 (0,7347) → 0
    const postings = dailySavingsInterest(input({ openingBalance: minor(1_000n), through: "2026-11-04" }));
    expect(amounts(postings)).toEqual([["2026-11-03", 1n]]);
  });

  it("counts a day's deposits and withdrawals in that day's closing balance", () => {
    const postings = dailySavingsInterest(
      input({
        openingBalance: minor(0n),
        flows: [
          { date: "2026-11-02", amount: minor(200_000_000n) },
          { date: "2026-11-03", amount: minor(-200_048_983n) },
        ],
        through: "2026-11-03",
      }),
    );
    // Nothing on day 1 (balance 0), 48.983 on day 2, nothing on day 3 (back to 0).
    expect(amounts(postings)).toEqual([["2026-11-02", 48_983n]]);
  });

  it("adds up several flows on the same day", () => {
    const split = dailySavingsInterest(
      input({
        openingBalance: minor(0n),
        flows: [
          { date: "2026-11-01", amount: minor(150_000_000n) },
          { date: "2026-11-01", amount: minor(50_000_000n) },
        ],
      }),
    );
    expect(amounts(split)).toEqual([["2026-11-01", 48_983n]]);
  });

  it("posts nothing on days with a zero or negative balance", () => {
    expect(dailySavingsInterest(input({ openingBalance: minor(0n), through: "2026-11-05" }))).toEqual([]);
    expect(dailySavingsInterest(input({ openingBalance: minor(-500_000n), through: "2026-11-05" }))).toEqual([]);
  });

  it("posts nothing at a 0 % rate", () => {
    const rates = [{ rateEa: new D("0"), effectiveFrom: "2026-11-01" }];
    expect(dailySavingsInterest(input({ rates, through: "2026-11-05" }))).toEqual([]);
  });

  it("starts at the later of the opening date and the first rate", () => {
    const lateRate = [{ rateEa: new D("0.0935"), effectiveFrom: "2026-11-03" }];
    expect(dailySavingsInterest(input({ rates: lateRate, through: "2026-11-03" })).map((p) => p.date)).toEqual([
      "2026-11-03",
    ]);
    const earlyRate = [{ rateEa: new D("0.0935"), effectiveFrom: "2026-10-01" }];
    expect(dailySavingsInterest(input({ rates: earlyRate, through: "2026-11-01" })).map((p) => p.date)).toEqual([
      "2026-11-01",
    ]);
  });

  it("posts nothing without a rate or before the start", () => {
    expect(dailySavingsInterest(input({ rates: [], through: "2026-11-05" }))).toEqual([]);
    expect(dailySavingsInterest(input({ through: "2026-10-31" }))).toEqual([]);
  });

  it("returns nothing when every day is already posted (running twice changes nothing)", () => {
    const first = dailySavingsInterest(input({ through: "2026-11-10" }));
    const again = dailySavingsInterest(
      input({ posted: first.map(({ date, amount }) => ({ date, amount })), through: "2026-11-10" }),
    );
    expect(again).toEqual([]);
  });

  it("builds on the amounts actually posted, not on recomputed ones", () => {
    // Day 1 was posted as 50.000 (say, under an older rule): day 2's balance includes that.
    const postings = dailySavingsInterest(
      input({ posted: [{ date: "2026-11-01", amount: minor(50_000n) }], through: "2026-11-02" }),
    );
    const daily = eaToDaily(new D("0.0935"), 365);
    // Carry is only day 1's own rounding remainder (48.983,29 − 48.983 = +0,29), never the 1.017 gap.
    const carry = new D(200_000_000).times(daily).minus(48_983);
    const expected = new D(200_050_000).times(daily).plus(carry).toDecimalPlaces(0, D.ROUND_HALF_UP);
    expect(expected.toString()).toBe("48996"); // 48.995,54 + 0,29 = 48.995,83
    expect(amounts(postings)).toEqual([["2026-11-02", 48_996n]]);
  });

  it("is deterministic: the same input gives the same keys and amounts", () => {
    const run = () => dailySavingsInterest(input({ through: "2026-11-30" }));
    expect(run()).toEqual(run());
  });
});

describe("savingsInterestDay", () => {
  const daily = eaToDaily(new D("0.0935"), 365);

  it("shows day 1 of the SPEC §6.2 fixture: 200.000.000 × i_d = 48.983,29 → 48.983", () => {
    const day = savingsInterestDay(input(), "2026-11-01");
    expect(day).not.toBeNull();
    expect(day!.balance).toBe(200_000_000n);
    expect(day!.rateEa.toString()).toBe("0.0935");
    expect(day!.dayCount).toBe(365);
    expect(day!.dailyRate.equals(daily)).toBe(true);
    expect(day!.interest.toDecimalPlaces(4).toString()).toBe("48983.2912");
    expect(day!.carryIn.isZero()).toBe(true);
    expect(day!.earned).toBe(48_983n);
    expect(day!.carryOut.toDecimalPlaces(4).toString()).toBe("0.2912");
  });

  it("shows day 2 with day 1's interest in the balance and its carry", () => {
    // 48.995,2879 + 0,2912 = 48.995,5791 → 48.996, carry −0,4209
    const day = savingsInterestDay(input(), "2026-11-02")!;
    expect(day.balance).toBe(200_048_983n);
    expect(day.carryIn.toDecimalPlaces(4).toString()).toBe("0.2912");
    expect(day.owed.toDecimalPlaces(4).toString()).toBe("48995.5791");
    expect(day.earned).toBe(48_996n);
    expect(day.carryOut.toDecimalPlaces(4).toString()).toBe("-0.4209");
  });

  it("gives the same day whether the earlier days are posted or not", () => {
    const posted = dailySavingsInterest(input({ through: "2026-11-05" })).map(({ date, amount }) => ({ date, amount }));
    expect(savingsInterestDay(input({ posted }), "2026-11-05")).toEqual(savingsInterestDay(input(), "2026-11-05"));
  });

  it("explains every posting: earned is the posted amount, day by day", () => {
    const rates: RatePeriod[] = [
      { rateEa: new D("0.0935"), effectiveFrom: "2026-11-01" },
      { rateEa: new D("0.0825"), effectiveFrom: "2026-11-16" },
    ];
    const flows = [
      { date: "2026-11-07", amount: minor(-50_000_000n) },
      { date: "2026-11-20", amount: minor(30_000_000n) },
    ];
    const postings = dailySavingsInterest(input({ rates, flows, through: "2026-11-30" }));
    const posted = postings.map(({ date, amount }) => ({ date, amount }));
    for (const posting of postings) {
      const day = savingsInterestDay(input({ rates, flows, posted }), posting.date)!;
      expect([posting.date, day.earned]).toEqual([posting.date, posting.amount]);
    }
    // Day 16 uses the new rate.
    expect(savingsInterestDay(input({ rates, flows, posted }), "2026-11-16")!.rateEa.toString()).toBe("0.0825");
  });

  it("counts the day's own flows in its balance", () => {
    const flows = [{ date: "2026-11-01", amount: minor(-50_000_000n) }];
    expect(savingsInterestDay(input({ flows }), "2026-11-01")!.balance).toBe(150_000_000n);
  });

  it("earns nothing on a balance ≤ 0 and keeps the carry", () => {
    const day = savingsInterestDay(input({ openingBalance: minor(0n) }), "2026-11-01")!;
    expect(day.interest.isZero()).toBe(true);
    expect(day.earned).toBe(0n);
    expect(day.carryOut.isZero()).toBe(true);
  });

  it("is null before the first interest day or without a rate", () => {
    expect(savingsInterestDay(input(), "2026-10-31")).toBeNull();
    expect(savingsInterestDay(input({ rates: [] }), "2026-11-01")).toBeNull();
  });
});
