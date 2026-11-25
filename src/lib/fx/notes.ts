import type { AccountsTotal } from "@/lib/finance/accounts";
import { isRateStale } from "@/lib/finance/fx";

/** A group of currencies and the oldest rate date among them. */
export type RateNote = { currencies: string[]; date: string };

/**
 * What to say under the accounts total (SPEC §7: missing day → last known
 * rate, flagged):
 * - `converted`: currencies included at a recent rate.
 * - `stale`: included, but the rate is older than STALE_RATE_DAYS.
 * - `missing`: left out, there's no rate at all.
 */
export type TotalNotes = { converted: RateNote | null; stale: RateNote | null; missing: string[] };

function note(items: AccountsTotal["converted"]): RateNote | null {
  if (items.length === 0) return null;
  return {
    currencies: items.map((item) => item.currency).sort(),
    date: items.map((item) => item.rateDate).sort()[0] as string,
  };
}

export function totalNotes(total: AccountsTotal, today: string): TotalNotes {
  const stale = total.converted.filter((item) => isRateStale(item.rateDate, today));
  const fresh = total.converted.filter((item) => !isRateStale(item.rateDate, today));
  return { converted: note(fresh), stale: note(stale), missing: total.missing };
}

/** "USD y EUR" / "USD and EUR". */
export function formatCurrencyList(currencies: readonly string[], locale: string): string {
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(currencies);
}

/** A rate's date, short: "25 de nov" / "Nov 25", with the year when it isn't this year's. */
export function formatRateDate(isoDate: string, today: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: isoDate.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}
