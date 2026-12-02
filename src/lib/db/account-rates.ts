import { z } from "zod";

import { D } from "@/lib/finance/decimal";
import type { RatePeriod } from "@/lib/finance/rates";
import { createClient } from "@/lib/db/server";

export type AccountRate = RatePeriod & { id: string };

/**
 * An account's rate history (RLS: only the user's), newest first. The rate is
 * read as text so it never passes through a float.
 */
export async function listAccountRates(accountId: string): Promise<AccountRate[]> {
  if (!z.uuid().safeParse(accountId).success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("account_rates")
    .select("id, rate_ea::text, effective_from")
    .eq("account_id", accountId)
    .order("effective_from", { ascending: false });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    rateEa: new D(row.rate_ea),
    effectiveFrom: row.effective_from,
  }));
}
