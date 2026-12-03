import type { createAdminClient } from "@/app/api/cron/_lib/admin-client";
import { dbBigint } from "@/lib/db/amounts";
import { D } from "@/lib/finance/decimal";
import { toMinor } from "@/lib/finance/money";
import type { EngineDeps } from "@/lib/engines/run";

type AdminClient = ReturnType<typeof createAdminClient>;

/** The API returns at most this many rows per request (max_rows in supabase/config.toml). */
const PAGE_SIZE = 1000;

/** Reads every page of a query that has a stable order. */
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  what: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${what} read failed: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

/**
 * The engine job's database access with the secret-key client (cron routes
 * only). Money and rates are read as text so they never pass through a float.
 */
export function engineDeps(supabase: AdminClient): EngineDeps {
  return {
    async listInterestAccounts() {
      const [accounts, profiles, categories] = await Promise.all([
        readAll(
          (from, to) =>
            supabase
              .from("accounts")
              .select(
                "id, user_id, opening_balance_minor::text, opening_date, engine_settings, account_rates(rate_ea::text, effective_from)",
              )
              .in("type", ["savings", "checking", "wallet"])
              .is("archived_at", null)
              // A pre-filter only: parseInterestSettings in the job decides.
              .eq("engine_settings->>interest_enabled", "true")
              .order("id")
              .range(from, to),
          "accounts",
        ),
        readAll(
          (from, to) => supabase.from("profiles").select("user_id, timezone").order("user_id").range(from, to),
          "profiles",
        ),
        readAll(
          (from, to) =>
            supabase
              .from("categories")
              .select("id, user_id")
              .eq("system_key", "savings_interest")
              .order("id")
              .range(from, to),
          "categories",
        ),
      ]);

      const timezones = new Map(profiles.map((profile) => [profile.user_id, profile.timezone]));
      const interestCategories = new Map(categories.map((category) => [category.user_id, category.id]));

      return accounts.map((account) => ({
        id: account.id,
        userId: account.user_id,
        openingBalance: toMinor(account.opening_balance_minor),
        openingDate: account.opening_date,
        engineSettings: account.engine_settings,
        rates: account.account_rates.map((rate) => ({
          rateEa: new D(rate.rate_ea),
          effectiveFrom: rate.effective_from,
        })),
        // Every user has a profile (signup trigger); the error shows up per account if not.
        timezone: timezones.get(account.user_id) ?? "",
        interestCategoryId: interestCategories.get(account.user_id) ?? null,
      }));
    },

    async dailyFlows(accountId) {
      const days = await readAll(
        (from, to) => supabase.rpc("account_daily_flows", { p_account_id: accountId }).range(from, to),
        "account_daily_flows",
      );
      return days.map((day) => ({
        date: day.date,
        flow: toMinor(day.flow_minor),
        interest: toMinor(day.interest_minor),
      }));
    },

    async insertInterest(rows) {
      const { error } = await supabase.from("transactions").upsert(
        rows.map((row) => ({
          user_id: row.userId,
          account_id: row.accountId,
          date: row.date,
          amount_minor: dbBigint(row.amount),
          kind: "interest" as const,
          category_id: row.categoryId,
          source: "engine",
          engine_key: row.engineKey,
        })),
        // ON CONFLICT (account_id, engine_key) DO NOTHING: a posted day is never rewritten.
        { onConflict: "account_id,engine_key", ignoreDuplicates: true },
      );
      if (error) throw new Error(`transactions insert failed: ${error.message}`);
    },
  };
}
