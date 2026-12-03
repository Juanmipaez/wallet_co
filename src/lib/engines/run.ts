import { todayInTimeZone } from "@/lib/dates";
import { addDays } from "@/lib/finance/dates";
import { parseInterestSettings } from "@/lib/finance/engine-settings";
import type { Minor } from "@/lib/finance/money";
import type { DayCount, RatePeriod } from "@/lib/finance/rates";
import { dailySavingsInterest, type InterestPosting } from "@/lib/finance/savings";

/** A savings, checking or wallet account the job may post interest to. */
export type InterestAccount = {
  id: string;
  userId: string;
  openingBalance: Minor;
  openingDate: string;
  /** Raw `engine_settings`; parsed here, so bad JSON reads as "interest off". */
  engineSettings: unknown;
  rates: RatePeriod[];
  /** The owner's IANA timezone: it decides which day is "yesterday". */
  timezone: string;
  /** The owner's system "savings_interest" category; null if it's missing. */
  interestCategoryId: string | null;
};

/** One day of an account's money: interest postings apart from everything else. */
export type DailyFlow = { date: string; flow: Minor; interest: Minor };

export type InterestRow = InterestPosting & { userId: string; accountId: string; categoryId: string };

/** What the job needs from the database. */
export type EngineDeps = {
  /** Every unarchived savings, checking and wallet account, with its rates. */
  listInterestAccounts: () => Promise<InterestAccount[]>;
  dailyFlows: (accountId: string) => Promise<DailyFlow[]>;
  /** Inserts the rows, skipping any (account, engine_key) that exists. */
  insertInterest: (rows: InterestRow[]) => Promise<void>;
};

export type EngineResult =
  | { accountId: string; ok: true; through: string; posted: number }
  | { accountId: string; ok: false; error: string };

/**
 * The nightly engine job (SPEC §6.5): for each account with interest on,
 * posts the interest missing up to the owner's yesterday. The engine replays
 * the account's history every time and the insert skips existing keys, so
 * running it twice changes nothing. One failing account doesn't stop the rest.
 * `now` is passed in so tests control it.
 */
export async function runEngines(now: Date, deps: EngineDeps): Promise<EngineResult[]> {
  const accounts = await deps.listInterestAccounts();
  const results: EngineResult[] = [];
  for (const account of accounts) {
    const settings = parseInterestSettings(account.engineSettings);
    if (!settings.interest_enabled) continue;
    results.push(await postInterest(account, settings.day_count, now, deps));
  }
  return results;
}

async function postInterest(
  account: InterestAccount,
  dayCount: DayCount,
  now: Date,
  deps: EngineDeps,
): Promise<EngineResult> {
  try {
    const categoryId = account.interestCategoryId;
    if (!categoryId) throw new Error("missing savings_interest category");
    const through = addDays(todayInTimeZone(now, account.timezone), -1);

    const days = await deps.dailyFlows(account.id);
    const postings = dailySavingsInterest({
      openingBalance: account.openingBalance,
      openingDate: account.openingDate,
      dayCount,
      rates: account.rates,
      flows: days.map(({ date, flow }) => ({ date, amount: flow })),
      posted: days.filter((day) => day.interest !== 0n).map(({ date, interest }) => ({ date, amount: interest })),
      through,
    });

    if (postings.length > 0) {
      await deps.insertInterest(
        postings.map((posting) => ({ ...posting, userId: account.userId, accountId: account.id, categoryId })),
      );
    }
    return { accountId: account.id, ok: true, through, posted: postings.length };
  } catch (error) {
    return { accountId: account.id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
