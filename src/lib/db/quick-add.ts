import type { AccountType } from "@/lib/finance/accounts";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { todayInTimeZone } from "@/lib/dates";
import { listAccounts } from "@/lib/db/accounts";
import { listCategories, type Category } from "@/lib/db/categories";
import { listLabels, type Label } from "@/lib/db/labels";
import { getRateRowsOn } from "@/lib/db/fx";
import { getProfilePrefs } from "@/lib/db/profile";
import { createClient } from "@/lib/db/server";
import { sortByName } from "@/lib/labels/sort";
import { installmentDefaults, type InstallmentDefaults } from "@/lib/transactions/installments";
import type { FxRateRow } from "@/lib/transactions/transfer-amounts";

/** What the quick-add sheet needs. Plain JSON (no Map, no bigint): it crosses a server action. */
export type QuickAddData = {
  locale: string;
  /** The user's local date (profile timezone). */
  today: string;
  /** Active accounts, in display order. */
  accounts: {
    id: string;
    name: string;
    currency: string;
    color: string | null;
    type: AccountType;
    /** Credit cards only (#38): what a new purchase starts with. */
    installments: InstallmentDefaults | null;
  }[];
  /** Active categories of both kinds. */
  categories: Category[];
  /** Category id → uses in the last 90 days (category_usage view). */
  usage: Record<string, number>;
  /** Category id → the account it was last used with. */
  lastByCategory: Record<string, string>;
  /** The account of the most recently entered transaction (a transfer's "from"). */
  lastOverall: string | null;
  /** The user's labels, sorted by name. */
  labels: Label[];
  /**
   * Today's rates, to pre-fill what a cross-currency transfer receives (#23).
   * Empty when all accounts share one currency (no query then).
   */
  fxRates: FxRateRow[];
};

/** Reads the session: call from a server action or server component. */
export async function loadQuickAddData(): Promise<QuickAddData> {
  const supabase = await createClient();
  const [accounts, categories, labels, prefs, usageResult, lastResult] = await Promise.all([
    listAccounts(),
    listCategories(),
    listLabels(),
    getProfilePrefs(),
    supabase.from("category_usage").select("category_id, use_count, last_account_id"),
    supabase
      .from("transactions")
      .select("account_id")
      .eq("source", "user")
      // Both legs of a transfer share created_at: count the account it came from.
      .or("kind.neq.transfer,amount_minor.lt.0")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (usageResult.error) throw usageResult.error;
  if (lastResult.error) throw lastResult.error;

  const usage: Record<string, number> = {};
  const lastByCategory: Record<string, string> = {};
  for (const row of usageResult.data) {
    if (!row.category_id) continue;
    if (row.use_count) usage[row.category_id] = row.use_count;
    if (row.last_account_id) lastByCategory[row.category_id] = row.last_account_id;
  }

  const today = todayInTimeZone(new Date(), prefs.timezone);
  const active = accounts.filter((account) => !account.archived);
  const currencies = new Set(active.map((account) => account.currency));

  return {
    locale: prefs.locale,
    today,
    accounts: active.map(({ id, name, currency, color, type, engineSettings }) => ({
      id,
      name,
      currency,
      color,
      type,
      installments:
        type === "credit_card" ? installmentDefaults(parseCardSettings(engineSettings)) : null,
    })),
    categories: categories.filter((category) => !category.archived),
    usage,
    lastByCategory,
    lastOverall: lastResult.data?.account_id ?? null,
    labels: sortByName(labels, prefs.locale),
    fxRates: currencies.size > 1 ? await getRateRowsOn(today) : [],
  };
}
