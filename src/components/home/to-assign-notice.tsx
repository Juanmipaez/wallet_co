import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { formatMoney, type Minor } from "@/lib/finance/money";
import { format, type Messages } from "@/lib/i18n";

/**
 * "You have $X left to assign" (#62, SPEC §8.3): this month's To assign, the
 * same number as Budget's card (§9). Taps through to Budget. Nothing when
 * To assign ≤ 0: the budget bar already covers overspending.
 */
export function ToAssignNotice({
  toAssign,
  currency,
  locale,
  messages: m,
}: {
  /** This month's To assign, in base currency. */
  toAssign: Minor;
  currency: string;
  locale: string;
  messages: Messages["home"]["toAssign"];
}) {
  if (toAssign <= 0n) return null;

  return (
    <Link
      href="/budget"
      data-testid="home-to-assign"
      className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <span className="tabular-nums">{format(m.text, { amount: formatMoney(toAssign, currency, locale) })}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
