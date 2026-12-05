import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { categoryProgress } from "@/lib/finance/budget";
import { formatMoney, minor, type Minor } from "@/lib/finance/money";
import { format, type Messages } from "@/lib/i18n";

/**
 * This month's budget at a glance (#57, SPEC §8.3): everything assigned vs.
 * everything spent, the same bar as a category row. Taps through to Budget.
 */
export function BudgetBar({
  assigned,
  spent,
  currency,
  locale,
  messages: m,
}: {
  /** Everything assigned this month, in base currency. */
  assigned: Minor;
  /** Everything spent this month, in base currency. */
  spent: Minor;
  currency: string;
  locale: string;
  messages: Messages["home"]["budget"];
}) {
  const money = (value: bigint) => formatMoney(minor(value), currency, locale);
  const { left, percent } = categoryProgress(assigned, spent);
  const over = left < 0n;
  const empty = assigned === 0n && spent === 0n;

  return (
    <Link
      href="/budget"
      data-testid="budget-bar"
      className="flex min-h-11 flex-col gap-2 rounded-xl border border-border p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        {m.title}
        <ChevronRightIcon className="size-4 shrink-0" aria-hidden />
      </span>
      {empty ? (
        <span className="text-sm">{m.nothingAssigned}</span>
      ) : (
        <>
          <span className="tabular-nums">
            {format(m.spentOf, { spent: money(spent), assigned: money(assigned) })}
          </span>
          {/* The text says the same: the bar is decoration. */}
          <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span
              className={`block h-full rounded-full ${over ? "bg-destructive" : "bg-primary"}`}
              style={{ width: `${percent}%` }}
            />
          </span>
          <span className={`text-sm tabular-nums ${over ? "text-destructive" : "text-muted-foreground"}`}>
            {over ? format(m.over, { amount: money(-left) }) : format(m.left, { amount: money(left) })}
          </span>
        </>
      )}
    </Link>
  );
}
