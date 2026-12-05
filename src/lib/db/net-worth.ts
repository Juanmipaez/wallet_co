import { todayInTimeZone } from "@/lib/dates";
import { listAccounts } from "@/lib/db/accounts";
import { getRatesOn } from "@/lib/db/fx";
import { getProfilePrefs } from "@/lib/db/profile";
import { accountsTotal, type AccountsTotal } from "@/lib/finance/accounts";
import type { FxRates } from "@/lib/finance/fx";

export type NetWorth = {
  /** Active accounts' balances in base currency at today's rate. */
  sum: AccountsTotal;
  /** Today in the profile timezone: the rates' "today" and the stale check's. */
  today: string;
  baseCurrency: string;
  locale: string;
};

/**
 * Net worth (SPEC §7): active accounts converted at today's rate, "today" in
 * the user's timezone. Shared by Accounts and Home (#57). Reads the session.
 */
export async function getNetWorth(): Promise<NetWorth> {
  const [accounts, prefs] = await Promise.all([listAccounts(), getProfilePrefs()]);
  const active = accounts.filter((account) => !account.archived);
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const needsRates = active.some((account) => account.currency !== prefs.baseCurrency);
  const rates: FxRates = needsRates ? await getRatesOn(today) : new Map();

  return {
    sum: accountsTotal(active, prefs.baseCurrency, rates),
    today,
    baseCurrency: prefs.baseCurrency,
    locale: prefs.locale,
  };
}
