import { z } from "zod";

import { toMinor, type Minor } from "@/lib/finance/money";
import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";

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
  /** Set for transfer legs: the group and the other leg's account (SPEC §5.2). */
  transfer: { groupId: string; counterpart: { accountId: string; name: string } | null } | null;
};

/** How many rows the Activity tab and account page show (paging comes later). */
export const TRANSACTIONS_LIMIT = 200;

const COLUMNS = `
  id, account_id, date, amount_minor, kind, note, source, created_at, transfer_group_id,
  account:accounts!inner (name, currency, color),
  category:categories (id, name, icon, color),
  counterpart:transfer_counterpart (account_id, account:accounts (name))
`;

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
  category: { id: string; name: string; icon: string | null; color: string | null } | null;
  transfer_group_id: string | null;
  counterpart: { account_id: string; account: { name: string } | null } | null;
};

function toTransaction(row: TransactionRow): Transaction {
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
    category: row.category,
    transfer: row.transfer_group_id
      ? {
          groupId: row.transfer_group_id,
          counterpart: row.counterpart
            ? { accountId: row.counterpart.account_id, name: row.counterpart.account?.name ?? "" }
            : null,
        }
      : null,
  };
}

/**
 * The user's latest transactions (RLS), newest first; optionally one account's.
 * `hasMore` is true when there are older rows beyond the limit.
 */
export async function listTransactions(
  options: { accountId?: string } = {},
): Promise<{ transactions: Transaction[]; hasMore: boolean }> {
  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select(COLUMNS)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(TRANSACTIONS_LIMIT + 1);
  if (options.accountId) query = query.eq("account_id", options.accountId);
  const { data, error } = await query.overrideTypes<TransactionRow[], { merge: false }>();
  if (error) throw error;
  return {
    transactions: data.slice(0, TRANSACTIONS_LIMIT).map(toTransaction),
    hasMore: data.length > TRANSACTIONS_LIMIT,
  };
}

/** One of the user's transactions, or null if it doesn't exist or isn't theirs. */
export async function getTransaction(id: string): Promise<Transaction | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<TransactionRow, { merge: false }>();
  if (error) throw error;
  return data ? toTransaction(data) : null;
}
