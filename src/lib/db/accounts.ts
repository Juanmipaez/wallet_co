import { z } from "zod";

import type { AccountType } from "@/lib/finance/accounts";
import { toMinor, type Minor } from "@/lib/finance/money";
import { createClient } from "@/lib/db/server";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  color: string | null;
  archived: boolean;
  openingBalance: Minor;
  openingDate: string;
  /** Derived, never stored. Until transactions exist (#19) it equals the opening balance. */
  balance: Minor;
};

const COLUMNS = "id, name, type, currency, color, archived_at, opening_balance_minor, opening_date";

type AccountRow = {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  color: string | null;
  archived_at: string | null;
  opening_balance_minor: number | string;
  opening_date: string;
};

function toAccount(row: AccountRow): Account {
  const openingBalance = toMinor(row.opening_balance_minor);
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    color: row.color,
    archived: row.archived_at !== null,
    openingBalance,
    openingDate: row.opening_date,
    balance: openingBalance,
  };
}

/** The signed-in user's accounts (RLS), oldest first. Reads the session. */
export async function listAccounts(): Promise<Account[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .select(COLUMNS)
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  return data.map(toAccount);
}

/** One of the user's accounts, or null if it doesn't exist or isn't theirs. */
export async function getAccount(id: string): Promise<Account | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? toAccount(data) : null;
}
