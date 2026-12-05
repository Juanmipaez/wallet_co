import { todayInTimeZone } from "@/lib/dates";
import { buildCategoryTree } from "@/lib/categories/tree";
import { listCategories, type Category } from "@/lib/db/categories";
import { listExpectedIncome, type ExpectedIncome } from "@/lib/db/expected-income";
import { getProfilePrefs } from "@/lib/db/profile";
import { createClient } from "@/lib/db/server";
import {
  addMonths,
  categoryProgress,
  parentRollup,
  BUDGET_CASH_TYPES,
  budgetMonths,
  budgetStart,
  expectedCover,
  flexibleLeft,
  isBudgetCashType,
  isMonth,
  monthEnd,
  monthOf,
  monthStart,
  RECEIVED_KINDS,
  relyingCategories,
  safeToSpend,
  SPENT_KINDS,
  spentByCategory,
  toBaseAtDates,
  type BudgetMonthSummary,
  type CategoryProgress,
  type DatedAmount,
  type DatedAssignment,
  type ExpectedCover,
  type DatedRateRow,
  type SafeToSpend,
  type Month,
} from "@/lib/finance/budget";
import { FX_PIVOT } from "@/lib/finance/fx";
import { minor, toMinor, type Minor } from "@/lib/finance/money";

/** The API returns at most this many rows per request (max_rows in supabase/config.toml). */
const PAGE_SIZE = 1000;

/** Reads every page of a query that has a stable order. */
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export type BudgetCategoryLine = {
  category: Category;
  /** This category's own assignment (what its field edits). */
  own: Minor;
  /**
   * Assigned vs. spent this month. A parent's includes its children's
   * assignments and spending (SPEC §9).
   */
  progress: CategoryProgress;
  /** Its own assignment is (partly) money that's only expected (#54, SPEC §9). */
  relying: boolean;
};

export type BudgetExpected = {
  /** The month's list: pending items (any date), and received or cancelled ones dated in it. */
  items: ExpectedIncome[];
  /** Pending items dated up to the month's end, in base currency at the latest rate. */
  total: Minor;
} & ExpectedCover;

export type BudgetView = {
  month: Month;
  /** Months the switcher offers: from the oldest account's month through next month. */
  firstMonth: Month;
  lastMonth: Month;
  currentMonth: Month;
  /** Today in the profile timezone (overdue expected income is dated before it). */
  today: string;
  baseCurrency: string;
  locale: string;
  summary: BudgetMonthSummary;
  /** Everything spent in the month, every expense category ("Otros gastos" too), in base currency (#57). */
  spent: Minor;
  /** True when this is the budget's first month: its carryover is the starting money. */
  isFirstMonth: boolean;
  /** Expense categories in tree order: each parent followed by its children. */
  lines: BudgetCategoryLine[];
  expected: BudgetExpected;
  /** Safe to spend today (#55); null unless this is the current month. */
  safeToSpend: SafeToSpend | null;
  /** Currencies left out of the totals because there's no rate for them. */
  missingRates: string[];
};

/** The month to show: `requested` if valid and in range, else the current month. */
function pickMonth(requested: string | undefined, first: Month, last: Month, current: Month): Month {
  if (requested && isMonth(requested) && requested >= first && requested <= last) return requested;
  return current;
}

/**
 * Everything the Budget screen needs for one month (#52, SPEC §9). Reads the
 * session (RLS: only the user's rows). Amounts and rates are read as text so
 * they never pass through a float.
 */
export async function getBudgetView(requestedMonth: string | undefined): Promise<BudgetView> {
  const prefs = await getProfilePrefs();
  const supabase = await createClient();
  const base = prefs.baseCurrency;
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const currentMonth = monthOf(today);

  const [firstBudget, oldestAccount, categories] = await Promise.all([
    supabase.from("budget_months").select("month").order("month").limit(1).maybeSingle(),
    supabase.from("accounts").select("opening_date").order("opening_date").limit(1).maybeSingle(),
    listCategories(),
  ]);
  if (firstBudget.error) throw firstBudget.error;
  if (oldestAccount.error) throw oldestAccount.error;

  const firstBudgetMonth = firstBudget.data?.month ?? null;
  const oldestMonth = oldestAccount.data ? monthOf(oldestAccount.data.opening_date) : currentMonth;
  const firstMonth = [oldestMonth, firstBudgetMonth ?? currentMonth, currentMonth].sort()[0] ?? currentMonth;
  const lastMonth = addMonths(currentMonth, 1);
  const month = pickMonth(requestedMonth, firstMonth, lastMonth, currentMonth);

  const start = budgetStart(firstBudgetMonth, month);
  const startingDay = monthEnd(addMonths(start, -1));
  const from = monthStart(start);
  const through = monthEnd(month);

  const [startBalances, inflows, openings, assignments, outflows, expectedItems] = await Promise.all([
    supabase.rpc("account_balances_on", { p_date: startingDay }),
    readAll((a, b) =>
      supabase
        .from("transactions")
        .select("id, date, amount_minor::text, account:accounts (currency)")
        .in("kind", [...RECEIVED_KINDS])
        .gte("date", from)
        .lte("date", through)
        .order("date")
        .order("id")
        .range(a, b)
        .overrideTypes<{ id: string; date: string; amount_minor: string; account: { currency: string } }[], {
          merge: false;
        }>(),
    ),
    supabase
      .from("accounts")
      .select("opening_date, currency, opening_balance_minor::text")
      .in("type", [...BUDGET_CASH_TYPES])
      .gte("opening_date", from)
      .lte("opening_date", through)
      .overrideTypes<{ opening_date: string; currency: string; opening_balance_minor: string }[], { merge: false }>(),
    readAll((a, b) =>
      supabase
        .from("budget_assignments")
        .select("id, category_id, amount_minor::text, updated_at, budget_month:budget_months!inner (month)")
        .gte("budget_month.month", start)
        .lte("budget_month.month", month)
        .order("id")
        .range(a, b)
        .overrideTypes<
          {
            id: string;
            category_id: string;
            amount_minor: string;
            updated_at: string;
            budget_month: { month: string };
          }[],
          { merge: false }
        >(),
    ),
    // Spending of the viewed month (#53): expenses and engine charges.
    readAll((a, b) =>
      supabase
        .from("transactions")
        .select("id, date, kind, category_id, amount_minor::text, account:accounts (currency)")
        .in("kind", [...SPENT_KINDS])
        .gte("date", monthStart(month))
        .lte("date", through)
        .order("date")
        .order("id")
        .range(a, b)
        .overrideTypes<
          {
            id: string;
            date: string;
            kind: string;
            category_id: string | null;
            amount_minor: string;
            account: { currency: string };
          }[],
          { merge: false }
        >(),
    ),
    listExpectedIncome(monthStart(month), through),
  ]);
  if (startBalances.error) throw startBalances.error;
  if (openings.error) throw openings.error;

  // Starting money: cash accounts' balances at the end of the month before the start.
  const starting: DatedAmount[] = startBalances.data
    .filter((row) => isBudgetCashType(row.type))
    .map((row) => ({ date: startingDay, currency: row.currency, amount: toMinor(row.balance_minor) }));

  // Received per month: income, savings interest, and cash accounts opened that month.
  const receivedByMonth = new Map<Month, DatedAmount[]>();
  const addReceived = (amount: DatedAmount) => {
    const key = monthOf(amount.date);
    receivedByMonth.set(key, [...(receivedByMonth.get(key) ?? []), amount]);
  };
  for (const row of inflows) {
    addReceived({ date: row.date, currency: row.account.currency, amount: toMinor(row.amount_minor) });
  }
  for (const row of openings.data) {
    addReceived({ date: row.opening_date, currency: row.currency, amount: toMinor(row.opening_balance_minor) });
  }

  // Expected money (#54): items still expected dated up to the month's end,
  // overdue ones included. They haven't arrived, so each is converted at the
  // latest rate known for the month instead of its own date.
  const pending: DatedAmount[] = expectedItems
    .filter((item) => item.status === "expected" && item.date <= through)
    .map((item) => ({ date: through, currency: item.currency, amount: item.amount }));

  // Rates for every day involved; only the currencies that need converting.
  const currencies = new Set(
    [
      ...starting,
      ...[...receivedByMonth.values()].flat(),
      ...outflows.map((row) => row.account),
      ...pending,
    ].map((a) => a.currency),
  );
  currencies.delete(base);
  const quotes = [...currencies, base].filter((code) => code !== FX_PIVOT);
  const rates = await readRates(supabase, quotes, startingDay, through, currencies.size > 0);

  const missing = new Set<string>();
  const toBase = (amounts: readonly DatedAmount[]): Minor => {
    const result = toBaseAtDates(amounts, base, rates);
    result.missing.forEach((code) => missing.add(code));
    return result.total;
  };

  const startingMoney = toBase(starting);
  const received = new Map([...receivedByMonth].map(([key, amounts]) => [key, toBase(amounts)]));

  const assignedByMonth = new Map<Month, Minor>();
  const thisMonth = new Map<string, Minor>();
  const thisMonthDated: DatedAssignment[] = [];
  for (const row of assignments) {
    const amount = toMinor(row.amount_minor);
    const key = row.budget_month.month;
    assignedByMonth.set(key, minor((assignedByMonth.get(key) ?? 0n) + amount));
    if (key === month) {
      thisMonth.set(row.category_id, amount);
      thisMonthDated.push({ categoryId: row.category_id, amount, updatedAt: row.updated_at });
    }
  }

  // Expenses without a category count in "Otros gastos", the spec's fallback.
  const fallback = categories.find((c) => c.systemKey === "other_expense")?.id ?? "";
  const spending = spentByCategory(
    outflows.map((row) => ({
      categoryId: row.category_id,
      kind: row.kind,
      date: row.date,
      currency: row.account.currency,
      amount: toMinor(row.amount_minor),
    })),
    fallback,
    base,
    rates,
  );
  spending.missing.forEach((code) => missing.add(code));

  const months = budgetMonths({ start, through: month, startingMoney, received, assigned: assignedByMonth });
  const summary = months[months.length - 1];
  if (!summary) throw new Error(`No budget summary for ${month}`);

  const expectedTotal = toBase(pending);
  const cover = expectedCover(summary.toAssign, expectedTotal);
  const relying = relyingCategories(thisMonthDated, cover.covered);
  const safe = safeToSpend({
    month,
    today,
    flexibleLeft: flexibleLeft(budgetCategories(categories), thisMonth, spending.spent),
    short: cover.short,
  });

  return {
    month,
    firstMonth,
    lastMonth,
    currentMonth,
    today,
    baseCurrency: base,
    locale: prefs.locale,
    summary,
    spent: minor([...spending.spent.values()].reduce((sum, amount) => sum + amount, 0n)),
    isFirstMonth: start === month,
    lines: budgetLines(categories, thisMonth, spending.spent, relying, prefs.locale),
    expected: { items: expectedItems, total: expectedTotal, ...cover },
    safeToSpend: safe,
    missingRates: [...missing].sort(),
  };
}

/** Stored rates for `quotes` from the last one on or before `from` through `through`. */
async function readRates(
  supabase: Awaited<ReturnType<typeof createClient>>,
  quotes: readonly string[],
  from: string,
  through: string,
  needed: boolean,
): Promise<DatedRateRow[]> {
  if (!needed || quotes.length === 0) return [];
  const [seed, rows] = await Promise.all([
    supabase.rpc("fx_rates_on", { p_date: from }),
    readAll((a, b) =>
      supabase
        .from("fx_rates")
        .select("date, quote, rate_per_usd::text")
        .in("quote", [...quotes])
        .gt("date", from)
        .lte("date", through)
        .order("date")
        .order("quote")
        .range(a, b)
        .overrideTypes<{ date: string; quote: string; rate_per_usd: string }[], { merge: false }>(),
    ),
  ]);
  if (seed.error) throw seed.error;
  return [
    ...seed.data
      .filter((row) => quotes.includes(row.quote))
      .map((row) => ({ quote: row.quote, ratePerUsd: row.rate_per_usd, date: row.date })),
    ...rows.map((row) => ({ quote: row.quote, ratePerUsd: row.rate_per_usd, date: row.date })),
  ];
}

/** Expense categories the budget plans for: "Ajustes" isn't something to plan for. */
function budgetCategories(categories: readonly Category[]): Category[] {
  return categories.filter((c) => c.kind === "expense" && c.systemKey !== "adjustments_out");
}

/**
 * Expense categories for the budget, in the categories screen's order (each
 * parent followed by its children): active ones, plus archived ones that
 * still have money assigned or spending this month, so it stays visible.
 * "Ajustes" is left out: reconcile differences aren't something to plan for.
 */
function budgetLines(
  categories: readonly Category[],
  assigned: ReadonlyMap<string, Minor>,
  spent: ReadonlyMap<string, Minor>,
  relying: ReadonlySet<string>,
  locale: string,
): BudgetCategoryLine[] {
  const expense = budgetCategories(categories);
  const assignedRollup = parentRollup(expense, assigned);
  const spentRollup = parentRollup(expense, spent);
  const zero = { own: minor(0n), total: minor(0n) };
  const hasMoney = (c: Category) =>
    (assignedRollup.get(c.id)?.total ?? 0n) > 0n || (spentRollup.get(c.id)?.total ?? 0n) !== 0n;
  const shown = expense.filter((c) => !c.archived || hasMoney(c));

  const line = (category: Category): BudgetCategoryLine => {
    const a = assignedRollup.get(category.id) ?? zero;
    const s = spentRollup.get(category.id) ?? zero;
    return {
      category,
      own: a.own,
      progress: categoryProgress(a.total, s.total),
      relying: relying.has(category.id),
    };
  };
  return buildCategoryTree(shown, locale).flatMap((node) => [line(node.category), ...node.children.map(line)]);
}
