import { addDays, daysBetween } from "./dates";
import { D } from "./decimal";
import type { CardSettings } from "./engine-settings";
import { minor, minorAsDecimal, roundMinor, type Minor } from "./money";
import { eaToDaily } from "./rates";
import type { InterestPosting } from "./savings";

/**
 * Credit card statements (SPEC §6.3): which cycle a purchase falls in, the
 * interest each cycle charges on purchases split into installments, and the
 * statement's projected payments.
 *
 * A purchase is one expense for its full amount on the purchase date, so the
 * card's balance already owes all of it. Billing an installment doesn't change
 * the balance; only the cycle interest is posted (on the statement date).
 *
 * v1 assumes every earlier statement was paid as billed: no interest on an
 * unpaid balance, no late interest (mora), no interest on the opening balance.
 */

/** A card expense and its `card_purchases` row. */
export type CardPurchase = {
  date: string;
  /** What was bought, > 0 (the expense's amount without its sign). */
  amount: Minor;
  /** 1..48; an expense without a `card_purchases` row counts as 1. */
  installments: number;
  /** `rate_ea_at_purchase`: every installment uses it. Null (no rate yet): no interest. */
  rateEa: D | null;
};

export type StatementSettings = Pick<
  CardSettings,
  "statement_day" | "due_day" | "interest_day_count" | "interest_count_inclusive"
>;

/** A billing cycle: purchases dated in (start, statement] belong to it. */
export type Cycle = {
  /** The previous statement date (not part of this cycle). */
  start: string;
  /** Fecha de corte. */
  statement: string;
  /** Fecha límite: the due day of the month after the statement. */
  due: string;
};

type YearMonth = { year: number; month: number };

function yearMonthOf(date: string): YearMonth {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

function shiftMonth({ year, month }: YearMonth, by: number): YearMonth {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Months from one date's month to another's (2026-09-30 → 2026-11-01 = 2). */
function monthsBetween(from: string, to: string): number {
  const a = yearMonthOf(from);
  const b = yearMonthOf(to);
  return (b.year - a.year) * 12 + (b.month - a.month);
}

function lastDayOfMonth(year: number, month: number): number {
  const next = shiftMonth({ year, month }, 1);
  const firstOfNext = `${String(next.year).padStart(4, "0")}-${String(next.month).padStart(2, "0")}-01`;
  return Number(addDays(firstOfNext, -1).slice(8, 10));
}

/** `day` of a month, capped at the month's last day (day 30 in February → the 28th or 29th). */
export function statementDateIn(year: number, month: number, day: number): string {
  const capped = Math.min(day, lastDayOfMonth(year, month));
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(capped).padStart(2, "0")}`;
}

/** The statement date that closes the cycle holding `date`. */
function statementFor(date: string, statementDay: number): string {
  const { year, month } = yearMonthOf(date);
  const thisMonth = statementDateIn(year, month, statementDay);
  if (date <= thisMonth) return thisMonth;
  const next = shiftMonth({ year, month }, 1);
  return statementDateIn(next.year, next.month, statementDay);
}

function statementMonthsAfter(statement: string, by: number, statementDay: number): string {
  const { year, month } = shiftMonth(yearMonthOf(statement), by);
  return statementDateIn(year, month, statementDay);
}

/** The cycle a date falls in: (previous statement, statement], with its due date. */
export function cycleOf(date: string, settings: Pick<CardSettings, "statement_day" | "due_day">): Cycle {
  const statement = statementFor(date, settings.statement_day);
  const dueMonth = shiftMonth(yearMonthOf(statement), 1);
  return {
    start: statementMonthsAfter(statement, -1, settings.statement_day),
    statement,
    due: statementDateIn(dueMonth.year, dueMonth.month, settings.due_day),
  };
}

/**
 * Which installment of the purchase the statement bills: 0 on the purchase's
 * own statement (`00 DE n`), then 1, 2, … n. Negative for a statement before
 * the purchase; above n once it's fully billed.
 */
export function installmentNumber(purchase: CardPurchase, statement: string, statementDay: number): number {
  return monthsBetween(statementFor(purchase.date, statementDay), statement);
}

/** Principal billed by installments 1..k: k/n of the amount, rounded half-up to the minor unit. */
function principalBilledThrough(amount: Minor, installments: number, k: number): bigint {
  const n = BigInt(installments);
  return (2n * BigInt(k) * amount + n) / (2n * n);
}

/**
 * Principal of installment k (1..n), fixed principal: each is ≈ amount / n,
 * rounded so the n installments add up to the amount exactly.
 */
// UNVERIFIED: fixed principal for BBVA; check against a statement with `01 DE 12` lines (SPEC §6.3).
export function installmentPrincipal(amount: Minor, installments: number, k: number): Minor {
  return minor(
    principalBilledThrough(amount, installments, k) - principalBilledThrough(amount, installments, k - 1),
  );
}

/** One purchase's share of a cycle's interest ("show the math", #42). */
export type CardInterestLine<P extends CardPurchase = CardPurchase> = {
  purchase: P;
  /** k in `k DE n`: 0 on the purchase's own statement. */
  installment: number;
  installments: number;
  /** What the interest is charged on: the purchase (k = 0) or the principal not yet billed. */
  principal: Minor;
  rateEa: D;
  /** i_d = (1 + E.A.)^(1/B) − 1. */
  dailyRate: D;
  days: number;
  /** principal × i_d × days, unrounded, in minor units. */
  interest: D;
};

/**
 * One purchase's interest in a cycle from its start through `asOf` (at most
 * the statement date). Null when it bears none: 1 installment, no rate or 0 %,
 * not billed by this cycle, already fully billed, or no days counted yet.
 */
function purchaseInterestLine<P extends CardPurchase>(
  purchase: P,
  cycle: Cycle,
  settings: StatementSettings,
  asOf: string,
): CardInterestLine<P> | null {
  if (purchase.installments <= 1 || !purchase.rateEa || purchase.rateEa.isZero()) return null;
  const k = installmentNumber(purchase, cycle.statement, settings.statement_day);
  if (k < 0 || k > purchase.installments) return null;

  const dailyRate = eaToDaily(purchase.rateEa, settings.interest_day_count);
  let principal: Minor;
  let days: number;
  if (k === 0) {
    // 00 DE n: from the purchase to the statement, even though nothing is billed yet.
    if (purchase.date > asOf) return null;
    principal = purchase.amount;
    days = daysBetween(purchase.date, asOf) + (settings.interest_count_inclusive ? 1 : 0);
  } else {
    // Installment k: the principal not billed before it, from the cycle start.
    principal = minor(purchase.amount - principalBilledThrough(purchase.amount, purchase.installments, k - 1));
    days = daysBetween(cycle.start, asOf);
  }
  if (days <= 0) return null;
  return {
    purchase,
    installment: k,
    installments: purchase.installments,
    principal,
    rateEa: purchase.rateEa,
    dailyRate,
    days,
    interest: minorAsDecimal(principal).times(dailyRate).times(days),
  };
}

/** A cycle's interest, purchase by purchase, as the statement charges it. */
export type CycleInterestBreakdown<P extends CardPurchase = CardPurchase> = {
  /** The purchases that bear interest, in the order given. */
  lines: CardInterestLine<P>[];
  /** Σ line interest, unrounded. */
  total: D;
  /** The total rounded half-up once: the statement's interest. */
  interest: Minor;
};

/**
 * The interest a cycle has accrued through `asOf` (at most the statement
 * date), purchase by purchase: Σ principal × daily rate × days, simple daily
 * interest per purchase, rounded half-up once for the whole cycle.
 */
function breakdownThrough<P extends CardPurchase>(
  purchases: readonly P[],
  cycle: Cycle,
  settings: StatementSettings,
  asOf: string,
): CycleInterestBreakdown<P> {
  const until = asOf < cycle.statement ? asOf : cycle.statement;
  const lines = purchases.flatMap((purchase) => purchaseInterestLine(purchase, cycle, settings, until) ?? []);
  const total = lines.reduce((sum, line) => sum.plus(line.interest), new D(0));
  return { lines, total, interest: roundMinor(total) };
}

/**
 * The interest a cycle has accrued through `asOf` ("so far", on the card's
 * page): the same formula as `cycleInterest`, counting days up to `asOf`
 * instead of the statement date. A day past the statement counts as the
 * statement date.
 */
export function interestThrough(
  purchases: readonly CardPurchase[],
  cycle: Cycle,
  settings: StatementSettings,
  asOf: string,
): Minor {
  return breakdownThrough(purchases, cycle, settings, asOf).interest;
}

/**
 * The interest a statement charges: Σ principal × daily rate × days, simple
 * daily interest per purchase, rounded half-up once for the whole cycle.
 * Purchases at 1 installment, at 0 % or without a rate charge none.
 */
export function cycleInterest(purchases: readonly CardPurchase[], cycle: Cycle, settings: StatementSettings): Minor {
  return breakdownThrough(purchases, cycle, settings, cycle.statement).interest;
}

/** `cycleInterest` line by line ("show the math", #42): what each purchase adds. */
export function cycleInterestBreakdown<P extends CardPurchase>(
  purchases: readonly P[],
  cycle: Cycle,
  settings: StatementSettings,
): CycleInterestBreakdown<P> {
  return breakdownThrough(purchases, cycle, settings, cycle.statement);
}

/**
 * What a purchase will cost in interest over its life (#75, the interest-leak
 * alert): its line on every statement from its own (`00 DE n`) through
 * `n DE n`, the same formula as `cycleInterest`, rounded once. An estimate:
 * the bank rounds each statement as a whole. 0 for 1 installment, no rate or 0 %.
 */
export function purchaseLifetimeInterest(purchase: CardPurchase, settings: StatementSettings): Minor {
  const first = statementFor(purchase.date, settings.statement_day);
  let total = new D(0);
  for (let k = 0; k <= purchase.installments; k++) {
    const cycle = cycleOf(statementMonthsAfter(first, k, settings.statement_day), settings);
    const line = purchaseInterestLine(purchase, cycle, settings, cycle.statement);
    if (line) total = total.plus(line.interest);
  }
  return roundMinor(total);
}

/**
 * How far a purchase on installments is, as of the last closed statement:
 * installments billed (0..n: `billed DE n`) and the principal not billed yet.
 */
export function purchaseProgress(
  purchase: CardPurchase,
  lastStatement: string,
  statementDay: number,
): { billed: number; remaining: Minor } {
  const k = installmentNumber(purchase, lastStatement, statementDay);
  const billed = Math.min(Math.max(k, 0), purchase.installments);
  return {
    billed,
    remaining: minor(purchase.amount - principalBilledThrough(purchase.amount, purchase.installments, billed)),
  };
}

/**
 * Purchases on installments about to finish (#64, SPEC §8.3): already started
 * (at least `01 DE n`) with 1..`maxLeft` installments still to bill as of the
 * last closed statement. Same progress as the card's page (purchaseProgress);
 * keeps the input order.
 */
export function installmentsEndingSoon<P extends CardPurchase>(
  purchases: readonly P[],
  lastStatement: string,
  statementDay: number,
  maxLeft: number,
): { purchase: P; progress: { billed: number; remaining: Minor }; left: number }[] {
  return purchases
    .filter((purchase) => purchase.installments > 1)
    .map((purchase) => {
      const progress = purchaseProgress(purchase, lastStatement, statementDay);
      return { purchase, progress, left: purchase.installments - progress.billed };
    })
    .filter(({ progress, left }) => progress.billed >= 1 && left >= 1 && left <= maxLeft);
}

export type StatementProjection = {
  cycle: Cycle;
  /** Purchases dated in the cycle, every installment count. */
  facturacion: Minor;
  interest: Minor;
  /** Principal of the installments this statement bills (01 DE n and on). */
  installmentsDue: Minor;
  /** Purchases of the cycle at 1 installment: billed whole. */
  oneInstallmentCharges: Minor;
  /** All principal still owed + interest (no fees in v1). */
  pagoTotal: Minor;
  /** Installments due + 1-installment charges + interest. */
  pagoMinimo: Minor;
};

/** What the statement on `statement` will ask for (amounts > 0). */
export function statementProjection(
  purchases: readonly CardPurchase[],
  statement: string,
  settings: StatementSettings,
): StatementProjection {
  const cycle = cycleOf(statement, settings);
  let facturacion = 0n;
  let installmentsDue = 0n;
  let oneInstallmentCharges = 0n;
  let outstanding = 0n;

  for (const purchase of purchases) {
    const k = installmentNumber(purchase, cycle.statement, settings.statement_day);
    if (k < 0) continue;
    if (k === 0) facturacion += purchase.amount;
    if (purchase.installments <= 1) {
      // Billed whole on its own statement; earlier ones were paid.
      if (k === 0) {
        oneInstallmentCharges += purchase.amount;
        outstanding += purchase.amount;
      }
      continue;
    }
    if (k > purchase.installments) continue;
    if (k >= 1) installmentsDue += installmentPrincipal(purchase.amount, purchase.installments, k);
    outstanding += purchase.amount - principalBilledThrough(purchase.amount, purchase.installments, Math.max(k - 1, 0));
  }

  const interest = cycleInterest(purchases, cycle, settings);
  return {
    cycle,
    facturacion: minor(facturacion),
    interest,
    installmentsDue: minor(installmentsDue),
    oneInstallmentCharges: minor(oneInstallmentCharges),
    pagoTotal: minor(outstanding + interest),
    pagoMinimo: minor(installmentsDue + oneInstallmentCharges + interest),
  };
}

/** Idempotency key of the interest a statement charges: `card_interest:YYYY-MM`. */
export function cardInterestKey(statement: string): string {
  return `card_interest:${statement.slice(0, 7)}`;
}

export type CardInterestInput = {
  settings: StatementSettings;
  purchases: readonly CardPurchase[];
  /** Statements before it are in the opening balance already. */
  openingDate: string;
  /** Keys of the `installment_interest` rows already on the card. */
  postedKeys: readonly string[];
  /** Last day to post: the user's yesterday. */
  through: string;
};

/**
 * The `installment_interest` postings still missing (amounts < 0): one per
 * statement from the first one holding an interest-bearing purchase (and on or
 * after the opening date) through `through`, dated on the statement. A
 * statement with no interest, or already posted, posts nothing. Posted
 * statements are never recomputed.
 */
export function cardInterestPostings(input: CardInterestInput): InterestPosting[] {
  const { settings } = input;
  const bearing = input.purchases.filter((purchase) => purchase.installments > 1);
  if (bearing.length === 0) return [];

  const firstPurchase = bearing.reduce((first, purchase) => (purchase.date < first ? purchase.date : first), bearing[0]!.date);
  const fromPurchases = statementFor(firstPurchase, settings.statement_day);
  const fromOpening = statementFor(input.openingDate, settings.statement_day);
  const first = fromPurchases > fromOpening ? fromPurchases : fromOpening;

  const posted = new Set(input.postedKeys);
  const postings: InterestPosting[] = [];
  for (let i = 0; ; i++) {
    const statement = statementMonthsAfter(first, i, settings.statement_day);
    if (statement > input.through) break;
    const engineKey = cardInterestKey(statement);
    if (posted.has(engineKey)) continue;
    const interest = cycleInterest(bearing, cycleOf(statement, settings), settings);
    if (interest > 0n) postings.push({ date: statement, amount: minor(-interest), engineKey });
  }
  return postings;
}
