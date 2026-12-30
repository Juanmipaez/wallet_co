import { z } from "zod";

import { categoryDisplayName } from "@/lib/categories/names";
import { categorySelectOptions } from "@/lib/categories/options";
import { listAccounts } from "@/lib/db/accounts";
import { listCategories } from "@/lib/db/categories";
import { createClient } from "@/lib/db/server";
import { getLocale } from "@/lib/i18n/server";
import { toMinor, type Minor } from "@/lib/finance/money";

export type ExpectedIncomeStatus = "expected" | "received" | "cancelled";

/** One item of expected income (#54, SPEC §5.2). */
export type ExpectedIncome = {
  id: string;
  date: string;
  /** Positive, minor units of `currency`. */
  amount: Minor;
  currency: string;
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  note: string | null;
  status: ExpectedIncomeStatus;
  receivedTxId: string | null;
};

const COLUMNS =
  "id, date, amount_minor::text, currency, account_id, category_id, note, status, received_tx_id, " +
  "account:accounts (name), category:categories (name, system_key)";

type ExpectedIncomeRow = {
  id: string;
  date: string;
  amount_minor: string;
  currency: string;
  account_id: string | null;
  category_id: string | null;
  note: string | null;
  status: string;
  received_tx_id: string | null;
  account: { name: string } | null;
  category: { name: string; system_key: string | null } | null;
};

function toStatus(value: string): ExpectedIncomeStatus {
  return value === "received" || value === "cancelled" ? value : "expected";
}

function fromRow(row: ExpectedIncomeRow, locale: string): ExpectedIncome {
  return {
    id: row.id,
    date: row.date,
    amount: toMinor(row.amount_minor),
    currency: row.currency,
    accountId: row.account_id,
    accountName: row.account?.name ?? null,
    categoryId: row.category_id,
    categoryName: row.category
      ? categoryDisplayName(row.category.name, row.category.system_key, locale)
      : null,
    note: row.note,
    status: toStatus(row.status),
    receivedTxId: row.received_tx_id,
  };
}

/**
 * The Budget screen's list for a month: every item still expected, whatever
 * its date (overdue and later ones too), plus the ones received or cancelled
 * dated in the month, oldest first. Reads the session (RLS: only the user's).
 */
export async function listExpectedIncome(monthStart: string, monthEnd: string): Promise<ExpectedIncome[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expected_income")
    .select(COLUMNS)
    .or(`status.eq.expected,and(date.gte.${monthStart},date.lte.${monthEnd})`)
    .order("date")
    .order("created_at")
    .overrideTypes<ExpectedIncomeRow[], { merge: false }>();
  if (error) throw error;
  const locale = await getLocale();
  return data.map((row) => fromRow(row, locale));
}

/** One item, or null if it doesn't exist or isn't the user's. */
export async function getExpectedIncome(id: string): Promise<ExpectedIncome | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expected_income")
    .select(COLUMNS)
    .eq("id", id)
    .overrideTypes<ExpectedIncomeRow[], { merge: false }>();
  if (error) throw error;
  const row = data[0];
  return row ? fromRow(row, await getLocale()) : null;
}

export type ExpectedIncomeOptions = {
  accounts: { id: string; name: string; currency: string }[];
  /** Income categories in tree order, children as "Parent › Child". */
  categories: { id: string; label: string }[];
};

/**
 * Accounts and income categories the expected-income forms offer: active
 * ones, plus the item's own if it's archived, so editing doesn't drop it.
 * Reconcile's "Ajustes" isn't offered.
 */
export async function expectedIncomeOptions(
  locale: string,
  keep: { accountId: string | null; categoryId: string | null } = { accountId: null, categoryId: null },
): Promise<ExpectedIncomeOptions> {
  const [accounts, categories] = await Promise.all([listAccounts(), listCategories()]);
  return {
    accounts: accounts
      .filter((account) => !account.archived || account.id === keep.accountId)
      .map(({ id, name, currency }) => ({ id, name, currency })),
    // "Ajustes" is for reconcile differences, not money anyone expects.
    categories: categorySelectOptions(
      categories.filter((category) => category.systemKey !== "adjustments_in"),
      locale,
      keep.categoryId,
    )
      .filter((option) => option.kind === "income")
      .map(({ id, label }) => ({ id, label })),
  };
}
