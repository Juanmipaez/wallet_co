import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import type { ReconcileDue } from "@/lib/accounts/reconcile-due";
import { FROM_HOME } from "@/lib/budget/month-param";
import type { Account } from "@/lib/db/accounts";
import { format, type Messages } from "@/lib/i18n";

/**
 * Accounts not checked against the bank for a while (#63, SPEC §8.3), most
 * overdue first, each opening its reconcile page and coming back Home.
 * `items` are already filtered (reconcileDue). Nothing when there are none.
 */
export function ReconcileReminders({
  items,
  messages: m,
}: {
  items: ReconcileDue<Account>[];
  messages: Messages["home"]["reconcileDue"];
}) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-1" aria-labelledby="home-reconcile-due">
      <div className="flex min-h-11 items-center">
        <h3 id="home-reconcile-due" className="text-sm font-medium text-muted-foreground">
          {m.title}
        </h3>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {items.map(({ account, days, reconciled }) => (
          <li key={account.id} data-testid="home-reconcile-item">
            <Link
              href={`/accounts/${account.id}/reconcile?from=${FROM_HOME}`}
              className="flex min-h-11 items-center gap-3 rounded-lg py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{account.name}</span>
                <span className="truncate text-xs text-amber-700 dark:text-amber-400">
                  {format(reconciled ? m.reconciled : m.never, { days })}
                </span>
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
