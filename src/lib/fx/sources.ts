import { z } from "zod";

import { SUPPORTED_CURRENCIES } from "@/config/app";
import { FX_PIVOT } from "@/lib/finance/fx";

/**
 * Where each currency's rate comes from (ADR 0008, SPEC §7):
 * - COP: the TRM certified by the Superfinanciera, from datos.gov.co.
 * - Everything else: the ECB reference rates, through Frankfurter.
 */
export type FxSource = "trm" | "ecb";

/** A row for `fx_rates`. The rate is a decimal string, never a float. */
export type FxRow = { date: string; quote: string; rate_per_usd: string; source: FxSource };

/** First day fetched when a currency has no rates yet. */
export const FX_HISTORY_START = "2026-01-01";

/** Currencies we keep rates for: every supported currency except the USD pivot. */
export const FX_QUOTES = SUPPORTED_CURRENCIES.filter((currency) => currency !== FX_PIVOT);

export function sourceFor(quote: string): FxSource {
  return quote === "COP" ? "trm" : "ecb";
}

const positiveDecimal = z.string().regex(/^\d+(\.\d+)?$/).refine((value) => /[1-9]/.test(value), {
  message: "rate must be positive",
});

// ---------------------------------------------------------------------------
// TRM (datos.gov.co, Socrata dataset 32sa-8pi3). No key needed.
// Each row is valid from `vigenciadesde` to `vigenciahasta`: a Friday's TRM
// usually covers the weekend (and Monday if it's a holiday).
// ---------------------------------------------------------------------------
const TRM_ENDPOINT = "https://www.datos.gov.co/resource/32sa-8pi3.json";

/** TRM rows still valid on or after `from` (YYYY-MM-DD), oldest first. */
export function trmUrl(from: string): string {
  const params = new URLSearchParams({
    $select: "valor,vigenciadesde,vigenciahasta",
    $where: `vigenciahasta >= '${from}T00:00:00'`,
    $order: "vigenciadesde",
    $limit: "5000",
  });
  return `${TRM_ENDPOINT}?${params}`;
}

const socrataDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?$/)
  .transform((value) => value.slice(0, 10));

const trmResponseSchema = z.array(
  z.object({ valor: positiveDecimal, vigenciadesde: socrataDate, vigenciahasta: socrataDate }),
);

/** Every calendar day from `from` to `to`, inclusive (YYYY-MM-DD). */
function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

/** One COP row per day each TRM is valid, so weekends and holidays have their official rate. */
export function parseTrm(json: unknown): FxRow[] {
  const rows = trmResponseSchema.parse(json);
  return rows.flatMap((row) => {
    if (row.vigenciahasta < row.vigenciadesde) throw new Error(`TRM range ends before it starts: ${row.vigenciadesde}`);
    return eachDay(row.vigenciadesde, row.vigenciahasta).map((date) => ({
      date,
      quote: "COP",
      rate_per_usd: row.valor,
      source: "trm" as const,
    }));
  });
}

// ---------------------------------------------------------------------------
// ECB reference rates through Frankfurter v2 (api.frankfurter.dev). No key,
// no quotas. `providers=ECB` asks for the ECB's own rate, not a blend. The ECB
// doesn't publish on weekends or its holidays: those days stay empty and the
// app uses the last known rate (fx_rates_on).
// ---------------------------------------------------------------------------
const FRANKFURTER_ENDPOINT = "https://api.frankfurter.dev/v2/rates";

export function ecbUrl(quotes: readonly string[], from: string, to: string): string {
  const params = new URLSearchParams({
    from,
    to,
    base: FX_PIVOT,
    quotes: quotes.join(","),
    providers: "ECB",
  });
  return `${FRANKFURTER_ENDPOINT}?${params}`;
}

const frankfurterResponseSchema = z.array(
  z.object({
    date: z.iso.date(),
    base: z.literal(FX_PIVOT),
    quote: z.string().regex(/^[A-Z]{3}$/),
    rate: z.number().positive(),
  }),
);

/**
 * Rows for the requested quotes. Frankfurter sends rates as JSON numbers with
 * a few decimals (0.91449); `String()` gives back that same shortest decimal.
 */
export function parseEcb(json: unknown, quotes: readonly string[]): FxRow[] {
  return frankfurterResponseSchema
    .parse(json)
    .filter((row) => quotes.includes(row.quote))
    .map((row) => ({
      date: row.date,
      quote: row.quote,
      rate_per_usd: String(row.rate),
      source: "ecb" as const,
    }));
}
