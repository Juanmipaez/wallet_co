import { todayInTimeZone } from "@/lib/dates";
import { addDays } from "@/lib/finance/dates";
import { parseCardSettings, parseInterestSettings, type CardSettings } from "@/lib/finance/engine-settings";
import type { Minor } from "@/lib/finance/money";
import type { DayCount, RatePeriod } from "@/lib/finance/rates";
import { dailySavingsInterest, type InterestPosting } from "@/lib/finance/savings";
import { cardInterestPostings, type CardPurchase } from "@/lib/finance/statement";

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

/** An unarchived credit card the job may post installment interest to. */
export type CardAccount = {
  id: string;
  userId: string;
  openingDate: string;
  /** Raw `engine_settings`; parsed here, so bad JSON reads as "not set up". */
  engineSettings: unknown;
  timezone: string;
  /** The owner's system "interest_fees" category; null if it's missing. */
  interestFeesCategoryId: string | null;
};

/** A card's purchases and the keys of the interest already posted to it. */
export type CardActivity = { purchases: CardPurchase[]; postedKeys: string[] };

export type EngineRow = InterestPosting & {
  userId: string;
  accountId: string;
  categoryId: string;
  kind: "interest" | "installment_interest";
};

/** What the job needs from the database. */
export type EngineDeps = {
  /** Every unarchived savings, checking and wallet account, with its rates. */
  listInterestAccounts: () => Promise<InterestAccount[]>;
  dailyFlows: (accountId: string) => Promise<DailyFlow[]>;
  /** Every unarchived credit card. */
  listCardAccounts: () => Promise<CardAccount[]>;
  cardActivity: (accountId: string) => Promise<CardActivity>;
  /** Inserts the rows, skipping any (account, engine_key) that exists. */
  insertEngineRows: (rows: EngineRow[]) => Promise<void>;
};

export type EngineResult =
  | { accountId: string; ok: true; through: string; posted: number }
  | { accountId: string; ok: false; error: string };

/**
 * The nightly engine job (SPEC §6.5): for each account with interest on,
 * posts the daily interest missing up to the owner's yesterday (§6.2), and for
 * each set-up card, the installment interest of every statement up to then
 * (§6.3). The engines replay the history every time and the insert skips
 * existing keys, so running it twice changes nothing. One failing account doesn't stop the rest.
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
  const cards = await deps.listCardAccounts();
  for (const card of cards) {
    const settings = parseCardSettings(card.engineSettings);
    if (!settings) continue;
    results.push(await postCardInterest(card, settings, now, deps));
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
      await deps.insertEngineRows(
        postings.map((posting) => ({
          ...posting,
          userId: account.userId,
          accountId: account.id,
          categoryId,
          kind: "interest" as const,
        })),
      );
    }
    return { accountId: account.id, ok: true, through, posted: postings.length };
  } catch (error) {
    return { accountId: account.id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function postCardInterest(
  card: CardAccount,
  settings: CardSettings,
  now: Date,
  deps: EngineDeps,
): Promise<EngineResult> {
  try {
    const categoryId = card.interestFeesCategoryId;
    if (!categoryId) throw new Error("missing interest_fees category");
    const through = addDays(todayInTimeZone(now, card.timezone), -1);

    const { purchases, postedKeys } = await deps.cardActivity(card.id);
    const postings = cardInterestPostings({ settings, purchases, openingDate: card.openingDate, postedKeys, through });

    if (postings.length > 0) {
      await deps.insertEngineRows(
        postings.map((posting) => ({
          ...posting,
          userId: card.userId,
          accountId: card.id,
          categoryId,
          kind: "installment_interest" as const,
        })),
      );
    }
    return { accountId: card.id, ok: true, through, posted: postings.length };
  } catch (error) {
    return { accountId: card.id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
