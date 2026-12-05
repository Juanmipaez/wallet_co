/**
 * Card coverage check (#56, SPEC §9): what each card's next payment asks for
 * and whether there's money for it by its due date. Pure: "today", balances,
 * rates and expected income come in as arguments.
 */
import { minor, type Minor } from "./money";
import { cycleOf, statementProjection, type CardPurchase, type StatementSettings } from "./statement";

/** A transfer into the card (a payment), amount > 0 in the card's currency. */
export type CardPayment = { date: string; amount: Minor };

export type CardOwedInput = {
  purchases: readonly CardPurchase[];
  settings: StatementSettings;
  payments: readonly CardPayment[];
  /** The card's `opening_date`. */
  openingDate: string;
  /** What the card owed when it was added: −opening balance, ≥ 0. */
  openingDebt: Minor;
  today: string;
};

export type CardOwed = {
  /** The statement the payment is for: the last closed one or the next one. */
  statement: string;
  /** Its due date (fecha límite): D. */
  due: string;
  /** Owed_D, in the card's currency, ≥ 0. */
  owed: Minor;
  /** True when it's a closed statement; false when it's the projection of the current cycle. */
  closed: boolean;
};

/**
 * Owed_D (#56, SPEC §9). Paid = payments dated after the last statement
 * date, up to today.
 * - The last statement while it's not fully paid and its due date hasn't
 *   passed: its pago total − paid.
 * - Otherwise the current cycle's projected pago total, less what was paid
 *   beyond the last statement, never below 0. Like the statement engine,
 *   earlier statements count as paid as billed.
 * Debt the card had when it was added counts as a 1-installment charge on
 * its opening date, without interest.
 */
export function cardOwed(input: CardOwedInput): CardOwed {
  const { settings, today } = input;
  const purchases: CardPurchase[] =
    input.openingDebt > 0n
      ? [...input.purchases, { date: input.openingDate, amount: input.openingDebt, installments: 1, rateEa: null }]
      : [...input.purchases];

  const cycle = cycleOf(today, settings);
  const last = statementProjection(purchases, cycle.start, settings);
  let paid = 0n;
  for (const { date, amount } of input.payments) {
    if (date > last.cycle.statement && date <= today) paid += amount;
  }

  const lastOwed = last.pagoTotal - paid;
  if (today <= last.cycle.due && lastOwed > 0n) {
    return { statement: last.cycle.statement, due: last.cycle.due, owed: minor(lastOwed), closed: true };
  }

  const excess = paid > last.pagoTotal ? paid - last.pagoTotal : 0n;
  const next = statementProjection(purchases, cycle.statement, settings).pagoTotal - excess;
  return { statement: cycle.statement, due: cycle.due, owed: minor(next > 0n ? next : 0n), closed: false };
}

export type CoverageState = "covered" | "expected" | "short";

export type CardCoverage = {
  /** covered ✅ / covered only with expected money ⚠️ / short ❌. */
  state: CoverageState;
  /** What's missing when short, else 0. */
  short: Minor;
};

/**
 * Each card's coverage (#56, SPEC §9), all amounts in base currency: Owed_D
 * vs. Cash now + Expected dated ≤ D (overdue included) − other cards' Owed
 * due ≤ D. Cards due the same day set money aside for each other.
 */
export function cardCoverage(
  cards: readonly { id: string; due: string; owed: Minor }[],
  cash: Minor,
  expected: readonly { date: string; amount: Minor }[],
): Map<string, CardCoverage> {
  const result = new Map<string, CardCoverage>();
  for (const card of cards) {
    let otherDues = 0n;
    for (const other of cards) if (other.id !== card.id && other.due <= card.due) otherDues += other.owed;
    let coming = 0n;
    for (const item of expected) if (item.date <= card.due) coming += item.amount;

    const available = cash - otherDues;
    if (card.owed <= available) result.set(card.id, { state: "covered", short: minor(0n) });
    else if (card.owed <= available + coming) result.set(card.id, { state: "expected", short: minor(0n) });
    else result.set(card.id, { state: "short", short: minor(card.owed - available - coming) });
  }
  return result;
}
