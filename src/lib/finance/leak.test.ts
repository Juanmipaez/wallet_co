import { describe, expect, it } from "vitest";

import { D } from "./decimal";
import { parseCardSettings, type CardSettings } from "./engine-settings";
import { BBVA_RATE, cop } from "./fixtures/bbva";
import { leakAlerts, paysInFull, statementsToCheck, type CardMovement, type PaysInFullInput } from "./leak";
import { minor, type Minor } from "./money";
import { purchaseLifetimeInterest, type CardPurchase } from "./statement";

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

const buy = (date: string, pesos: number): CardMovement => ({ date, amount: minor(-cop(pesos)) });
const pay = (date: string, pesos: number): CardMovement => ({ date, amount: cop(pesos) });

// Statements on the 30th, due on the 15th. On 2027-01-10 the 2026-12-30
// statement is still due; the last three whose due date has passed are
// 2026-09-30, 2026-10-30 and 2026-11-30.
const today = "2027-01-10";

function input(movements: CardMovement[], overrides: Partial<PaysInFullInput> = {}): PaysInFullInput {
  return {
    settings: settings(),
    openingDate: "2026-01-01",
    today,
    balanceAt: { date: "2026-08-30", balance: minor(0n) },
    movements,
    ...overrides,
  };
}

/** A card used every month and paid in full by the due date. */
const paidEveryMonth = [
  buy("2026-09-10", 100000),
  pay("2026-10-14", 100000),
  buy("2026-10-10", 50000),
  pay("2026-11-15", 50000),
  buy("2026-11-20", 80000),
  pay("2026-12-01", 80000),
  buy("2026-12-20", 30000),
];

describe("statementsToCheck", () => {
  it("is the last three statements whose due date has passed, oldest first", () => {
    expect(statementsToCheck(settings(), "2026-01-01", today).map((cycle) => cycle.statement)).toEqual([
      "2026-09-30",
      "2026-10-30",
      "2026-11-30",
    ]);
  });

  it("counts a statement as due until the end of its due date", () => {
    expect(statementsToCheck(settings(), "2026-01-01", "2027-01-15").at(-1)?.statement).toBe("2026-11-30");
    expect(statementsToCheck(settings(), "2026-01-01", "2027-01-16").at(-1)?.statement).toBe("2026-12-30");
  });

  it("leaves out statements before the card's opening date", () => {
    expect(statementsToCheck(settings(), "2026-10-05", today).map((cycle) => cycle.statement)).toEqual([
      "2026-10-30",
      "2026-11-30",
    ]);
    expect(statementsToCheck(settings(), "2026-11-30", today).map((cycle) => cycle.statement)).toEqual([
      "2026-11-30",
    ]);
  });

  it("is empty for a card with no statement due yet", () => {
    expect(statementsToCheck(settings(), "2026-12-01", today)).toEqual([]);
  });
});

describe("paysInFull", () => {
  it("is true when every statement was paid in full by its due date", () => {
    expect(paysInFull(input(paidEveryMonth))).toBe(true);
  });

  it("is false when a statement was left partly unpaid", () => {
    // Owed 50.000 on 2026-10-30, paid 40.000 by the due date.
    const movements = paidEveryMonth.map((movement) =>
      movement.date === "2026-11-15" ? pay("2026-11-15", 40000) : movement,
    );
    expect(paysInFull(input(movements))).toBe(false);
  });

  it("allows up to 1 % of the statement unpaid (the app's interest can differ from the bank's)", () => {
    const short = (pesos: number) =>
      paidEveryMonth.map((movement) => (movement.date === "2026-12-01" ? pay("2026-12-01", pesos) : movement));
    // Owed 80.000 on 2026-11-30: 800 left is 1 %, 800,01 isn't.
    expect(paysInFull(input(short(79200)))).toBe(true);
    const justOver = short(79200).map((movement) =>
      movement.date === "2026-12-01" ? { ...movement, amount: minor(movement.amount - 1n) } : movement,
    );
    expect(paysInFull(input(justOver))).toBe(false);
  });

  it("carries what was left unpaid into the next statement", () => {
    // 1.000 short of 100.000 in September stays owed: 1.000 of October's 51.000 is ~2 %.
    const movements = paidEveryMonth.map((movement) =>
      movement.date === "2026-10-14" ? pay("2026-10-14", 99000) : movement,
    );
    expect(paysInFull(input(movements))).toBe(false);
  });

  it("counts a payment made before the statement date", () => {
    // Paid on 2026-09-25, before the 2026-09-30 statement: it owes nothing.
    const movements = [buy("2026-09-10", 100000), pay("2026-09-25", 100000)];
    expect(paysInFull(input(movements))).toBe(true);
  });

  it("is false when a statement was paid after its due date", () => {
    const movements = [buy("2026-09-10", 100000), pay("2026-10-16", 100000)];
    expect(paysInFull(input(movements))).toBe(false);
  });

  it("is false when only the minimum is paid", () => {
    // A 1.200.000 purchase at 12 installments: the minimum is ≈ the interest
    // first, then ≈ 100.000 a month; the balance keeps owing the rest.
    const movements = [
      buy("2026-09-10", 1200000),
      pay("2026-10-15", 20000),
      pay("2026-11-15", 120000),
      pay("2026-12-15", 120000),
    ];
    expect(paysInFull(input(movements))).toBe(false);
  });

  it("starts from the balance it's given, debt before the checked statements included", () => {
    // Owed 300.000 on 2026-08-30, all paid with September's statement.
    const movements = [buy("2026-09-10", 100000), pay("2026-10-10", 400000)];
    expect(paysInFull(input(movements, { balanceAt: { date: "2026-08-30", balance: minor(-cop(300000)) } }))).toBe(
      true,
    );
    expect(
      paysInFull(input([pay("2026-10-10", 100000)], { balanceAt: { date: "2026-08-30", balance: minor(-cop(300000)) } })),
    ).toBe(false);
  });

  it("counts a statement that billed nothing as paid", () => {
    expect(paysInFull(input([]))).toBe(true);
    // Paid more than owed: the card is in credit.
    expect(paysInFull(input([pay("2026-09-01", 50000), buy("2026-09-10", 20000)]))).toBe(true);
  });

  it("is true for a card with no statement due yet", () => {
    expect(
      paysInFull(input([buy("2026-12-10", 100000)], { openingDate: "2026-12-01", balanceAt: { date: "2026-12-01", balance: minor(0n) } })),
    ).toBe(true);
  });

  it("checks only the statements on or after the opening date", () => {
    // Opened 2026-10-05 with a 50.000 debt, paid with the 2026-10-30 statement.
    const movements = [buy("2026-10-10", 20000), pay("2026-11-10", 70000)];
    expect(
      paysInFull(
        input(movements, { openingDate: "2026-10-05", balanceAt: { date: "2026-10-30", balance: minor(-cop(70000)) } }),
      ),
    ).toBe(true);
  });

  it("ignores movements on or before the balance's date", () => {
    // The balance already includes them.
    expect(paysInFull(input([buy("2026-08-20", 100000), ...paidEveryMonth]))).toBe(true);
  });

  it("refuses a balance dated after a statement it has to check", () => {
    expect(() => paysInFull(input([], { balanceAt: { date: "2026-10-01", balance: minor(0n) } }))).toThrow();
  });
});

type Row = CardPurchase & { id: string; leakDismissed: boolean };

const purchase = (id: string, date: string, overrides: Partial<Row> = {}): Row => ({
  id,
  date,
  amount: cop(110000),
  installments: 12,
  rateEa: BBVA_RATE,
  leakDismissed: false,
  ...overrides,
});

describe("leakAlerts", () => {
  const s = settings();

  it("warns about a purchase on installments in the current cycle, with its interest over its life", () => {
    const row = purchase("a", "2027-01-05");
    const alerts = leakAlerts([row], s, today, true);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.purchase).toBe(row);
    expect(alerts[0]?.interest).toBe(purchaseLifetimeInterest(row, s));
    report("110.000 at 12, alert", "> 0", pesos(alerts[0]?.interest ?? 0n));
    expect((alerts[0]?.interest ?? 0n) > 0n).toBe(true);
  });

  it("warns about a purchase on the last statement until that statement's due date", () => {
    // 2026-12-20 is on the 2026-12-30 statement (00 DE 12), due 2027-01-15.
    const row = purchase("a", "2026-12-20");
    expect(leakAlerts([row], s, "2027-01-15", true)).toHaveLength(1);
    expect(leakAlerts([row], s, "2027-01-16", true)).toEqual([]);
  });

  it("doesn't warn about older purchases", () => {
    expect(leakAlerts([purchase("a", "2026-11-20")], s, today, true)).toEqual([]);
  });

  it("doesn't warn when the user doesn't pay in full", () => {
    expect(leakAlerts([purchase("a", "2027-01-05")], s, today, false)).toEqual([]);
  });

  it("leaves out dismissed purchases and purchases without interest", () => {
    expect(
      leakAlerts(
        [
          purchase("dismissed", "2027-01-05", { leakDismissed: true }),
          purchase("one", "2027-01-05", { installments: 1 }),
          purchase("no-rate", "2027-01-05", { rateEa: null }),
          purchase("zero", "2027-01-05", { rateEa: new D(0) }),
        ],
        s,
        today,
        true,
      ),
    ).toEqual([]);
  });

  it("lists the newest first", () => {
    const alerts = leakAlerts(
      [purchase("old", "2026-12-20"), purchase("new", "2027-01-05"), purchase("mid", "2027-01-01")],
      s,
      today,
      true,
    );
    expect(alerts.map(({ purchase }) => purchase.id)).toEqual(["new", "mid", "old"]);
  });
});
