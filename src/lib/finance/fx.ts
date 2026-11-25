import { D } from "./decimal";
import { decimalToMinor, minorToDecimal, type Minor } from "./money";

/** Rates are stored as units of a currency per 1 USD; USD itself is always 1 (SPEC §7). */
export const FX_PIVOT = "USD";

/** A rate older than this many days is shown as stale (ADR 0008). */
export const STALE_RATE_DAYS = 4;

/** One currency's rate: units per 1 USD, and the day it's from (`YYYY-MM-DD`). */
export type FxRate = { ratePerUsd: D; date: string };

/** Rates by currency code, without USD. Usually the result of `fx_rates_on(today)`. */
export type FxRates = ReadonlyMap<string, FxRate>;

/** Units of `to` per 1 unit of `from`. `date` is the older rate used; null if none was needed. */
export type CrossRate = { rate: D; date: string | null };

function perUsd(currency: string, rates: FxRates): CrossRate | null {
  if (currency === FX_PIVOT) return { rate: new D(1), date: null };
  const rate = rates.get(currency);
  return rate ? { rate: rate.ratePerUsd, date: rate.date } : null;
}

function olderDate(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  return a < b ? a : b;
}

/** rate(from → to) = r_to / r_from, crossing through USD. Null if either side has no rate. */
export function crossRate(from: string, to: string, rates: FxRates): CrossRate | null {
  if (from === to) return { rate: new D(1), date: null };
  const fromRate = perUsd(from, rates);
  const toRate = perUsd(to, rates);
  if (!fromRate || !toRate) return null;
  return {
    rate: toRate.rate.dividedBy(fromRate.rate),
    date: olderDate(fromRate.date, toRate.date),
  };
}

/**
 * Converts minor units of `from` into minor units of `to`, rounding half-up
 * once at the end. Null when there's no rate for either currency.
 */
export function convertMinor(
  amount: Minor,
  from: string,
  to: string,
  rates: FxRates,
): { amount: Minor; rateDate: string | null } | null {
  if (from === to) return { amount, rateDate: null };
  const cross = crossRate(from, to, rates);
  if (!cross) return null;
  const converted = decimalToMinor(minorToDecimal(amount, from).times(cross.rate), to);
  if (converted === null) throw new Error(`Converted amount out of range: ${amount} ${from}`);
  return { amount: converted, rateDate: cross.date };
}

/** Days from `from` to `to`, both `YYYY-MM-DD`. */
function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** True when a rate from `rateDate` is too old to use on `today` without a warning. */
export function isRateStale(
  rateDate: string,
  today: string,
  maxAgeDays: number = STALE_RATE_DAYS,
): boolean {
  return daysBetween(rateDate, today) > maxAgeDays;
}
