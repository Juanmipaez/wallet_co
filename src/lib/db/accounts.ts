import { cache } from "react";
import { z } from "zod";

import type { AccountFormData } from "@/lib/accounts/schemas";
import { dbBigint } from "@/lib/db/amounts";
import { createClient } from "@/lib/db/server";
import type { TablesInsert } from "@/lib/db/types";
import type { AccountType } from "@/lib/finance/accounts";
import { toMinor, type Minor } from "@/lib/finance/money";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  color: string | null;
  archived: boolean;
  openingBalance: Minor;
  openingDate: string;
  /** Opening balance + sum of transactions, from the account_balances view. Never stored. */
  balance: Minor;
  /** Raw `engine_settings` JSON: read it with the parsers in `lib/finance/engine-settings`. */
  engineSettings: unknown;
  /** False when the account pays GMF, the 4×1000 (SPEC §6.4). */
  gmfExempt: boolean;
  /** When the user last reconciled with the bank (ISO timestamp), or null if never (#41). */
  lastReconciledAt: string | null;
  /** The onboarding preset it was made from (#74), e.g. "bbva", or null. */
  presetCode: string | null;
};

const COLUMNS =
  "id, name, type, currency, color, archived_at, opening_balance_minor, opening_date, engine_settings, gmf_exempt, last_reconciled_at, preset_code";

type AccountRow = {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  color: string | null;
  archived_at: string | null;
  opening_balance_minor: number | string;
  opening_date: string;
  engine_settings: unknown;
  gmf_exempt: boolean;
  last_reconciled_at: string | null;
  preset_code: string | null;
};

function toAccount(row: AccountRow, balances: ReadonlyMap<string, Minor>): Account {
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
    balance: balances.get(row.id) ?? openingBalance,
    engineSettings: row.engine_settings,
    gmfExempt: row.gmf_exempt,
    lastReconciledAt: row.last_reconciled_at,
    presetCode: row.preset_code,
  };
}

type Client = Awaited<ReturnType<typeof createClient>>;

/** Derived balances by account id (RLS: only the user's accounts). */
async function fetchBalances(supabase: Client, accountId?: string): Promise<Map<string, Minor>> {
  let query = supabase.from("account_balances").select("account_id, balance_minor");
  if (accountId) query = query.eq("account_id", accountId);
  const { data, error } = await query;
  if (error) throw error;
  const balances = new Map<string, Minor>();
  for (const row of data) {
    if (row.account_id && row.balance_minor !== null) {
      balances.set(row.account_id, toMinor(row.balance_minor));
    }
  }
  return balances;
}

/**
 * The signed-in user's accounts (RLS), oldest first, with balances. Reads the
 * session. Read once per request (React `cache`): Home's loaders all need it (#57).
 */
export const listAccounts = cache(async (): Promise<Account[]> => {
  const supabase = await createClient();
  const [{ data, error }, balances] = await Promise.all([
    supabase.from("accounts").select(COLUMNS).order("sort_order").order("created_at"),
    fetchBalances(supabase),
  ]);
  if (error) throw error;
  return data.map((row) => toAccount(row, balances));
});

/** One of the user's accounts, or null if it doesn't exist or isn't theirs. */
export async function getAccount(id: string): Promise<Account | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const [{ data, error }, balances] = await Promise.all([
    supabase.from("accounts").select(COLUMNS).eq("id", id).maybeSingle(),
    fetchBalances(supabase, id),
  ]);
  if (error) throw error;
  return data ? toAccount(data, balances) : null;
}

/**
 * The `accounts` insert for a validated account form (new account, or one
 * of the onboarding presets, #74). user_id comes from its default.
 */
export function accountInsertRow(data: AccountFormData): TablesInsert<"accounts"> {
  return {
    name: data.name,
    type: data.type,
    currency: data.currency,
    color: data.color,
    opening_balance_minor: dbBigint(data.openingBalance),
    opening_date: data.openingDate,
    engine_settings: data.engineSettings,
    gmf_exempt: data.gmfExempt,
    preset_code: data.presetCode,
  };
}
