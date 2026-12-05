import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { FROM_HOME } from "@/lib/budget/month-param";
import type { ExpectedIncome } from "@/lib/db/expected-income";
import { formatMoney } from "@/lib/finance/money";
import { formatRateDate } from "@/lib/fx/notes";
import type { Messages } from "@/lib/i18n";

/**
 * Expected income due soon or overdue (#61, SPEC §8.3), oldest first, each
 * with a shortcut to "Mark received" that comes back Home. `items` are
 * already filtered (expectedDueSoon). Nothing when there are none.
 */
export function ExpectedIncomeDue({
  items,
  today,
  locale,
  messages: m,
  expectedMessages: e,
}: {
  items: ExpectedIncome[];
  today: string;
  locale: string;
  messages: Messages["home"]["expectedDue"];
  expectedMessages: Messages["budget"]["expected"];
}) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-1" aria-labelledby="home-expected-due">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 id="home-expected-due" className="text-sm font-medium text-muted-foreground">
          {m.title}
        </h3>
        <Link href="/budget" className="flex min-h-11 items-center text-sm font-medium text-primary">
          {m.all}
        </Link>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {items.map((item) => {
          const name = item.note ?? item.categoryName ?? e.untitled;
          const details = [formatRateDate(item.date, today, locale), item.accountName].filter(Boolean).join(" · ");
          const overdue = item.date < today;
          return (
            <li key={item.id} data-testid="home-expected-item" className="flex flex-col gap-1 py-2">
              <div className="flex min-h-11 items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {details}
                    {overdue ? <span className="text-amber-700 dark:text-amber-400"> · {e.overdue}</span> : null}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{formatMoney(item.amount, item.currency, locale)}</span>
              </div>
              <Link
                href={`/budget/expected/${item.id}/receive?from=${FROM_HOME}`}
                className={buttonVariants({ variant: "outline", className: "h-11 self-end" })}
              >
                {e.markReceived}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
