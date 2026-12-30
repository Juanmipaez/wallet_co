import type { Account } from "@/lib/db/accounts";
import { createClient } from "@/lib/db/server";
import type { CardSettings } from "@/lib/finance/engine-settings";
import { paysInFull, statementsToCheck, type CardMovement } from "@/lib/finance/leak";
import { toMinor } from "@/lib/finance/money";

/** The API returns at most this many rows per request (max_rows in supabase/config.toml). */
const PAGE_SIZE = 1000;

/**
 * Whether the user pays this card in full (#75, SPEC §6.3), from its balance
 * on the first statement `paysInFull` checks and its transactions from then
 * through the last checked due date. Reads the session (RLS: only the user's rows).
 */
export async function cardPaysInFull(account: Account, settings: CardSettings, today: string): Promise<boolean> {
  const cycles = statementsToCheck(settings, account.openingDate, today);
  const first = cycles[0];
  const last = cycles.at(-1);
  if (!first || !last) return true;

  const supabase = await createClient();
  const balances = await supabase.rpc("account_balances_on", { p_date: first.statement });
  if (balances.error) throw balances.error;
  const row = balances.data.find((balance) => balance.account_id === account.id);
  const balance = row ? toMinor(row.balance_minor) : account.openingBalance;

  const movements: CardMovement[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("id, date, amount_minor::text")
      .eq("account_id", account.id)
      .gt("date", first.statement)
      .lte("date", last.due)
      .order("date")
      .order("id")
      .range(from, from + PAGE_SIZE - 1)
      .overrideTypes<{ id: string; date: string; amount_minor: string }[], { merge: false }>();
    if (error) throw error;
    movements.push(...data.map(({ date, amount_minor }) => ({ date, amount: toMinor(amount_minor) })));
    if (data.length < PAGE_SIZE) break;
  }

  return paysInFull({
    settings,
    openingDate: account.openingDate,
    today,
    balanceAt: { date: first.statement, balance },
    movements,
  });
}
