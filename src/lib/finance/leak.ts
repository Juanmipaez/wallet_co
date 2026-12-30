/**
 * Interest-leak alert (#75, SPEC §6.3): someone who pays every statement in
 * full pays no interest on 1-installment purchases, so a purchase put on
 * installments costs interest they could avoid by switching it to 1
 * installment in the bank's app. Pure: "today" and the card's movements come
 * in as arguments.
 */
import type { CardSettings } from "./engine-settings";
import type { Minor } from "./money";
import { cycleOf, purchaseLifetimeInterest, type CardPurchase, type Cycle, type StatementSettings } from "./statement";

/** How many closed statements decide whether the user pays in full. */
export const PAYS_IN_FULL_STATEMENTS = 3;

/**
 * Leeway when checking a statement was paid: up to 1/100 of it may be left,
 * since the app's interest can be a little off the bank's (the BBVA fixture:
 * 6.883,92 vs 6.892).
 */
const PAID_TOLERANCE_DIVISOR = 100n;

/** A transaction on the card, signed: > 0 into the card (a payment, a refund), < 0 out. */
export type CardMovement = { date: string; amount: Minor };

type DaySettings = Pick<CardSettings, "statement_day" | "due_day">;

/**
 * The statements that decide whether the user pays in full: the last `count`
 * whose due date has passed (it counts as due through the end of the day),
 * leaving out those before the card's opening date. Oldest first; empty for a
 * card with no statement due yet.
 */
export function statementsToCheck(
  settings: DaySettings,
  openingDate: string,
  today: string,
  count: number = PAYS_IN_FULL_STATEMENTS,
): Cycle[] {
  const cycles: Cycle[] = [];
  // The current cycle's start is the last closed statement; walk back from it.
  let cycle = cycleOf(cycleOf(today, settings).start, settings);
  while (cycles.length < count && cycle.statement >= openingDate) {
    if (cycle.due < today) cycles.unshift(cycle);
    cycle = cycleOf(cycle.start, settings);
  }
  return cycles;
}

export type PaysInFullInput = {
  settings: DaySettings;
  /** The card's `opening_date`. */
  openingDate: string;
  today: string;
  /**
   * The card's balance at the end of `date`, on or before the first statement
   * to check (`statementsToCheck`). Movements dated on or before it are in it.
   */
  balanceAt: { date: string; balance: Minor };
  /** The card's transactions after `balanceAt.date`, any order. */
  movements: readonly CardMovement[];
};

/**
 * Whether the user pays the card in full (#75, SPEC §6.3): on each statement
 * of `statementsToCheck`, what the card owed at the statement date (its
 * balance then, < 0) less what came into the card from then through the due
 * date leaves at most 1 % of it. Paying before the statement date counts (the
 * balance is lower). A statement that owed nothing counts as paid, and so
 * does a card with no statement due yet.
 */
export function paysInFull(input: PaysInFullInput): boolean {
  const { balanceAt } = input;
  const cycles = statementsToCheck(input.settings, input.openingDate, input.today);
  if (cycles.length > 0 && balanceAt.date > cycles[0]!.statement) {
    throw new Error(`paysInFull: balance on ${balanceAt.date} is after the ${cycles[0]!.statement} statement`);
  }

  const movements = input.movements.filter(({ date }) => date > balanceAt.date);
  return cycles.every((cycle) => {
    let balance: bigint = balanceAt.balance;
    let paid = 0n;
    for (const { date, amount } of movements) {
      if (date <= cycle.statement) balance += amount;
      else if (date <= cycle.due && amount > 0n) paid += amount;
    }
    const owed = -balance;
    if (owed <= 0n) return true;
    const left = owed - paid;
    return left * PAID_TOLERANCE_DIVISOR <= owed;
  });
}

export type LeakAlert<P extends CardPurchase> = {
  purchase: P;
  /** ≈ the interest it will cost over its life (`purchaseLifetimeInterest`), > 0. */
  interest: Minor;
};

/**
 * The purchases to warn about, newest first: on installments with a rate
 * above 0, not dismissed, and still in time to switch, from the purchase up
 * to the due date of the first statement it's on (`00 DE n`). None unless the
 * user pays in full (`paysInFull`).
 */
export function leakAlerts<P extends CardPurchase & { leakDismissed: boolean }>(
  purchases: readonly P[],
  settings: StatementSettings,
  today: string,
  paysInFull: boolean,
): LeakAlert<P>[] {
  if (!paysInFull) return [];
  return purchases
    .filter((purchase) => !purchase.leakDismissed && purchase.installments > 1 && today <= cycleOf(purchase.date, settings).due)
    .map((purchase) => ({ purchase, interest: purchaseLifetimeInterest(purchase, settings) }))
    .filter(({ interest }) => interest > 0n)
    .sort((a, b) => (a.purchase.date < b.purchase.date ? 1 : a.purchase.date > b.purchase.date ? -1 : 0));
}
