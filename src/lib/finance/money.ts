import { D } from "./decimal";

/** An amount in integer minor units (COP cents, USD cents…). Never a float. */
export type Minor = bigint & { readonly __brand: "Minor" };

export function minor(value: bigint): Minor {
  return value as Minor;
}

/** ISO 4217 minor-unit exponents. The single source for every currency we handle. */
export const CURRENCY_EXPONENT: Readonly<Record<string, number>> = {
  COP: 2,
  USD: 2,
  EUR: 2,
  JPY: 0,
};

/** Currencies shown without decimals when the cents are zero (SPEC §8.2). */
const HIDE_ZERO_CENTS = new Set(["COP"]);

/** Typed amounts above this (in major units) are treated as typos. */
const MAX_MAJOR = new D("1e13");

export function currencyExponent(currency: string): number {
  const exponent = CURRENCY_EXPONENT[currency];
  if (exponent === undefined) throw new Error(`Unknown currency: ${currency}`);
  return exponent;
}

/**
 * Turns the integer part of a typed number into digits, validating thousands
 * separators: "1.234.567" → "1234567"; "1.23" or "1..2" → null.
 */
function integerDigits(part: string): string | null {
  if (/^\d+$/.test(part)) return part;
  if (/^\d{1,3}(\.\d{3})+$/.test(part)) return part.replaceAll(".", "");
  return null;
}

/**
 * Parses an amount typed by the user, es-CO style: "." groups thousands and ","
 * is the decimal point ("1.234.567,89"). Also accepts "$", surrounding spaces,
 * k/m suffixes ("25k", "1,5m") and a lone "." as a decimal point when it isn't
 * followed by exactly 3 digits ("12.5"). Returns null for anything else,
 * including negatives and more decimals than the currency allows.
 */
export function parseAmount(input: string, currency: string): Minor | null {
  const exponent = currencyExponent(currency);
  let text = input.replace(/[\s $]/g, "");

  let multiplier = 1;
  const suffix = text.at(-1)?.toLowerCase();
  if (suffix === "k" || suffix === "m") {
    multiplier = suffix === "k" ? 1_000 : 1_000_000;
    text = text.slice(0, -1);
  }
  if (!/^\d[\d.,]*$/.test(text)) return null;

  let intPart: string;
  let fracPart = "";
  const commas = text.split(",").length - 1;
  if (commas > 1) return null;
  if (commas === 1) {
    [intPart = "", fracPart = ""] = text.split(",");
    if (!/^\d+$/.test(fracPart)) return null;
  } else {
    const dots = text.split(".");
    const last = dots.at(-1) ?? "";
    if (dots.length === 2 && last.length !== 3) {
      // "12.5": a single dot that isn't a thousands separator is a decimal point.
      [intPart = "", fracPart = ""] = dots;
      if (!/^\d+$/.test(fracPart)) return null;
    } else {
      intPart = text;
    }
  }

  const digits = integerDigits(intPart);
  if (digits === null) return null;

  const major = new D(fracPart ? `${digits}.${fracPart}` : digits).times(multiplier);
  if (major.greaterThanOrEqualTo(MAX_MAJOR)) return null;

  const minorUnits = major.times(new D(10).pow(exponent));
  if (!minorUnits.isInteger()) return null; // more decimals than the currency has
  return minor(BigInt(minorUnits.toFixed(0)));
}

/**
 * Formats minor units for display: `$ 1.234.567` (es-CO, COP). COP hides the
 * cents when they are zero; other currencies always show them. Formats from an
 * exact decimal string, never a float.
 */
export function formatMoney(value: Minor, currency: string, locale: string): string {
  const exponent = currencyExponent(currency);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(exponent);
  const whole = abs / scale;
  const fraction = abs % scale;

  const fractionDigits =
    exponent === 0 || (HIDE_ZERO_CENTS.has(currency) && fraction === 0n) ? 0 : exponent;
  const decimalString =
    (negative ? "-" : "") +
    whole.toString() +
    (exponent > 0 ? `.${fraction.toString().padStart(exponent, "0")}` : "");

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(decimalString as Intl.StringNumericLiteral);
}

/**
 * Formats an unrounded amount in minor units ("show the math", #42) with
 * `extraDigits` (2) more decimals than the currency has: 48.983,2912 COP minor
 * units → `$ 489,8329` (es-CO). Trailing zeros are dropped down to the
 * currency's own decimals. Only for showing working; post with roundMinor.
 */
export function formatMoneyExact(value: D, currency: string, locale: string, extraDigits = 2): string {
  const exponent = currencyExponent(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent + extraDigits,
  }).format(value.div(new D(10).pow(exponent)).toFixed() as Intl.StringNumericLiteral);
}

/**
 * Formats minor units as text the user can edit and `parseAmount` reads back:
 * es-CO grouping, no symbol ("561.905", "1.234,56"). Same cents rule as formatMoney.
 */
export function formatAmountInput(value: Minor, currency: string): string {
  // es-CO output is e.g. "-US$ 1.234,50": keep only the sign, digits and separators.
  return formatMoney(value, currency, "es-CO").replace(/[^\d.,-]/g, "");
}

/**
 * Reads a `bigint` column. Supabase returns int8 as a JSON number (or a string),
 * so anything that isn't an exact integer is rejected instead of rounded.
 */
export function toMinor(value: number | string | bigint): Minor {
  if (typeof value === "bigint") return minor(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`Not a safe integer amount: ${value}`);
    return minor(BigInt(value));
  }
  if (!/^-?\d+$/.test(value)) throw new Error(`Not an integer amount: ${value}`);
  return minor(BigInt(value));
}

/** Writes a `bigint` column: a string, so the value never passes through a float. */
export function toDbAmount(value: Minor): string {
  return value.toString();
}

export function sumMinor(values: readonly Minor[]): Minor {
  return minor(values.reduce<bigint>((total, value) => total + value, 0n));
}

/** Minor units as an exact Decimal count of minor units (for rate math that stays in minor units). */
export function minorAsDecimal(value: Minor): D {
  return new D(value.toString());
}

/** A Decimal count of minor units, rounded half-up to a whole minor unit (the posting rule). */
export function roundMinor(value: D): Minor {
  return minor(BigInt(value.toDecimalPlaces(0, D.ROUND_HALF_UP).toFixed(0)));
}

/** Minor units → an exact Decimal in major units (12.345.678 COP minor → 123456.78). */
export function minorToDecimal(value: Minor, currency: string): D {
  return new D(value.toString()).dividedBy(new D(10).pow(currencyExponent(currency)));
}

/**
 * A Decimal in major units → minor units, rounded half-up to the currency's
 * minor unit. Null at or beyond the typed-amount limit (same as parseAmount).
 */
export function decimalToMinor(value: D, currency: string): Minor | null {
  if (value.abs().greaterThanOrEqualTo(MAX_MAJOR)) return null;
  const units = value
    .times(new D(10).pow(currencyExponent(currency)))
    .toDecimalPlaces(0, D.ROUND_HALF_UP);
  return minor(BigInt(units.toFixed(0)));
}
