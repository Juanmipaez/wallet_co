import { todayInTimeZone } from "@/lib/dates";
import { listAccounts } from "@/lib/db/accounts";
import { listCardPurchases } from "@/lib/db/card-purchases";
import { getProfilePrefs } from "@/lib/db/profile";
import { createClient } from "@/lib/db/server";
import { isBudgetCashType, toBaseAtDates, type DatedAmount } from "@/lib/finance/budget";
import { cardCoverage, cardOwed, type CardOwed, type CoverageState } from "@/lib/finance/card-coverage";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { minor, toMinor, type Minor } from "@/lib/finance/money";
import { cycleOf } from "@/lib/finance/statement";

export type CardCoverageLine = CardOwed & {
  accountId: string;
  name: string;
  /** The card's currency: `owed` is in it. */
  currency: string;
  state: CoverageState;
  /** What's missing when short, in base currency. */
  short: Minor;
};

export type CardCoverageView = {
  today: string;
  baseCurrency: string;
  locale: string;
  /** Cards with something to pay, by due date. */
  cards: CardCoverageLine[];
  /** Currencies left out because there's no rate for them. */
  missingRates: string[];
};

/**
 * Card coverage check (#56, SPEC §9) for every active, configured card: what
 * its next payment asks for and whether there's money for it by the due
 * date. Everything is compared in base currency at today's rate. Reads the
 * session (RLS: only the user's rows).
 */
export async function getCardCoverage(): Promise<CardCoverageView> {
  const prefs = await getProfilePrefs();
  const base = prefs.baseCurrency;
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const supabase = await createClient();

  const accounts = await listAccounts();
  const cards = accounts.flatMap((account) => {
    if (account.type !== "credit_card" || account.archived) return [];
    const settings = parseCardSettings(account.engineSettings);
    return settings ? [{ account, settings }] : [];
  });
  const empty: CardCoverageView = { today, baseCurrency: base, locale: prefs.locale, cards: [], missingRates: [] };
  if (cards.length === 0) return empty;

  // Payments count from the earliest last statement date of any card.
  const since = cards.map(({ settings }) => cycleOf(today, settings).start).sort()[0] ?? today;

  const [purchases, payments, balances, expected, rates] = await Promise.all([
    Promise.all(cards.map(({ account }) => listCardPurchases(account.id, today))),
    supabase
      .from("transactions")
      .select("account_id, date, amount_minor::text")
      .eq("kind", "transfer")
      .in(
        "account_id",
        cards.map(({ account }) => account.id),
      )
      .gt("amount_minor", 0)
      .gt("date", since)
      .lte("date", today)
      .overrideTypes<{ account_id: string; date: string; amount_minor: string }[], { merge: false }>(),
    supabase.rpc("account_balances_on", { p_date: today }),
    supabase
      .from("expected_income")
      .select("date, currency, amount_minor::text")
      .eq("status", "expected")
      .overrideTypes<{ date: string; currency: string; amount_minor: string }[], { merge: false }>(),
    supabase.rpc("fx_rates_on", { p_date: today }),
  ]);
  if (payments.error) throw payments.error;
  if (balances.error) throw balances.error;
  if (expected.error) throw expected.error;
  if (rates.error) throw rates.error;

  // Everything at today's rate: the last known one for each currency.
  const rateRows = rates.data.map((row) => ({ quote: row.quote, ratePerUsd: row.rate_per_usd, date: row.date }));
  const missing = new Set<string>();
  const toBase = (amounts: readonly DatedAmount[]): Minor => {
    const result = toBaseAtDates(amounts, base, rateRows);
    result.missing.forEach((code) => missing.add(code));
    return result.total;
  };
  const atToday = (currency: string, amount: Minor): DatedAmount => ({ date: today, currency, amount });

  const cash = toBase(
    balances.data
      .filter((row) => isBudgetCashType(row.type))
      .map((row) => atToday(row.currency, toMinor(row.balance_minor))),
  );
  const coming = expected.data.map((row) => ({
    date: row.date,
    amount: toBase([atToday(row.currency, toMinor(row.amount_minor))]),
  }));

  const owed = cards.map(({ account, settings }, index) => ({
    account,
    ...cardOwed({
      purchases: purchases[index] ?? [],
      settings,
      payments: payments.data
        .filter((row) => row.account_id === account.id)
        .map((row) => ({ date: row.date, amount: toMinor(row.amount_minor) })),
      openingDate: account.openingDate,
      openingDebt: minor(account.openingBalance < 0n ? -account.openingBalance : 0n),
      today,
    }),
  }));
  const coverage = cardCoverage(
    owed.map(({ account, due, owed: amount }) => ({
      id: account.id,
      due,
      owed: toBase([atToday(account.currency, amount)]),
    })),
    cash,
    coming,
  );

  const lines = owed
    .filter((card) => card.owed > 0n)
    .map(({ account, ...card }): CardCoverageLine => {
      const result = coverage.get(account.id) ?? { state: "covered", short: minor(0n) };
      return { ...card, accountId: account.id, name: account.name, currency: account.currency, ...result };
    })
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.name.localeCompare(b.name, prefs.locale)));

  return { ...empty, cards: lines, missingRates: [...missing].sort() };
}
