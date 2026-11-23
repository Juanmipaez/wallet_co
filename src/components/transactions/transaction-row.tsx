import Link from "next/link";

import { CategoryIcon } from "@/components/categories/category-icon";
import type { Transaction } from "@/lib/db/transactions";
import { formatMoney } from "@/lib/finance/money";

/**
 * One transaction: category icon, category (or note) and account, signed amount.
 * Opens the edit form; `returnTo` brings the user back to where they came from.
 */
export function TransactionRow({
  transaction: tx,
  locale,
  returnTo,
  showAccount,
  uncategorized,
}: {
  transaction: Transaction;
  locale: string;
  returnTo: string;
  /** False on an account's own page, where the account is obvious. */
  showAccount: boolean;
  uncategorized: string;
}) {
  const title = tx.category?.name ?? uncategorized;
  const subtitle = [tx.note, showAccount ? tx.account.name : null].filter(Boolean).join(" · ");
  const negative = tx.amount < 0n;

  return (
    <li>
      <Link
        href={`/activity/${tx.id}/edit?from=${encodeURIComponent(returnTo)}`}
        className="flex min-h-16 items-center gap-3 rounded-xl px-3 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: tx.category?.color ?? "var(--muted-foreground)" }}
        >
          <CategoryIcon icon={tx.category?.icon ?? null} className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{title}</span>
          {subtitle ? (
            <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
          ) : null}
        </span>
        <span
          className={`shrink-0 font-medium tabular-nums ${
            negative ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {formatMoney(tx.amount, tx.account.currency, locale)}
        </span>
      </Link>
    </li>
  );
}
