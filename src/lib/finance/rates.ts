import { D } from "./decimal";

/**
 * Interest rate conversions and helpers (SPEC §6.1). Rates are decimal
 * fractions (0.0935 = 9,35 %), never floats.
 */

/** Days in the interest year: banks use 365 or 360. */
export type DayCount = 365 | 360;

/** Effective annual (E.A.) → daily rate: (1 + EA)^(1/B) − 1. */
export function eaToDaily(ea: D, dayCount: DayCount): D {
  return ea.plus(1).pow(new D(1).div(dayCount)).minus(1);
}

/** Effective annual (E.A.) → monthly rate: (1 + EA)^(1/12) − 1. */
export function eaToMonthly(ea: D): D {
  return ea.plus(1).pow(new D(1).div(12)).minus(1);
}

/**
 * E.A. → M.V. (mensual vencida). Colombian statements quote M.V. as the
 * monthly periodic rate (BBVA: 29,21 % E.A. = 2,16 % M.V.), so it is the
 * same number as `eaToMonthly`.
 */
export function eaToMv(ea: D): D {
  return eaToMonthly(ea);
}

/** M.V. → E.A.: (1 + i_MV)^12 − 1. */
export function mvToEa(mv: D): D {
  return mv.plus(1).pow(12).minus(1);
}

/** One row of an account's rate history (`account_rates`). */
export type RatePeriod = { rateEa: D; effectiveFrom: string };

/**
 * The E.A. rate in effect on `date` (YYYY-MM-DD): the latest one that started
 * on or before it. Null before the first rate. History can be in any order.
 */
export function rateOn(history: readonly RatePeriod[], date: string): D | null {
  let best: RatePeriod | null = null;
  for (const period of history) {
    // ISO dates compare correctly as strings.
    if (period.effectiveFrom <= date && (!best || period.effectiveFrom > best.effectiveFrom)) {
      best = period;
    }
  }
  return best ? best.rateEa : null;
}

/** Decimals a typed percentage may have: 6, so the fraction fits `numeric(12,8)`. */
const PERCENT_DECIMALS = 6;
const PERCENT_PATTERN = new RegExp(`^\\d+([.,]\\d{1,${PERCENT_DECIMALS}})?$`);

/**
 * Parses a percentage typed by the user ("9,35", "9.35", "29,21 %") into a
 * fraction (0.0935). Either "," or "." is the decimal point; no thousands
 * separators (no rate needs them). Null for anything else, including negatives.
 */
export function parsePercent(input: string): D | null {
  const text = input.replace(/\s/g, "").replace(/%$/, "");
  if (!PERCENT_PATTERN.test(text)) return null;
  return new D(text.replace(",", ".")).div(100);
}

/**
 * A fraction as a percentage for display: 0.0935 → "9,35%" (es-CO), at most
 * `maxDecimals` decimals (2 by default; a daily rate needs more: "0,024492%").
 */
export function formatPercent(rate: D, locale: string, maxDecimals = 2): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: maxDecimals,
  }).format(rate.toString() as Intl.StringNumericLiteral);
}
