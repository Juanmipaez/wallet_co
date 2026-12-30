import { z } from "zod";

import { categoryDisplayName } from "@/lib/categories/names";
import { toMinor, type Minor } from "@/lib/finance/money";
import type { Label } from "@/lib/db/labels";
import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";
import { getLocale } from "@/lib/i18n/server";

export type TxKind = Database["public"]["Enums"]["tx_kind"];

export type Transaction = {
  id: string;
  accountId: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** Signed minor units of the account's currency. */
  amount: Minor;
  kind: TxKind;
  note: string | null;
  source: string;
  createdAt: string;
  account: { name: string; currency: string; color: string | null };
  category: { id: string; name: string; icon: string | null; color: string | null } | null;
  /**
   * Set for transfer legs: the group and the other leg (SPEC §5.2). Its amount
   * is in its own account's currency, which differs across currencies (#23).
   */
  transfer: {
    groupId: string;
    counterpart: { accountId: string; name: string; currency: string; amount: Minor } | null;
  } | null;
  /** Unsorted: use sortByName. Always empty for transfers (#22). */
  labels: Label[];
  /** The linked GMF fee (4×1000, SPEC §6.4), shown under its outflow; null if none. */
  gmfFee: Minor | null;
  /** The fee row's id, to open its math (#42); null if none. */
  gmfFeeId: string | null;
  /**
   * A card expense's installments (#38). null for anything else, and for card
   * expenses recorded before #38, which count as 1 installment.
   */
  cardPurchase: { installments: number; isInternational: boolean } | null;
};

/** How many rows the Activity tab and account page show (paging comes later). */
export const TRANSACTIONS_LIMIT = 200;

const COLUMNS = `
  id, account_id, date, amount_minor, kind, note, source, created_at, transfer_group_id,
  account:accounts!inner (name, currency, color),
  category:categories (id, name, system_key, icon, color),
  counterpart:transfer_counterpart (account_id, amount_minor, account:accounts (name, currency)),
  labels (id, name, color),
  gmf:gmf_fee (id, amount_minor),
  card_purchase:card_purchases (installments, is_international)
`;

/** Added to COLUMNS to keep only the rows with one label; the embed itself isn't read. */
const LABEL_FILTER = "label_filter:transaction_labels!inner (label_id)";

type TransactionRow = {
  id: string;
  account_id: string;
  date: string;
  amount_minor: number | string;
  kind: TxKind;
  note: string | null;
  source: string;
  created_at: string;
  account: { name: string; currency: string; color: string | null };
  category: {
    id: string;
    name: string;
    system_key: string | null;
    icon: string | null;
    color: string | null;
  } | null;
  transfer_group_id: string | null;
  counterpart: {
    account_id: string;
    amount_minor: number | string;
    account: { name: string; currency: string } | null;
  } | null;
  labels: Label[];
  gmf: { id: string; amount_minor: number | string } | null;
  card_purchase: { installments: number; is_international: boolean } | null;
};

function toTransaction(row: TransactionRow, locale: string): Transaction {
  return {
    id: row.id,
    accountId: row.account_id,
    date: row.date,
    amount: toMinor(row.amount_minor),
    kind: row.kind,
    note: row.note,
    source: row.source,
    createdAt: row.created_at,
    account: row.account,
    category: row.category
      ? {
          id: row.category.id,
          name: categoryDisplayName(row.category.name, row.category.system_key, locale),
          icon: row.category.icon,
          color: row.category.color,
        }
      : null,
    transfer: row.transfer_group_id
      ? {
          groupId: row.transfer_group_id,
          counterpart: row.counterpart
            ? {
                accountId: row.counterpart.account_id,
                name: row.counterpart.account?.name ?? "",
                currency: row.counterpart.account?.currency ?? row.account.currency,
                amount: toMinor(row.counterpart.amount_minor),
              }
            : null,
        }
      : null,
    labels: row.labels,
    gmfFee: row.gmf ? toMinor(row.gmf.amount_minor) : null,
    gmfFeeId: row.gmf?.id ?? null,
    cardPurchase: row.card_purchase
      ? {
          installments: row.card_purchase.installments,
          isInternational: row.card_purchase.is_international,
        }
      : null,
  };
}

/**
 * The user's latest transactions (RLS), newest first; optionally only one
 * account's, or only those with one label. At most `limit` rows (default
 * TRANSACTIONS_LIMIT); `hasMore` is true when there are older rows beyond it.
 */
export async function listTransactions(
  options: { accountId?: string; labelId?: string; limit?: number } = {},
): Promise<{ transactions: Transaction[]; hasMore: boolean }> {
  const limit = options.limit ?? TRANSACTIONS_LIMIT;
  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select(options.labelId ? `${COLUMNS}, ${LABEL_FILTER}` : COLUMNS)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit + 1)
    // Linked rows (GMF fees) show under their parent, not on their own.
    .is("parent_tx_id", null);
  if (options.accountId) query = query.eq("account_id", options.accountId);
  if (options.labelId) query = query.eq("label_filter.label_id", options.labelId);
  const [{ data, error }, locale] = await Promise.all([
    query.overrideTypes<TransactionRow[], { merge: false }>(),
    getLocale(),
  ]);
  if (error) throw error;
  return {
    transactions: data.slice(0, limit).map((row) => toTransaction(row, locale)),
    hasMore: data.length > limit,
  };
}

/** One of the user's transactions, or null if it doesn't exist or isn't theirs. */
export async function getTransaction(id: string): Promise<Transaction | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const [{ data, error }, locale] = await Promise.all([
    supabase
      .from("transactions")
      .select(COLUMNS)
      .eq("id", id)
      .maybeSingle()
      .overrideTypes<TransactionRow, { merge: false }>(),
    getLocale(),
  ]);
  if (error) throw error;
  return data ? toTransaction(data, locale) : null;
}
