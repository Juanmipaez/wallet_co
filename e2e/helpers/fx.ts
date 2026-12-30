import { expect, type APIRequestContext } from "@playwright/test";

import { localSecretKey, SUPABASE_URL } from "./local-db";

export type StoredRate = { quote: string; date: string; rate_per_usd: string };

/**
 * Makes sure COP has a rate for `today` and returns the one the app will use.
 * Keeps a real rate already fetched by the cron route; otherwise inserts a
 * made-up one, so the test doesn't depend on the internet.
 */
export async function ensureCopRate(request: APIRequestContext, today: string): Promise<StoredRate> {
  const headers = { apikey: localSecretKey(), "content-type": "application/json" };

  const insert = await request.post(`${SUPABASE_URL}/rest/v1/fx_rates?on_conflict=date,quote`, {
    headers: { ...headers, prefer: "resolution=ignore-duplicates,return=minimal" },
    data: { date: today, quote: "COP", rate_per_usd: "4000.5", source: "trm" },
  });
  expect(insert.ok(), await insert.text()).toBe(true);

  const read = await request.post(`${SUPABASE_URL}/rest/v1/rpc/fx_rates_on`, {
    headers,
    data: { p_date: today },
  });
  expect(read.ok(), await read.text()).toBe(true);
  const rate = ((await read.json()) as StoredRate[]).find((row) => row.quote === "COP");
  if (!rate) throw new Error("no COP rate after inserting one");
  return rate;
}
