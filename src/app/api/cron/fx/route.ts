import { NextResponse, type NextRequest } from "next/server";

import { createAdminClient } from "@/app/api/cron/_lib/admin-client";
import { isAuthorizedCron } from "@/app/api/cron/_lib/authorize";
import { DEFAULT_TIMEZONE } from "@/config/app";
import { todayInTimeZone } from "@/lib/dates";
import { dbNumeric } from "@/lib/db/amounts";
import { syncFxRates } from "@/lib/fx/sync";

/** Per request to datos.gov.co or Frankfurter. */
const FETCH_TIMEOUT_MS = 20_000;

/**
 * Daily exchange-rate fetch (SPEC §7, ADR 0008). Vercel Cron calls it with GET
 * at 05:10 UTC (00:10 Bogotá; vercel.json) and the CRON_SECRET bearer token.
 * Catches up from the last stored day and upserts, so running it again (or by
 * hand) is safe. 502 when a source failed, so the run shows as failed in Vercel.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  // Rates are per calendar day; the app's home timezone decides which day it is.
  const today = todayInTimeZone(new Date(), DEFAULT_TIMEZONE);

  const results = await syncFxRates(today, {
    async fetchJson(url) {
      const response = await fetch(url, {
        cache: "no-store",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
      return response.json();
    },
    async lastStoredDate(quote) {
      const { data, error } = await supabase
        .from("fx_rates")
        .select("date")
        .eq("quote", quote)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`fx_rates read failed: ${error.message}`);
      return data?.date ?? null;
    },
    async upsert(rows) {
      const { error } = await supabase
        .from("fx_rates")
        .upsert(
          rows.map((row) => ({ ...row, rate_per_usd: dbNumeric(row.rate_per_usd) })),
          { onConflict: "date,quote" },
        );
      if (error) throw new Error(`fx_rates upsert failed: ${error.message}`);
    },
  });

  const ok = results.every((result) => result.ok);
  if (!ok) console.error("FX sync failed", results);
  return NextResponse.json({ ok, today, results }, { status: ok ? 200 : 502 });
}
