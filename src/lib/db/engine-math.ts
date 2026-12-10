import { z } from "zod";

import { getAccount } from "@/lib/db/accounts";
import { listAccountRates } from "@/lib/db/account-rates";
import { listCardPurchases, type CardPurchaseRow } from "@/lib/db/card-purchases";
import { createClient } from "@/lib/db/server";
import { parseCardSettings, parseInterestSettings, type CardSettings } from "@/lib/finance/engine-settings";
import { gmfBreakdown, type GmfBreakdown } from "@/lib/finance/gmf";
import { toMinor, type Minor } from "@/lib/finance/money";
import { savingsInterestDay, type DayAmount, type SavingsInterestDay } from "@/lib/finance/savings";
import { cycleInterestBreakdown, cycleOf, type Cycle, type CycleInterestBreakdown } from "@/lib/finance/statement";

/**
 * "Show the math" for an engine row (#42, SPEC §8.3). Engine rows don't store
 * their inputs, so the math is worked out again from the account's data as it
 * is now. `posted` is what was actually posted: when the two differ, the data
 * changed after posting (posted rows are never rewritten).
 */
export type EngineMath =
  | { kind: "savings"; posted: Minor; currency: string; day: SavingsInterestDay | null }
  | {
      kind: "card";
      posted: Minor;
      currency: string;
      /** Null when the card's settings are missing (nothing to work it out from). */
      math: { cycle: Cycle; settings: CardSettings; breakdown: CycleInterestBreakdown<CardPurchaseRow> } | null;
    }
  | {
      kind: "gmf";
      posted: Minor;
      currency: string;
      parent: { id: string; date: string; amount: Minor; note: string | null } | null;
      breakdown: GmfBreakdown | null;
    };

/** The API returns at most this many rows per request (max_rows in supabase/config.toml). */
const PAGE_SIZE = 1000;

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * The math behind one of the user's engine rows (RLS), or null if the row
 * doesn't exist, isn't theirs or isn't an engine row.
 */
export async function getEngineMath(txId: string): Promise<EngineMath | null> {
  if (!z.uuid().safeParse(txId).success) return null;
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("transactions")
    .select("id, account_id, date, amount_minor::text, engine_key, parent_tx_id")
    .eq("id", txId)
    .maybeSingle();
  if (error) throw error;
  if (!row?.engine_key) return null;

  const account = await getAccount(row.account_id);
  if (!account) return null;
  const posted = toMinor(row.amount_minor);
  const currency = account.currency;

  if (row.engine_key.startsWith("interest:")) {
    const settings = parseInterestSettings(account.engineSettings);
    const [rates, { flows, interest }] = await Promise.all([
      listAccountRates(account.id),
      readDailyMoney(supabase, account.id, row.date),
    ]);
    const day = savingsInterestDay(
      {
        openingBalance: account.openingBalance,
        openingDate: account.openingDate,
        dayCount: settings.day_count,
        rates,
        flows,
        posted: interest,
      },
      row.date,
    );
    return { kind: "savings", posted, currency, day };
  }

  if (row.engine_key.startsWith("card_interest:")) {
    const settings = parseCardSettings(account.engineSettings);
    if (!settings) return { kind: "card", posted, currency, math: null };
    // A card interest row is dated on its statement.
    const cycle = cycleOf(row.date, settings);
    const purchases = await listCardPurchases(account.id, row.date);
    const breakdown = cycleInterestBreakdown(purchases, cycle, settings);
    return { kind: "card", posted, currency, math: { cycle, settings, breakdown } };
  }

  if (row.engine_key.startsWith("gmf:")) {
    const { data: parent, error: parentError } = row.parent_tx_id
      ? await supabase
          .from("transactions")
          .select("id, date, amount_minor::text, note")
          .eq("id", row.parent_tx_id)
          .maybeSingle()
      : { data: null, error: null };
    if (parentError) throw parentError;
    const amount = parent ? toMinor(parent.amount_minor) : null;
    return {
      kind: "gmf",
      posted,
      currency,
      parent: parent && amount !== null ? { id: parent.id, date: parent.date, amount, note: parent.note } : null,
      breakdown: amount !== null ? gmfBreakdown(amount) : null,
    };
  }

  return null;
}

/**
 * An account's money through `through`, as the interest job reads it: interest
 * postings apart from everything else (SPEC §6.5). Amounts read as text.
 */
async function readDailyMoney(
  supabase: Client,
  accountId: string,
  through: string,
): Promise<{ flows: DayAmount[]; interest: DayAmount[] }> {
  const flows: DayAmount[] = [];
  const interest: DayAmount[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("id, date, amount_minor::text, kind")
      .eq("account_id", accountId)
      .lte("date", through)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    for (const tx of data) {
      (tx.kind === "interest" ? interest : flows).push({ date: tx.date, amount: toMinor(tx.amount_minor) });
    }
    if (data.length < PAGE_SIZE) break;
  }
  return { flows, interest };
}
