import { eachDay } from "./dates";
import { D } from "./decimal";
import { minor, minorAsDecimal, roundMinor, type Minor } from "./money";
import { eaToDaily, type DayCount, type RatePeriod } from "./rates";

/**
 * Daily savings interest (SPEC §6.2): each day's closing balance earns that
 * day's E.A. rate as a daily rate, posted as one `interest` transaction per
 * day, which the next day's balance includes (daily compounding, like a Nu
 * cajita).
 */

/** Money on one local day; several entries for the same day add up. */
export type DayAmount = { date: string; amount: Minor };

export type SavingsInterestInput = {
  openingBalance: Minor;
  /** The opening balance is the balance from this day on. */
  openingDate: string;
  dayCount: DayCount;
  /** The account's rate history (`account_rates`), any order. */
  rates: readonly RatePeriod[];
  /** Every transaction of the account except its interest postings, by date. */
  flows: readonly DayAmount[];
  /** Interest already posted, by the day it was earned. */
  posted: readonly DayAmount[];
  /** Last day to post: the user's yesterday. */
  through: string;
};

export type InterestPosting = { date: string; amount: Minor; engineKey: string };

/** Idempotency key of the interest earned on `date` (YYYY-MM-DD). */
export function savingsInterestKey(date: string): string {
  return `interest:${date}`;
}

/**
 * The interest postings still missing, from the day after the last posting
 * (or the first interest day) through `through`.
 *
 * The first interest day is the later of the opening date and the first rate.
 * From there every day is replayed, so the carried remainder needs no stored
 * state: each day's interest is `balance × daily rate + carry`, rounded
 * half-up to the minor unit, and the carry is what rounding left (always
 * under half a minor unit). Days already posted count with the amount actually
 * posted, but carry only their own rounding remainder: a backdated change never
 * comes back as a lump of back-interest.
 *
 * Nothing is posted on a day with a balance ≤ 0, a 0 % rate, or an amount
 * that rounds to 0 (its interest stays in the carry).
 */
export function dailySavingsInterest(input: SavingsInterestInput): InterestPosting[] {
  const firstRate = input.rates.reduce<string | null>(
    (first, period) => (first === null || period.effectiveFrom < first ? period.effectiveFrom : first),
    null,
  );
  if (firstRate === null) return [];
  const start = firstRate > input.openingDate ? firstRate : input.openingDate;
  if (input.through < start) return [];

  const flowsByDay = sumByDay(input.flows);
  const postedByDay = sumByDay(input.posted);
  const lastPosted = [...postedByDay.keys()].reduce<string | null>(
    (last, date) => (last === null || date > last ? date : last),
    null,
  );

  // Everything before the first interest day, interest included, is just balance.
  let balance: bigint = input.openingBalance;
  for (const [date, amount] of flowsByDay) if (date < start) balance += amount;
  for (const [date, amount] of postedByDay) if (date < start) balance += amount;

  const sortedRates = [...input.rates].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  let rateIndex = -1;
  let daily = new D(0);

  const postings: InterestPosting[] = [];
  let carry = new D(0);
  for (const date of eachDay(start, input.through)) {
    balance += flowsByDay.get(date) ?? 0n;

    // Rates are sorted and days move forward: advance to the one in effect today.
    const before = rateIndex;
    while (rateIndex + 1 < sortedRates.length && sortedRates[rateIndex + 1]!.effectiveFrom <= date) rateIndex++;
    if (rateIndex !== before) daily = eaToDaily(sortedRates[rateIndex]!.rateEa, input.dayCount);

    let earned: Minor = minor(0n);
    if (balance > 0n && daily.greaterThan(0)) {
      // > −0,5 because the interest is > 0 and the carry ≥ −0,5, so it never rounds below 0.
      const owed = minorAsDecimal(minor(balance)).times(daily).plus(carry);
      earned = roundMinor(owed);
      carry = owed.minus(earned.toString());
    }

    const isNew = lastPosted === null || date > lastPosted;
    if (isNew) {
      if (earned > 0n) postings.push({ date, amount: earned, engineKey: savingsInterestKey(date) });
      balance += earned;
    } else {
      balance += postedByDay.get(date) ?? 0n;
    }
  }
  return postings;
}

function sumByDay(amounts: readonly DayAmount[]): Map<string, bigint> {
  const byDay = new Map<string, bigint>();
  for (const { date, amount } of amounts) byDay.set(date, (byDay.get(date) ?? 0n) + amount);
  return byDay;
}
