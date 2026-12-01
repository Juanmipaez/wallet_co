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

/** Decimals of `transactions.fx_rate` (numeric(20,10)). */
const STORED_RATE_DECIMALS = 10;
/** numeric(20,10) holds rates below 10^10. */
const MAX_STORED_RATE = new D("1e10");

/** Units of `inCurrency` per 1 unit of `outCurrency`, unrounded, from two positive amounts. */
function rateFromAmounts(out: Minor, outCurrency: string, inAmount: Minor, inCurrency: string): D {
  if (out <= 0n || inAmount <= 0n) throw new RangeError("Transfer amounts must be positive");
  return minorToDecimal(inAmount, inCurrency).dividedBy(minorToDecimal(out, outCurrency));
}

/**
 * The implied rate of a cross-currency transfer (SPEC §7): units of the "in"
 * currency per 1 unit of the "out" currency, in major units, rounded half-up to
 * the 10 decimals that `transactions.fx_rate` stores. Null when it doesn't fit
 * there (rounds to 0, or ≥ 10^10): the amounts are almost certainly a typo.
 */
export function impliedRate(
  out: Minor,
  outCurrency: string,
  inAmount: Minor,
  inCurrency: string,
): D | null {
  const rate = rateFromAmounts(out, outCurrency, inAmount, inCurrency).toDecimalPlaces(
    STORED_RATE_DECIMALS,
    D.ROUND_HALF_UP,
  );
  if (rate.isZero() || rate.greaterThanOrEqualTo(MAX_STORED_RATE)) return null;
  return rate;
}

/**
 * The same rate for display, quoted the way people read it: 1 unit of the
 * stronger currency in units of the weaker one ("1 USD = 3.921,50 COP"), so
 * the number is ≥ 1. Computed from the amounts, unrounded; the UI rounds.
 */
export function quotedRate(
  out: Minor,
  outCurrency: string,
  inAmount: Minor,
  inCurrency: string,
): { base: string; quote: string; rate: D } {
  const rate = rateFromAmounts(out, outCurrency, inAmount, inCurrency);
  return rate.greaterThanOrEqualTo(1)
    ? { base: outCurrency, quote: inCurrency, rate }
    : { base: inCurrency, quote: outCurrency, rate: new D(1).dividedBy(rate) };
}
