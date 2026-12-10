import { INSTALLMENTS_ENDING_SOON_LEFT } from "@/config/app";
import { todayInTimeZone } from "@/lib/dates";
import { listAccounts } from "@/lib/db/accounts";
import { listCardPurchases, type CardPurchaseRow } from "@/lib/db/card-purchases";
import { getProfilePrefs } from "@/lib/db/profile";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import type { Minor } from "@/lib/finance/money";
import { cycleOf, installmentsEndingSoon } from "@/lib/finance/statement";

export type InstallmentEnding = {
  purchase: CardPurchaseRow;
  billed: number;
  left: number;
  /** Principal not billed yet, in the card's currency. */
  remaining: Minor;
  card: { id: string; name: string; currency: string };
};

/**
 * Card purchases on installments about to finish (#64, SPEC §8.3), on every
 * active, set-up card, as of each card's last closed statement: fewest left
 * first, then by card name, then oldest purchase. Reads the session (RLS).
 */
export async function listInstallmentsEnding(): Promise<InstallmentEnding[]> {
  const [accounts, prefs] = await Promise.all([listAccounts(), getProfilePrefs()]);
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const cards = accounts.flatMap((account) => {
    if (account.type !== "credit_card" || account.archived) return [];
    const settings = parseCardSettings(account.engineSettings);
    return settings ? [{ account, settings }] : [];
  });

  // Same reads as the card coverage check (cached per request).
  const purchases = await Promise.all(cards.map(({ account }) => listCardPurchases(account.id, today)));

  return cards
    .flatMap(({ account, settings }, index) =>
      installmentsEndingSoon(
        purchases[index] ?? [],
        cycleOf(today, settings).start,
        settings.statement_day,
        INSTALLMENTS_ENDING_SOON_LEFT,
      ).map(({ purchase, progress, left }) => ({
        purchase,
        billed: progress.billed,
        left,
        remaining: progress.remaining,
        card: { id: account.id, name: account.name, currency: account.currency },
      })),
    )
    .sort(
      (a, b) =>
        a.left - b.left ||
        a.card.name.localeCompare(b.card.name, prefs.locale) ||
        (a.purchase.date < b.purchase.date ? -1 : a.purchase.date > b.purchase.date ? 1 : 0),
    );
}
