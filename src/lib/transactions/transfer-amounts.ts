import { evaluateAmount } from "@/lib/finance/calc";
import { D } from "@/lib/finance/decimal";
import { convertMinor, quotedRate, type FxRates } from "@/lib/finance/fx";
import { formatAmountInput } from "@/lib/finance/money";

/**
 * One row of `fx_rates_on`, as plain strings so a server component can pass it
 * to a client one (a Decimal doesn't serialize). The rate stays exact text.
 */
export type FxRateRow = { quote: string; ratePerUsd: string; date: string };

export function ratesFromRows(rows: readonly FxRateRow[]): FxRates {
  return new Map(rows.map((row) => [row.quote, { ratePerUsd: new D(row.ratePerUsd), date: row.date }]));
}

/**
 * What a cross-currency transfer's "received" field starts with (#23): the
 * typed amount converted at the stored rate, as text the user can edit.
 * "" when the accounts share a currency, the amount isn't valid yet or a
 * currency has no rate (then the user types it).
 */
export function suggestReceived(
  amountText: string,
  from: string,
  to: string,
  rates: FxRates,
): string {
  if (from === to) return "";
  const amount = evaluateAmount(amountText, from);
  if (amount === null) return "";
  const converted = convertMinor(amount, from, to, rates);
  if (converted === null || converted.amount <= 0n) return "";
  return formatAmountInput(converted.amount, to);
}

/** The rate the two typed amounts imply, quoted ≥ 1 ("1 USD = … COP"). Null until both are valid. */
export function typedRate(
  amountText: string,
  receivedText: string,
  from: string,
  to: string,
): { base: string; quote: string; rate: D } | null {
  const out = evaluateAmount(amountText, from);
  const received = evaluateAmount(receivedText, to);
  if (out === null || received === null) return null;
  return quotedRate(out, from, received, to);
}

/** A quoted rate for display: 2 decimals from 10 up ("3.921,50"), else 4 ("1,0935"). */
export function formatRate(rate: D, locale: string): string {
  const digits = rate.greaterThanOrEqualTo(10) ? 2 : 4;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(rate.toFixed(digits) as Intl.StringNumericLiteral);
}
