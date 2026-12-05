import { describe, expect, it } from "vitest";

import { cardCoverage, cardOwed, type CardOwedInput } from "./card-coverage";
import { parseCardSettings, type CardSettings } from "./engine-settings";
import { BBVA_STATEMENT, cop } from "./fixtures/bbva";
import { minor, type Minor } from "./money";
import { statementProjection } from "./statement";

function settings(): CardSettings {
  const parsed = parseCardSettings({ statement_day: 30, due_day: 15 });
  if (!parsed) throw new Error("bad test settings");
  return parsed;
}

/** Prints expected vs. actual (CLAUDE.md: show the numbers). */
function report(label: string, expected: Minor | bigint, actual: Minor | bigint) {
  const pesos = (value: bigint) => (Number(value) / 100).toFixed(2);
  console.info(`${label.padEnd(36)} expected ${pesos(expected).padStart(12)}   actual ${pesos(actual).padStart(12)}`);
}

/** The BBVA card (SPEC §6.3): corte 30-09-2026, due 15-10-2026, opened before September. */
function bbva(overrides: Partial<CardOwedInput> = {}): CardOwedInput {
  return {
    purchases: BBVA_STATEMENT,
    settings: settings(),
    payments: [],
    openingDate: "2026-08-01",
    openingDebt: minor(0n),
    today: "2026-10-05",
    ...overrides,
  };
}

/** The model's pago total for corte 30-09 (SPEC §6.3: 561.896,92 with the model's interest). */
const SEPT_TOTAL = minor(561_896_92n);
/** What the October statement will ask for if nothing else is bought (installments 01 DE 12 and on). */
const OCT_TOTAL = statementProjection(BBVA_STATEMENT, "2026-10-30", settings()).pagoTotal;

describe("cardOwed (#56)", () => {
  it("owes the last statement's pago total by its due date", () => {
    const owed = cardOwed(bbva());
    report("BBVA owed, nothing paid", SEPT_TOTAL, owed.owed);
    expect(owed).toEqual({ statement: "2026-09-30", due: "2026-10-15", owed: SEPT_TOTAL, closed: true });
  });

  it("takes out payments made since the statement date", () => {
    const owed = cardOwed(bbva({ payments: [{ date: "2026-10-03", amount: cop(300_000) }] }));
    report("BBVA owed after paying 300.000", minor(261_896_92n), owed.owed);
    expect(owed.owed).toBe(261_896_92n);
    expect(owed.due).toBe("2026-10-15");
  });

  it("doesn't count payments on or before the statement date, or after today", () => {
    const owed = cardOwed(
      bbva({
        payments: [
          { date: "2026-09-30", amount: cop(100_000) },
          { date: "2026-10-06", amount: cop(100_000) },
        ],
      }),
    );
    expect(owed.owed).toBe(SEPT_TOTAL);
  });

  it("still owes the last statement on its due date", () => {
    expect(cardOwed(bbva({ today: "2026-10-15" })).due).toBe("2026-10-15");
  });

  it("moves to the next projected statement once the last one is paid", () => {
    const owed = cardOwed(bbva({ payments: [{ date: "2026-10-03", amount: SEPT_TOTAL }] }));
    report("BBVA owed, September paid", OCT_TOTAL, owed.owed);
    expect(owed).toEqual({ statement: "2026-10-30", due: "2026-11-15", owed: OCT_TOTAL, closed: false });
  });

  it("takes what was paid beyond the last statement off the next one", () => {
    const owed = cardOwed(bbva({ payments: [{ date: "2026-10-03", amount: cop(600_000) }] }));
    const expected = minor(OCT_TOTAL - (cop(600_000) - SEPT_TOTAL));
    report("BBVA owed, 600.000 paid", expected, owed.owed);
    expect(owed.owed).toBe(expected);
  });

  it("never owes less than 0", () => {
    const owed = cardOwed(bbva({ payments: [{ date: "2026-10-03", amount: cop(5_000_000) }] }));
    expect(owed.owed).toBe(0n);
    expect(owed.due).toBe("2026-11-15");
  });

  it("moves to the next statement once the due date has passed (earlier statements count as paid)", () => {
    const owed = cardOwed(bbva({ today: "2026-10-16" }));
    expect(owed).toEqual({ statement: "2026-10-30", due: "2026-11-15", owed: OCT_TOTAL, closed: false });
  });

  it("projects this cycle's purchases so far", () => {
    const owed = cardOwed(
      bbva({
        purchases: [{ date: "2026-10-02", amount: cop(80_000), installments: 1, rateEa: null }],
        today: "2026-10-05",
      }),
    );
    expect(owed).toEqual({ statement: "2026-10-30", due: "2026-11-15", owed: cop(80_000), closed: false });
  });

  describe("debt the card had when it was added", () => {
    it("is billed whole by the statement of its opening date", () => {
      const owed = cardOwed(
        bbva({ purchases: [], openingDate: "2026-09-20", openingDebt: cop(200_000), today: "2026-10-05" }),
      );
      expect(owed).toEqual({ statement: "2026-09-30", due: "2026-10-15", owed: cop(200_000), closed: true });
    });

    it("is owed by the current cycle when the card was added in it", () => {
      const owed = cardOwed(
        bbva({ purchases: [], openingDate: "2026-10-02", openingDebt: cop(200_000), today: "2026-10-05" }),
      );
      expect(owed).toEqual({ statement: "2026-10-30", due: "2026-11-15", owed: cop(200_000), closed: false });
    });

    it("charges no interest", () => {
      const owed = cardOwed(
        bbva({
          purchases: [{ date: "2026-10-03", amount: cop(50_000), installments: 1, rateEa: null }],
          openingDate: "2026-10-02",
          openingDebt: cop(200_000),
        }),
      );
      expect(owed.owed).toBe(cop(250_000));
    });
  });
});

describe("cardCoverage (#56)", () => {
  const card = (id: string, due: string, pesos: number) => ({ id, due, owed: cop(pesos) });

  it("is covered when the cash is enough", () => {
    const result = cardCoverage([card("bbva", "2026-10-15", 561_905)], cop(1_000_000), []);
    expect(result.get("bbva")).toEqual({ state: "covered", short: 0n });
  });

  it("is covered with exactly enough", () => {
    const result = cardCoverage([card("bbva", "2026-10-15", 561_905)], cop(561_905), []);
    expect(result.get("bbva")?.state).toBe("covered");
  });

  it("is covered only with expected money dated by the due date", () => {
    const expected = [
      { date: "2026-10-10", amount: cop(300_000) },
      { date: "2026-10-20", amount: cop(1_000_000) },
    ];
    const result = cardCoverage([card("bbva", "2026-10-15", 561_905)], cop(400_000), expected);
    expect(result.get("bbva")).toEqual({ state: "expected", short: 0n });
  });

  it("counts overdue expected money", () => {
    const result = cardCoverage([card("bbva", "2026-10-15", 561_905)], cop(400_000), [
      { date: "2026-09-25", amount: cop(200_000) },
    ]);
    expect(result.get("bbva")?.state).toBe("expected");
  });

  it("is short by what's missing even with expected money", () => {
    const result = cardCoverage([card("bbva", "2026-10-15", 561_905)], cop(400_000), [
      { date: "2026-10-10", amount: cop(100_000) },
    ]);
    expect(result.get("bbva")).toEqual({ state: "short", short: cop(61_905) });
  });

  it("sets aside other cards due on or before the date", () => {
    const cards = [card("nu", "2026-10-05", 300_000), card("bbva", "2026-10-15", 561_905)];
    const result = cardCoverage(cards, cop(700_000), []);
    // Nu, due first, is covered; BBVA has 700.000 − 300.000 = 400.000 left.
    expect(result.get("nu")).toEqual({ state: "covered", short: 0n });
    expect(result.get("bbva")).toEqual({ state: "short", short: cop(161_905) });
  });

  it("sets aside cards due the same day for each other", () => {
    const cards = [card("a", "2026-10-15", 400_000), card("b", "2026-10-15", 400_000)];
    const result = cardCoverage(cards, cop(700_000), []);
    expect(result.get("a")).toEqual({ state: "short", short: cop(100_000) });
    expect(result.get("b")).toEqual({ state: "short", short: cop(100_000) });
  });

  it("is short when cash is negative and nothing is expected", () => {
    const result = cardCoverage([card("bbva", "2026-10-15", 100_000)], cop(-50_000), []);
    expect(result.get("bbva")).toEqual({ state: "short", short: cop(150_000) });
  });

  it("is covered when nothing is owed", () => {
    const result = cardCoverage([card("bbva", "2026-10-15", 0)], cop(0), []);
    expect(result.get("bbva")).toEqual({ state: "covered", short: 0n });
  });
});
