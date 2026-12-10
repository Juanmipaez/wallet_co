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

/** One replayed day: how its interest was worked out (SPEC §6.2). */
export type SavingsInterestDay = {
  date: string;
  /** The day's closing balance, without its own interest. */
  balance: Minor;
  /** The E.A. rate in effect that day. */
  rateEa: D;
  dayCount: DayCount;
  /** i_d = (1 + E.A.)^(1/B) − 1. */
  dailyRate: D;
  /** balance × i_d, unrounded, in minor units (0 when the balance is ≤ 0). */
  interest: D;
  /** The rounding remainder carried from the days before (|carry| ≤ ½ minor unit). */
  carryIn: D;
  /** interest + carryIn: what gets rounded. */
  owed: D;
  /** owed rounded half-up: the posting's amount (0 = nothing posted). */
  earned: Minor;
  /** owed − earned, carried to the next day. */
  carryOut: D;
};

/**
 * Replays every day from the first interest day (the later of the opening
 * date and the first rate) through `through`, and calls `visit` with each one.
 *
 * Each day's interest is `balance × daily rate + carry`, rounded half-up to
 * the minor unit, and the carry is what rounding left (always under half a
 * minor unit), so it needs no stored state. A day already posted counts with
 * the amount actually posted, but carries only its own rounding remainder: a
 * backdated change never comes back as a lump of back-interest.
 *
 * A day with a balance ≤ 0 or a 0 % rate earns nothing and keeps the carry.
 */
function replayDays(
  input: SavingsInterestInput,
  visit: (day: SavingsInterestDay, isNew: boolean) => void,
): void {
  const firstRate = input.rates.reduce<string | null>(
    (first, period) => (first === null || period.effectiveFrom < first ? period.effectiveFrom : first),
    null,
  );
  if (firstRate === null) return;
  const start = firstRate > input.openingDate ? firstRate : input.openingDate;
  if (input.through < start) return;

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

  let carry = new D(0);
  for (const date of eachDay(start, input.through)) {
    balance += flowsByDay.get(date) ?? 0n;

    // Rates are sorted and days move forward: advance to the one in effect today.
    const before = rateIndex;
    while (rateIndex + 1 < sortedRates.length && sortedRates[rateIndex + 1]!.effectiveFrom <= date) rateIndex++;
    if (rateIndex !== before) daily = eaToDaily(sortedRates[rateIndex]!.rateEa, input.dayCount);

    const carryIn = carry;
    let interest = new D(0);
    let earned: Minor = minor(0n);
    if (balance > 0n && daily.greaterThan(0)) {
      interest = minorAsDecimal(minor(balance)).times(daily);
      // > −0,5 because the interest is > 0 and the carry ≥ −0,5, so it never rounds below 0.
      const owed = interest.plus(carry);
      earned = roundMinor(owed);
      carry = owed.minus(earned.toString());
    }

    const isNew = lastPosted === null || date > lastPosted;
    visit(
      {
        date,
        balance: minor(balance),
        rateEa: sortedRates[rateIndex]!.rateEa,
        dayCount: input.dayCount,
        dailyRate: daily,
        interest,
        carryIn,
        owed: interest.plus(carryIn),
        earned,
        carryOut: carry,
      },
      isNew,
    );
    balance += isNew ? earned : (postedByDay.get(date) ?? 0n);
  }
}

/**
 * The interest postings still missing, from the day after the last posting
 * (or the first interest day) through `through` (see `replayDays`). Nothing
 * is posted on a day with a balance ≤ 0, a 0 % rate, or an amount that rounds
 * to 0 (its interest stays in the carry).
 */
export function dailySavingsInterest(input: SavingsInterestInput): InterestPosting[] {
  const postings: InterestPosting[] = [];
  replayDays(input, (day, isNew) => {
    if (isNew && day.earned > 0n) postings.push({ date: day.date, amount: day.earned, engineKey: savingsInterestKey(day.date) });
  });
  return postings;
}

/**
 * How the interest of one day was worked out ("show the math", #42): the same
 * replay the job runs, stopped at `date`. Null before the first interest day
 * or without a rate. Pass every posting in `posted`, that day's included: the
 * days before it count with what was actually posted, as they did for the job.
 */
export function savingsInterestDay(
  input: Omit<SavingsInterestInput, "through">,
  date: string,
): SavingsInterestDay | null {
  let found: SavingsInterestDay | null = null;
  replayDays({ ...input, through: date }, (day) => {
    if (day.date === date) found = day;
  });
  return found;
}

function sumByDay(amounts: readonly DayAmount[]): Map<string, bigint> {
  const byDay = new Map<string, bigint>();
  for (const { date, amount } of amounts) byDay.set(date, (byDay.get(date) ?? 0n) + amount);
  return byDay;
}
