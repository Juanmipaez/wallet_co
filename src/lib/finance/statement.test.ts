import { describe, expect, it } from "vitest";

import { D } from "./decimal";
import { parseCardSettings, type CardSettings } from "./engine-settings";
import { BBVA_PURCHASES, BBVA_RATE, BBVA_STATEMENT, cop, INSURANCE } from "./fixtures/bbva";
import { minor, roundMinor, type Minor } from "./money";
import {
  cardInterestKey,
  cardInterestPostings,
  cycleInterest,
  cycleInterestBreakdown,
  cycleOf,
  installmentNumber,
  installmentPrincipal,
  installmentsEndingSoon,
  interestThrough,
  purchaseLifetimeInterest,
  purchaseProgress,
  statementDateIn,
  statementProjection,
  type CardPurchase,
} from "./statement";

function settings(overrides: Record<string, unknown> = {}): CardSettings {
  const parsed = parseCardSettings({ statement_day: 30, due_day: 15, ...overrides });
  if (!parsed) throw new Error("bad test settings");
  return parsed;
}

/** Prints expected vs. actual (CLAUDE.md: show the numbers). */
function report(label: string, expected: string, actual: string) {
  console.info(`${label.padEnd(30)} expected ${expected.padStart(10)}   actual ${actual.padStart(10)}`);
}
const pesos = (value: Minor | bigint) => (Number(value) / 100).toFixed(2);

describe("statementDateIn", () => {
  it("is the statement day of the month", () => {
    expect(statementDateIn(2026, 9, 30)).toBe("2026-09-30");
    expect(statementDateIn(2026, 10, 15)).toBe("2026-10-15");
  });

  it("is the month's last day when the month is shorter", () => {
    expect(statementDateIn(2026, 2, 30)).toBe("2026-02-28");
    expect(statementDateIn(2028, 2, 30)).toBe("2028-02-29");
    expect(statementDateIn(2026, 4, 31)).toBe("2026-04-30");
    expect(statementDateIn(2026, 12, 31)).toBe("2026-12-31");
  });
});

describe("cycleOf", () => {
  it("puts a purchase in the cycle (previous statement, statement]", () => {
    expect(cycleOf("2026-09-04", settings())).toEqual({
      start: "2026-08-30",
      statement: "2026-09-30",
      due: "2026-10-15",
    });
  });

  it("puts the statement day itself in its own cycle and the next day in the next", () => {
    expect(cycleOf("2026-09-30", settings()).statement).toBe("2026-09-30");
    expect(cycleOf("2026-10-01", settings()).statement).toBe("2026-10-30");
  });

  it("caps the statement day in February, and the cycle after starts there", () => {
    expect(cycleOf("2026-02-10", settings())).toEqual({
      start: "2026-01-30",
      statement: "2026-02-28",
      due: "2026-03-15",
    });
    expect(cycleOf("2026-03-01", settings())).toEqual({
      start: "2026-02-28",
      statement: "2026-03-30",
      due: "2026-04-15",
    });
  });

  it("moves a purchase after the 28th of February to March's cycle", () => {
    expect(cycleOf("2026-02-28", settings()).statement).toBe("2026-02-28");
    expect(cycleOf("2026-03-30", settings()).statement).toBe("2026-03-30");
  });

  it("crosses the year and caps the due day", () => {
    expect(cycleOf("2026-12-31", settings())).toEqual({
      start: "2026-12-30",
      statement: "2027-01-30",
      due: "2027-02-15",
    });
    expect(cycleOf("2027-01-05", settings({ due_day: 31 })).due).toBe("2027-02-28");
  });
});

describe("installmentNumber", () => {
  const purchase: CardPurchase = { date: "2026-09-04", amount: cop(120000), installments: 12, rateEa: BBVA_RATE };

  it("is 0 on the purchase's own statement (00 DE 12) and counts up after", () => {
    expect(installmentNumber(purchase, "2026-09-30", 30)).toBe(0);
    expect(installmentNumber(purchase, "2026-10-30", 30)).toBe(1);
    expect(installmentNumber(purchase, "2027-09-30", 30)).toBe(12);
  });

  it("is negative on a statement before the purchase", () => {
    expect(installmentNumber(purchase, "2026-08-30", 30)).toBe(-1);
  });
});

describe("installmentPrincipal", () => {
  it("splits evenly when it can", () => {
    expect(installmentPrincipal(cop(120000), 12, 1)).toBe(cop(10000));
  });

  it("rounds each installment so they add up to the purchase exactly", () => {
    const amount = minor(1_000n);
    const parts = [1, 2, 3].map((k) => installmentPrincipal(amount, 3, k));
    expect(parts).toEqual([333n, 334n, 333n]);
    expect(parts.reduce((a, b) => a + b, 0n)).toBe(1_000n);
  });
});

describe("cycleInterest", () => {
  it("BBVA fixture: within ±0,5 % of the bank's 6.892", () => {
    const cycle = cycleOf("2026-09-30", settings());
    const interest = cycleInterest(BBVA_STATEMENT, cycle, settings());
    report("BBVA interest (COP)", pesos(cop(6892)), pesos(interest));
    // Model (B = 365, inclusive, simple daily) = 6.883,92 (SPEC §6.3).
    expect(interest).toBe(688_392n);
    const off = Math.abs(Number(interest) - 689_200) / 689_200;
    expect(off).toBeLessThanOrEqual(0.005);
  });

  it("matches the SPEC's other variants", () => {
    const cycle = cycleOf("2026-09-30", settings());
    const exclusive = cycleInterest(BBVA_STATEMENT, cycle, settings({ interest_count_inclusive: false }));
    const b360 = cycleInterest(BBVA_STATEMENT, cycle, settings({ interest_day_count: 360 }));
    report("exclusive (COP)", "6497", pesos(exclusive));
    report("B = 360 inclusive (COP)", "6979", pesos(b360));
    // The SPEC lists them in whole pesos (6.497,48 → 6.497; 6.979,57 → 6.979).
    expect(exclusive / 100n).toBe(6497n);
    expect(b360 / 100n).toBe(6979n);
  });

  it("charges nothing for 1 installment, a 0 % rate or no rate", () => {
    const cycle = cycleOf("2026-09-30", settings());
    const free: CardPurchase[] = [
      { ...INSURANCE },
      { date: "2026-09-10", amount: cop(100000), installments: 1, rateEa: BBVA_RATE },
      { date: "2026-09-10", amount: cop(100000), installments: 12, rateEa: new D(0) },
      { date: "2026-09-10", amount: cop(100000), installments: 12, rateEa: null },
    ];
    expect(cycleInterest(free, cycle, settings())).toBe(0n);
  });

  it("counts one day for a purchase on the statement day (inclusive), none exclusive", () => {
    const cycle = cycleOf("2026-09-30", settings());
    const lastDay: CardPurchase[] = [{ date: "2026-09-30", amount: cop(1_000_000), installments: 12, rateEa: BBVA_RATE }];
    // 1.000.000 × ((1,2921)^(1/365) − 1) = 1.000.000 × 0,00070235 ≈ 702,35 COP
    expect(cycleInterest(lastDay, cycle, settings())).toBe(70_235n);
    expect(cycleInterest(lastDay, cycle, settings({ interest_count_inclusive: false }))).toBe(0n);
  });

  it("bills interest on the remaining principal over the whole cycle from installment 1 on (01 DE n)", () => {
    // 120.000 at 12: installment 1 (Oct 30) on 120.000, installment 2 (Nov 30) on 110.000.
    const purchase: CardPurchase = { date: "2026-09-04", amount: cop(120000), installments: 12, rateEa: BBVA_RATE };
    const daily = new D("1.2921").pow(new D(1).div(365)).minus(1);
    const oct = cycleOf("2026-10-30", settings());
    const nov = cycleOf("2026-11-30", settings());
    const expectedOct = BigInt(daily.times(12_000_000).times(30).toDecimalPlaces(0).toFixed(0));
    const expectedNov = BigInt(daily.times(11_000_000).times(31).toDecimalPlaces(0).toFixed(0));
    expect(cycleInterest([purchase], oct, settings())).toBe(expectedOct);
    expect(cycleInterest([purchase], nov, settings())).toBe(expectedNov);
    // The inclusive flag only adds the purchase day, never a day of a later cycle.
    expect(cycleInterest([purchase], oct, settings({ interest_count_inclusive: false }))).toBe(expectedOct);
  });

  it("stops after the last installment is billed", () => {
    const purchase: CardPurchase = { date: "2026-09-04", amount: cop(30000), installments: 3, rateEa: BBVA_RATE };
    expect(cycleInterest([purchase], cycleOf("2026-12-30", settings()), settings())).toBeGreaterThan(0n); // 03 DE 03
    expect(cycleInterest([purchase], cycleOf("2027-01-30", settings()), settings())).toBe(0n);
  });

  it("ignores purchases after the statement", () => {
    const later: CardPurchase = { date: "2026-10-01", amount: cop(120000), installments: 12, rateEa: BBVA_RATE };
    expect(cycleInterest([later], cycleOf("2026-09-30", settings()), settings())).toBe(0n);
  });
});

describe("cycleInterestBreakdown", () => {
  const daily = new D("1.2921").pow(new D(1).div(365)).minus(1);

  it("BBVA fixture: one line per purchase at 12 installments, 00 DE 12, adding up to 6.883,92", () => {
    const cycle = cycleOf("2026-09-30", settings());
    const breakdown = cycleInterestBreakdown(BBVA_STATEMENT, cycle, settings());
    // The insurance charge (1 installment, 0 %) has no line.
    expect(breakdown.lines).toHaveLength(17);
    const first = breakdown.lines[0]!;
    // Sep 4 → Sep 30, both counted: 27 days on 110.000.
    expect(first).toMatchObject({ installment: 0, installments: 12, principal: cop(110000), days: 27 });
    expect(first.purchase.date).toBe("2026-09-04");
    expect(first.dailyRate.equals(daily)).toBe(true);
    expect(first.interest.equals(daily.times(11_000_000).times(27))).toBe(true);
    report("BBVA lines total (COP)", "6883.92", pesos(breakdown.interest));
    expect(breakdown.total.toDecimalPlaces(0, D.ROUND_HALF_UP).toString()).toBe("688392");
    expect(breakdown.interest).toBe(688_392n);
    expect(breakdown.interest).toBe(cycleInterest(BBVA_STATEMENT, cycle, settings()));
  });

  it("shows installment k on the unbilled principal for the whole cycle", () => {
    const purchase: CardPurchase = { date: "2026-09-04", amount: cop(120000), installments: 12, rateEa: BBVA_RATE };
    const nov = cycleOf("2026-11-30", settings());
    const [line] = cycleInterestBreakdown([purchase], nov, settings()).lines;
    // 02 DE 12: 120.000 − 10.000 billed = 110.000, Oct 30 → Nov 30 = 31 days.
    expect(line).toMatchObject({ installment: 2, principal: cop(110000), days: 31 });
  });

  it("has no lines and 0 interest when nothing bears interest", () => {
    const breakdown = cycleInterestBreakdown([INSURANCE], cycleOf("2026-09-30", settings()), settings());
    expect(breakdown.lines).toEqual([]);
    expect(breakdown.interest).toBe(0n);
  });
});

describe("statementProjection", () => {
  it("BBVA fixture: facturación, pago total and pago mínimo", () => {
    const projection = statementProjection(BBVA_STATEMENT, "2026-09-30", settings());
    const bankInterest = cop(6892);

    report("facturación (COP)", "555013.00", pesos(projection.facturacion));
    report("pago total, bank interest", "561905.00", pesos(projection.pagoTotal - projection.interest + bankInterest));
    report("pago mínimo, bank interest", "11692.00", pesos(projection.pagoMinimo - projection.interest + bankInterest));
    report("pago total, model interest", "—", pesos(projection.pagoTotal));
    report("pago mínimo, model interest", "—", pesos(projection.pagoMinimo));

    expect(projection.facturacion).toBe(cop(555013));
    expect(projection.installmentsDue).toBe(0n); // every 12-installment line is 00 DE 12
    expect(projection.oneInstallmentCharges).toBe(cop(4800));
    // The formulas, with the bank's interest, give the statement's numbers exactly.
    expect(projection.pagoTotal - projection.interest + bankInterest).toBe(cop(561905));
    expect(projection.pagoMinimo - projection.interest + bankInterest).toBe(cop(11692));
    // With the model's own interest (6.883,92).
    expect(projection.interest).toBe(688_392n);
    expect(projection.pagoTotal).toBe(cop(555013) + 688_392n);
    expect(projection.pagoMinimo).toBe(cop(4800) + 688_392n);
  });

  it("bills installment 1 the next cycle and keeps the rest outstanding", () => {
    const purchases: CardPurchase[] = [
      { date: "2026-09-04", amount: cop(120000), installments: 12, rateEa: BBVA_RATE },
      { date: "2026-09-15", amount: cop(4800), installments: 1, rateEa: new D(0) }, // paid with September's statement
      { date: "2026-10-10", amount: cop(50000), installments: 1, rateEa: BBVA_RATE },
    ];
    const october = statementProjection(purchases, "2026-10-30", settings());
    expect(october.cycle).toEqual({ start: "2026-09-30", statement: "2026-10-30", due: "2026-11-15" });
    expect(october.facturacion).toBe(cop(50000));
    expect(october.installmentsDue).toBe(cop(10000)); // 01 DE 12
    expect(october.oneInstallmentCharges).toBe(cop(50000));
    expect(october.pagoTotal).toBe(cop(120000) + cop(50000) + october.interest);
    expect(october.pagoMinimo).toBe(cop(10000) + cop(50000) + october.interest);

    const november = statementProjection(purchases, "2026-11-30", settings());
    expect(november.installmentsDue).toBe(cop(10000)); // 02 DE 12
    expect(november.pagoTotal).toBe(cop(110000) + november.interest);
  });

  it("is all zeros for a card with nothing on it", () => {
    const empty = statementProjection([], "2026-09-30", settings());
    expect([empty.facturacion, empty.interest, empty.pagoTotal, empty.pagoMinimo]).toEqual([0n, 0n, 0n, 0n]);
  });
});

describe("cardInterestPostings", () => {
  const purchase: CardPurchase = { date: "2026-09-04", amount: cop(120000), installments: 3, rateEa: BBVA_RATE };

  it("posts each statement's interest as a negative amount on the statement date", () => {
    const postings = cardInterestPostings({
      settings: settings(),
      purchases: [purchase],
      openingDate: "2026-09-01",
      postedKeys: [],
      through: "2027-02-01",
    });
    expect(postings.map((posting) => [posting.date, posting.engineKey])).toEqual([
      ["2026-09-30", "card_interest:2026-09"],
      ["2026-10-30", "card_interest:2026-10"],
      ["2026-11-30", "card_interest:2026-11"],
      ["2026-12-30", "card_interest:2026-12"],
    ]);
    expect(postings.every((posting) => posting.amount < 0n)).toBe(true);
    expect(postings[0]!.amount).toBe(-cycleInterest([purchase], cycleOf("2026-09-30", settings()), settings()));
  });

  it("only posts a statement once its date is on or before `through`", () => {
    const input = { settings: settings(), purchases: [purchase], openingDate: "2026-09-01", postedKeys: [] };
    expect(cardInterestPostings({ ...input, through: "2026-09-29" })).toEqual([]);
    expect(cardInterestPostings({ ...input, through: "2026-09-30" }).map((p) => p.date)).toEqual(["2026-09-30"]);
  });

  it("skips statements already posted, so running twice posts nothing new", () => {
    const postings = cardInterestPostings({
      settings: settings(),
      purchases: [purchase],
      openingDate: "2026-09-01",
      postedKeys: ["card_interest:2026-09", "card_interest:2026-11"],
      through: "2026-12-01",
    });
    expect(postings.map((posting) => posting.engineKey)).toEqual(["card_interest:2026-10"]);
  });

  it("gives the same keys and amounts every time it runs over the same range", () => {
    const input = {
      settings: settings(),
      purchases: [purchase],
      openingDate: "2026-09-01",
      postedKeys: [],
      through: "2027-02-01",
    };
    expect(cardInterestPostings(input)).toEqual(cardInterestPostings(input));
  });

  it("posts nothing for statements before the opening date (the opening balance has them)", () => {
    const postings = cardInterestPostings({
      settings: settings(),
      purchases: [purchase],
      openingDate: "2026-10-30",
      postedKeys: [],
      through: "2026-12-01",
    });
    expect(postings.map((posting) => posting.date)).toEqual(["2026-10-30", "2026-11-30"]);
  });

  it("posts nothing when no purchase bears interest", () => {
    const postings = cardInterestPostings({
      settings: settings(),
      purchases: [INSURANCE, { ...purchase, installments: 1 }],
      openingDate: "2026-09-01",
      postedKeys: [],
      through: "2027-02-01",
    });
    expect(postings).toEqual([]);
  });

  it("uses the statement month in the key", () => {
    expect(cardInterestKey("2026-02-28")).toBe("card_interest:2026-02");
  });
});

describe("interestThrough", () => {
  const cycle = cycleOf("2026-09-30", settings());
  const daily = new D("1.2921").pow(new D(1).div(365)).minus(1);
  /** 1.000.000 COP × daily rate × days, rounded half-up to the centavo. */
  const expected = (pesos: number, days: number) =>
    BigInt(daily.times(pesos * 100).times(days).toDecimalPlaces(0).toFixed(0));

  it("accrues the cycle's first purchases up to the given day (inclusive)", () => {
    const purchase: CardPurchase = { date: "2026-09-04", amount: cop(1_000_000), installments: 12, rateEa: BBVA_RATE };
    // Sep 4 → Sep 10, both counted: 7 days.
    expect(interestThrough([purchase], cycle, settings(), "2026-09-10")).toBe(expected(1_000_000, 7));
    expect(interestThrough([purchase], cycle, settings({ interest_count_inclusive: false }), "2026-09-10")).toBe(
      expected(1_000_000, 6),
    );
  });

  it("ignores purchases after the given day", () => {
    const later: CardPurchase = { date: "2026-09-20", amount: cop(1_000_000), installments: 12, rateEa: BBVA_RATE };
    expect(interestThrough([later], cycle, settings(), "2026-09-10")).toBe(0n);
  });

  it("accrues an installment purchase from the cycle start", () => {
    const old: CardPurchase = { date: "2026-08-10", amount: cop(1_200_000), installments: 12, rateEa: BBVA_RATE };
    // 01 DE 12 on Sep 30: 1.200.000 still owed, Aug 30 → Sep 10 = 11 days.
    expect(interestThrough([old], cycle, settings(), "2026-09-10")).toBe(expected(1_200_000, 11));
    expect(interestThrough([old], cycle, settings(), "2026-08-30")).toBe(0n);
  });

  it("is the statement's interest on the statement date and stops there", () => {
    expect(interestThrough(BBVA_STATEMENT, cycle, settings(), "2026-09-30")).toBe(cycleInterest(BBVA_STATEMENT, cycle, settings()));
    expect(interestThrough(BBVA_STATEMENT, cycle, settings(), "2026-10-20")).toBe(688_392n);
  });
});

describe("purchaseProgress", () => {
  const purchase: CardPurchase = { date: "2026-09-04", amount: cop(1000), installments: 3, rateEa: BBVA_RATE };

  it("is 00 DE n with everything owed before its first statement is billed", () => {
    // The last closed statement is before the purchase.
    expect(purchaseProgress(purchase, "2026-08-30", 30)).toEqual({ billed: 0, remaining: cop(1000) });
    // Its own statement bills nothing yet (00 DE 03).
    expect(purchaseProgress(purchase, "2026-09-30", 30)).toEqual({ billed: 0, remaining: cop(1000) });
  });

  it("counts the installments billed and the principal not yet billed", () => {
    expect(purchaseProgress(purchase, "2026-10-30", 30)).toEqual({ billed: 1, remaining: minor(66_667n) });
    expect(purchaseProgress(purchase, "2026-11-30", 30)).toEqual({ billed: 2, remaining: minor(33_333n) });
  });

  it("stops at n DE n with nothing left", () => {
    expect(purchaseProgress(purchase, "2026-12-30", 30)).toEqual({ billed: 3, remaining: minor(0n) });
    expect(purchaseProgress(purchase, "2027-06-30", 30)).toEqual({ billed: 3, remaining: minor(0n) });
  });
});

describe("installmentsEndingSoon", () => {
  // Statements on the 30th; the last closed one is 2026-11-30.
  const last = "2026-11-30";
  const twelve = { id: "twelve", date: "2025-12-10", amount: cop(1200), installments: 12, rateEa: BBVA_RATE }; // 11 DE 12
  const six = { id: "six", date: "2026-06-10", amount: cop(600), installments: 6, rateEa: BBVA_RATE }; // 05 DE 06
  const three = { id: "three", date: "2026-09-10", amount: cop(300), installments: 3, rateEa: BBVA_RATE }; // 02 DE 03
  const done = { id: "done", date: "2026-08-10", amount: cop(300), installments: 3, rateEa: BBVA_RATE }; // 03 DE 03
  const fresh = { id: "fresh", date: "2026-11-10", amount: cop(200), installments: 2, rateEa: BBVA_RATE }; // 00 DE 02
  const early = { id: "early", date: "2026-10-10", amount: cop(1200), installments: 12, rateEa: BBVA_RATE }; // 01 DE 12
  const single = { id: "single", date: "2026-11-10", amount: cop(100), installments: 1, rateEa: null };

  it("keeps started purchases with 1 or 2 installments left, with their progress", () => {
    const result = installmentsEndingSoon([twelve, six, three, done, fresh, early, single], last, 30, 2);
    expect(result.map(({ purchase, progress, left }) => [purchase.id, progress.billed, left])).toEqual([
      ["twelve", 11, 1],
      ["six", 5, 1],
      ["three", 2, 1],
    ]);
    // The same numbers as the card's page: purchaseProgress, untouched.
    expect(result[0]?.progress).toEqual(purchaseProgress(twelve, last, 30));
    report("11 DE 12 still to bill", pesos(cop(100)), pesos(result[0]?.progress.remaining ?? 0n));
    expect(result[0]?.progress.remaining).toBe(cop(100));
  });

  it("counts 2 left too, and not one before", () => {
    // 10 DE 12, 04 DE 06, 01 DE 03: 2 left each. 09 DE 12 has 3.
    const result = installmentsEndingSoon([twelve, six, three], "2026-10-30", 30, 2);
    expect(result.map(({ purchase, left }) => [purchase.id, left])).toEqual([
      ["twelve", 2],
      ["six", 2],
      ["three", 2],
    ]);
    expect(installmentsEndingSoon([twelve], "2026-09-30", 30, 2)).toEqual([]);
  });

  it("leaves out purchases that haven't started, even at 2 installments", () => {
    expect(installmentsEndingSoon([fresh], last, 30, 2)).toEqual([]);
    expect(installmentsEndingSoon([fresh], "2026-12-30", 30, 2).map(({ left }) => left)).toEqual([1]);
  });

  it("is empty when nothing is ending", () => {
    expect(installmentsEndingSoon([], last, 30, 2)).toEqual([]);
    expect(installmentsEndingSoon([done, early, single], last, 30, 2)).toEqual([]);
  });
});

describe("purchaseLifetimeInterest", () => {
  const first = BBVA_PURCHASES[0]!; // 110.000 on 2026-09-04, 12 installments, 29,21 % E.A.

  it("adds the purchase's interest on every statement, 00 DE 12 through 12 DE 12", () => {
    // Computed apart (Python, Decimal): 00 DE 12 = 110.000 × i_d × 27 days = 2.085,99;
    // then 01..12 DE 12 on the principal not yet billed, for each cycle's days.
    const interest = purchaseLifetimeInterest(first, settings());
    report("110.000 at 12 (life)", "17312.41", pesos(interest));
    expect(interest).toBe(minor(1731241n));
  });

  it("is what the 13 statements charge for it, rounded once", () => {
    const s = settings();
    let total = new D(0);
    for (let k = 0; k <= 12; k++) {
      const statement = statementDateIn(2026 + Math.floor((8 + k) / 12), ((8 + k) % 12) + 1, 30);
      total = total.plus(cycleInterestBreakdown([first], cycleOf(statement, s), s).total);
    }
    expect(purchaseLifetimeInterest(first, s)).toBe(roundMinor(total));
  });

  it("is 0 for 1 installment, no rate or 0 %", () => {
    expect(purchaseLifetimeInterest({ ...first, installments: 1 }, settings())).toBe(0n);
    expect(purchaseLifetimeInterest({ ...first, rateEa: null }, settings())).toBe(0n);
    expect(purchaseLifetimeInterest({ ...first, rateEa: new D(0) }, settings())).toBe(0n);
  });

  it("follows the day-count settings, like the statements", () => {
    const exclusive = purchaseLifetimeInterest(first, settings({ interest_count_inclusive: false }));
    expect(exclusive < purchaseLifetimeInterest(first, settings())).toBe(true);
  });
});
