/**
 * "Plan & track" budget math (SPEC §9), all in the user's base currency.
 * Pure: the caller loads the ledger, rates and assignments and passes "today"
 * in through the months it asks for.
 */
import type { AccountType } from "./accounts";
import { addDays, daysBetween } from "./dates";
import { D } from "./decimal";
import { convertMinor, type FxRates } from "./fx";
import { minor, sumMinor, type Minor } from "./money";

/** A budget month, `YYYY-MM`. */
export type Month = string;

/** Accounts whose money can be assigned: "Cash" in SPEC §9. */
export const BUDGET_CASH_TYPES = ["cash", "savings", "checking", "wallet"] as const satisfies readonly AccountType[];

export function isBudgetCashType(type: AccountType): boolean {
  return (BUDGET_CASH_TYPES as readonly AccountType[]).includes(type);
}

/** Transaction kinds that count as received money: income and savings interest (SPEC §9). */
export const RECEIVED_KINDS = ["income", "interest"] as const;

export function isMonth(value: string): value is Month {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function monthOf(isoDate: string): Month {
  return isoDate.slice(0, 7);
}

/** `month` moved by `months` (negative goes back). */
export function addMonths(month: Month, months: number): Month {
  const [year = 0, mon = 1] = month.split("-").map(Number);
  const index = year * 12 + (mon - 1) + months;
  const y = Math.floor(index / 12);
  const mm = index - y * 12 + 1;
  return `${String(y).padStart(4, "0")}-${String(mm).padStart(2, "0")}`;
}

export function monthStart(month: Month): string {
  return `${month}-01`;
}

export function monthEnd(month: Month): string {
  return addDays(monthStart(addMonths(month, 1)), -1);
}

/**
 * The month the budget starts: the earliest month with a budget, or the
 * viewed month if that's earlier (or there's no budget yet). Its carryover is
 * the starting money.
 */
export function budgetStart(firstBudgetMonth: Month | null, viewed: Month): Month {
  return firstBudgetMonth !== null && firstBudgetMonth < viewed ? firstBudgetMonth : viewed;
}

/** One stored rate, as text (exact): units of `quote` per 1 USD from `date` on. */
export type DatedRateRow = { quote: string; ratePerUsd: string; date: string };

/** Each currency's last rate on or before `date` (a missing day uses the last known rate, SPEC §7). */
export function ratesOnDate(rows: readonly DatedRateRow[], date: string): FxRates {
  const latest = new Map<string, DatedRateRow>();
  for (const row of rows) {
    if (row.date > date) continue;
    const current = latest.get(row.quote);
    if (!current || row.date > current.date) latest.set(row.quote, row);
  }
  return new Map(
    [...latest].map(([quote, row]) => [quote, { ratePerUsd: new D(row.ratePerUsd), date: row.date }]),
  );
}

export type DatedAmount = { date: string; currency: string; amount: Minor };

/**
 * The sum of `amounts` in `base`, each converted at its date's rate (SPEC §7:
 * the budget uses the transaction date's rate). Amounts are summed exactly per
 * day and currency first, so each group is converted and rounded once.
 * Currencies with no rate on a day are left out and listed in `missing`.
 */
export function toBaseAtDates(
  amounts: readonly DatedAmount[],
  base: string,
  rates: readonly DatedRateRow[],
): { total: Minor; missing: string[] } {
  const groups = new Map<string, DatedAmount>();
  for (const { date, currency, amount } of amounts) {
    const key = `${date}|${currency}`;
    const group = groups.get(key);
    groups.set(key, { date, currency, amount: minor((group?.amount ?? 0n) + amount) });
  }

  const parts: Minor[] = [];
  const missing = new Set<string>();
  for (const { date, currency, amount } of groups.values()) {
    if (currency === base) {
      parts.push(amount);
      continue;
    }
    const converted = convertMinor(amount, currency, base, ratesOnDate(rates, date));
    if (converted) parts.push(converted.amount);
    else missing.add(currency);
  }
  return { total: sumMinor(parts), missing: [...missing].sort() };
}

export type BudgetInput = {
  /** First budget month (see budgetStart). */
  start: Month;
  /** Last month to compute, usually the viewed one. */
  through: Month;
  /** Cash accounts' balances at the end of the month before `start`, in base currency. */
  startingMoney: Minor;
  /** Per month: received money plus opening balances of cash accounts opened that month. */
  received: ReadonlyMap<Month, Minor>;
  /** Per month: everything assigned (each assignment once, parents and children alike). */
  assigned: ReadonlyMap<Month, Minor>;
};

export type BudgetMonthSummary = {
  month: Month;
  /** To assign of the month before; the starting money in the first month. */
  carryover: Minor;
  received: Minor;
  assigned: Minor;
  /** received + carryover − assigned. Negative = more assigned than there is. */
  toAssign: Minor;
};

/**
 * Each month from `start` through `through` (SPEC §9):
 * ToAssign_m = Received_m + Carryover_m − Assigned_m, Carryover_m = ToAssign_{m−1}.
 * Category leftovers don't roll over in v1, only unassigned money.
 */
export function budgetMonths(input: BudgetInput): BudgetMonthSummary[] {
  const summaries: BudgetMonthSummary[] = [];
  let carryover = input.startingMoney;
  for (let month = input.start; month <= input.through; month = addMonths(month, 1)) {
    const received = input.received.get(month) ?? minor(0n);
    const assigned = input.assigned.get(month) ?? minor(0n);
    const toAssign = minor(carryover + received - assigned);
    summaries.push({ month, carryover, received, assigned, toAssign });
    carryover = toAssign;
  }
  return summaries;
}

/**
 * A per-category amount (assigned or spent) with each parent's total: its own
 * amount plus its children's (a parent's row shows the total, SPEC §9).
 * Categories without an amount get 0.
 */
export function parentRollup(
  categories: readonly { id: string; parentId: string | null }[],
  amounts: ReadonlyMap<string, Minor>,
): Map<string, { own: Minor; total: Minor }> {
  const rollup = new Map<string, { own: Minor; total: Minor }>();
  for (const { id } of categories) {
    const own = amounts.get(id) ?? minor(0n);
    rollup.set(id, { own, total: own });
  }
  for (const { id, parentId } of categories) {
    if (parentId === null) continue;
    const parent = rollup.get(parentId);
    const child = rollup.get(id);
    if (parent && child) parent.total = minor(parent.total + child.own);
  }
  return rollup;
}

/** Transaction kinds that count as spending: expenses and engine charges (GMF, card interest). */
export const SPENT_KINDS = ["expense", "fee", "installment_interest"] as const;

function isSpentKind(kind: string): boolean {
  return (SPENT_KINDS as readonly string[]).includes(kind);
}

export type SpendingRow = {
  categoryId: string | null;
  kind: string;
  date: string;
  currency: string;
  /** As stored: negative for money out. */
  amount: Minor;
};

/**
 * Each category's own spending in `base`, positive (SPEC §9 Spent). Only
 * SPENT_KINDS count: transfers (card payments too), adjustments and income
 * never do. A card purchase counts on its own date. Rows without a category go
 * to `fallbackCategoryId` ("Otros gastos"). Converted at each date's rate like
 * toBaseAtDates; currencies with no rate are left out and listed in `missing`.
 */
export function spentByCategory(
  rows: readonly SpendingRow[],
  fallbackCategoryId: string,
  base: string,
  rates: readonly DatedRateRow[],
): { spent: Map<string, Minor>; missing: string[] } {
  const byCategory = new Map<string, DatedAmount[]>();
  for (const row of rows) {
    if (!isSpentKind(row.kind)) continue;
    const id = row.categoryId ?? fallbackCategoryId;
    const list = byCategory.get(id) ?? [];
    list.push({ date: row.date, currency: row.currency, amount: minor(-row.amount) });
    byCategory.set(id, list);
  }

  const spent = new Map<string, Minor>();
  const missing = new Set<string>();
  for (const [id, amounts] of byCategory) {
    const result = toBaseAtDates(amounts, base, rates);
    spent.set(id, result.total);
    result.missing.forEach((code) => missing.add(code));
  }
  return { spent, missing: [...missing].sort() };
}

export type CategoryProgress = {
  assigned: Minor;
  spent: Minor;
  /** assigned − spent; negative = overspent. */
  left: Minor;
  /** Share of the assigned money spent, 0–100, rounded down (for the bar only). */
  percent: number;
};

/** Assigned vs. spent for one category row. Spending with nothing assigned is a full bar. */
export function categoryProgress(assigned: Minor, spent: Minor): CategoryProgress {
  const left = minor(assigned - spent);
  let percent = 0;
  if (spent > 0n) {
    percent = assigned <= 0n || spent >= assigned ? 100 : Number((spent * 100n) / assigned);
  }
  return { assigned, spent, left, percent };
}

export type ExpectedCover = {
  /** The part of a negative To assign that expected money makes up. */
  covered: Minor;
  /** The part nothing makes up: assigned money that isn't there or expected. */
  short: Minor;
};

/**
 * How much of a negative To assign is covered by expected income (#54,
 * SPEC §9). Expected money never adds to To assign: it only explains a
 * shortfall. `expected` is the month's pending expected income in base
 * currency (items dated up to the month's end, overdue ones included).
 */
export function expectedCover(toAssign: Minor, expected: Minor): ExpectedCover {
  const shortfall = toAssign < 0n ? -toAssign : 0n;
  const available = expected > 0n ? expected : 0n;
  const covered = shortfall < available ? shortfall : available;
  return { covered: minor(covered), short: minor(shortfall - covered) };
}

export type DatedAssignment = {
  categoryId: string;
  amount: Minor;
  /** When the assignment was last changed (timestamptz as text). */
  updatedAt: string;
};

/**
 * The categories marked as relying on expected money (#54, SPEC §9): the
 * month's assignments from the most recently changed back, until they add
 * up to `covered`. The money assigned last is the money that wasn't there.
 * Ties go by category id, so the result doesn't depend on the input order.
 */
export function relyingCategories(assignments: readonly DatedAssignment[], covered: Minor): Set<string> {
  const relying = new Set<string>();
  let left: bigint = covered;
  const newestFirst = [...assignments].sort((a, b) => {
    const at = Date.parse(a.updatedAt);
    const bt = Date.parse(b.updatedAt);
    if (at !== bt) return bt - at;
    return a.categoryId < b.categoryId ? -1 : a.categoryId > b.categoryId ? 1 : 0;
  });
  for (const { categoryId, amount } of newestFirst) {
    if (left <= 0n) break;
    if (amount <= 0n) continue;
    relying.add(categoryId);
    left -= amount;
  }
  return relying;
}

export type FlexibleCategory = { id: string; parentId: string | null; isFixed: boolean };

/**
 * The flexible money still unspent this month (#55, SPEC §9). Categories are
 * grouped by parent like the rows' bars: money assigned to a parent covers
 * its children's spending. In each group only the flexible members
 * (`isFixed` false) count, and a group never adds less than 0, so one
 * overspent group doesn't eat into another's money. A child whose parent
 * isn't listed is its own group.
 */
export function flexibleLeft(
  categories: readonly FlexibleCategory[],
  assigned: ReadonlyMap<string, Minor>,
  spent: ReadonlyMap<string, Minor>,
): Minor {
  const ids = new Set(categories.map((c) => c.id));
  const groups = new Map<string, bigint>();
  for (const { id, parentId, isFixed } of categories) {
    if (isFixed) continue;
    const group = parentId !== null && ids.has(parentId) ? parentId : id;
    const net = (assigned.get(id) ?? 0n) - (spent.get(id) ?? 0n);
    groups.set(group, (groups.get(group) ?? 0n) + net);
  }
  let total = 0n;
  for (const net of groups.values()) if (net > 0n) total += net;
  return minor(total);
}

/** Days from `today` through the end of `month`, today included; null if today isn't in it. */
export function daysLeftInMonth(month: Month, today: string): number | null {
  if (monthOf(today) !== month) return null;
  return daysBetween(today, monthEnd(month)) + 1;
}

export type SafeToSpend = {
  /** Flexible money left, less assigned money that isn't there or expected. Never negative. */
  available: Minor;
  /** Days left in the month, today included. */
  daysLeft: number;
  /** available ÷ daysLeft, rounded down to the minor unit. */
  perDay: Minor;
};

/**
 * Safe to spend today (#55, SPEC §9): the flexible money left, less the
 * month's `short` (over-assigned money that expected income doesn't cover,
 * see expectedCover), split over the days left. Null when `today` isn't in
 * `month`: it only makes sense for the current month.
 */
export function safeToSpend(input: { month: Month; today: string; flexibleLeft: Minor; short: Minor }): SafeToSpend | null {
  const daysLeft = daysLeftInMonth(input.month, input.today);
  if (daysLeft === null) return null;
  const rest = input.flexibleLeft - (input.short > 0n ? input.short : 0n);
  const available = rest > 0n ? rest : 0n;
  return { available: minor(available), daysLeft, perDay: minor(available / BigInt(daysLeft)) };
}

/**
 * Expected income due soon, for Home (#61, SPEC §8.3): items still
 * `expected` and dated up to `days` after `today`, overdue ones included.
 * Oldest first, so overdue items lead; same-day items keep their order.
 */
export function expectedDueSoon<T extends { date: string; status: string }>(
  items: readonly T[],
  today: string,
  days: number,
): T[] {
  const through = addDays(today, days);
  return items
    .filter((item) => item.status === "expected" && item.date <= through)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
