import { createClient } from "@/lib/db/server";
import { D } from "@/lib/finance/decimal";
import type { FxRates } from "@/lib/finance/fx";

/**
 * Each currency's latest rate on or before `date` (YYYY-MM-DD), from
 * `fx_rates_on`. The rate arrives as text, so it never passes through a float.
 * Reads the session (fx_rates is readable by signed-in users only).
 */
export async function getRatesOn(date: string): Promise<FxRates> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fx_rates_on", { p_date: date });
  if (error) throw error;
  return new Map(
    data.map((row) => [row.quote, { ratePerUsd: new D(row.rate_per_usd), date: row.date }]),
  );
}
