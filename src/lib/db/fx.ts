import { createClient } from "@/lib/db/server";
import type { FxRates } from "@/lib/finance/fx";
import { ratesFromRows, type FxRateRow } from "@/lib/transactions/transfer-amounts";

/**
 * Each currency's latest rate on or before `date` (YYYY-MM-DD), from
 * `fx_rates_on`, as plain rows a client component can receive. The rate
 * arrives as text, so it never passes through a float. Reads the session
 * (fx_rates is readable by signed-in users only).
 */
export async function getRateRowsOn(date: string): Promise<FxRateRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fx_rates_on", { p_date: date });
  if (error) throw error;
  return data.map((row) => ({ quote: row.quote, ratePerUsd: row.rate_per_usd, date: row.date }));
}

/** Same as getRateRowsOn, ready for the finance engine. */
export async function getRatesOn(date: string): Promise<FxRates> {
  return ratesFromRows(await getRateRowsOn(date));
}
