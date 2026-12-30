import { cache } from "react";
import { z } from "zod";

import { categoryDisplayName } from "@/lib/categories/names";
import { addDays } from "@/lib/finance/dates";
import { D } from "@/lib/finance/decimal";
import { MAX_INSTALLMENTS } from "@/lib/finance/engine-settings";
import { toMinor } from "@/lib/finance/money";
import type { CardPurchase } from "@/lib/finance/statement";
import { createClient } from "@/lib/db/server";
import { getLocale } from "@/lib/i18n/server";

/** A card purchase for the card's page: the engine's input plus what to show. */
export type CardPurchaseRow = CardPurchase & {
  id: string;
  note: string | null;
  category: { name: string; icon: string | null; color: string | null } | null;
  /** The user dismissed its interest-leak alert (#75). */
  leakDismissed: boolean;
};

type Row = {
  id: string;
  date: string;
  amount_minor: string;
  note: string | null;
  category: { name: string; system_key: string | null; icon: string | null; color: string | null } | null;
  card_purchase: { installments: number; rate_ea_at_purchase: string | null; leak_dismissed_at: string | null } | null;
};

/** The API returns at most this many rows per request (max_rows in supabase/config.toml). */
const PAGE_SIZE = 1000;

/**
 * A card's purchases (its expenses, RLS: only the user's) recent enough to
 * still matter on or after `today`: a purchase's last installment is billed
 * at most MAX_INSTALLMENTS statements after its own, so anything older than
 * that (plus a month's margin) is fully billed. Oldest first. Amounts and
 * rates are read as text so they never pass through a float. Read once per
 * request (React `cache`): Home's card coverage and installments both need it (#64).
 */
export const listCardPurchases = cache(async (accountId: string, today: string): Promise<CardPurchaseRow[]> => {
  if (!z.uuid().safeParse(accountId).success) return [];
  const since = addDays(today, -31 * (MAX_INSTALLMENTS + 2));
  const supabase = await createClient();

  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("transactions")
      .select(
        `id, date, amount_minor::text, note,
         category:categories (name, system_key, icon, color),
         card_purchase:card_purchases (installments, rate_ea_at_purchase::text, leak_dismissed_at)`,
      )
      .eq("account_id", accountId)
      .eq("kind", "expense")
      .gte("date", since)
      .order("date")
      .order("id")
      .range(from, from + PAGE_SIZE - 1)
      .overrideTypes<Row[], { merge: false }>();
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  const locale = await getLocale();
  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    // Expenses are < 0; a purchase's amount is what was bought.
    amount: toMinor(-toMinor(row.amount_minor)),
    // No row (recorded before #38): 1 installment.
    installments: row.card_purchase?.installments ?? 1,
    rateEa: row.card_purchase?.rate_ea_at_purchase ? new D(row.card_purchase.rate_ea_at_purchase) : null,
    note: row.note,
    leakDismissed: row.card_purchase?.leak_dismissed_at != null,
    category: row.category
      ? {
          name: categoryDisplayName(row.category.name, row.category.system_key, locale),
          icon: row.category.icon,
          color: row.category.color,
        }
      : null,
  }));
});
