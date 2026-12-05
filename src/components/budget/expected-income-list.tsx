import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { ExpectedIncomeItem } from "@/components/budget/expected-income-item";
import { buttonVariants } from "@/components/ui/button";
import type { BudgetExpected } from "@/lib/db/budget";
import { formatMoney } from "@/lib/finance/money";
import type { Messages } from "@/lib/i18n";

/**
 * "Ingresos esperados" on the Budget screen (#54, SPEC §9): money to come,
 * shown apart from To assign. The total is what counts for the month.
 */
export function ExpectedIncomeList({
  expected,
  month,
  today,
  currency,
  locale,
  messages: m,
}: {
  expected: BudgetExpected;
  month: string;
  today: string;
  /** Base currency, for the total. */
  currency: string;
  locale: string;
  messages: Messages["budget"]["expected"];
}) {
  return (
    <section className="flex flex-col gap-2" aria-labelledby="budget-expected">
      <div className="flex items-center justify-between gap-4">
        <h3 id="budget-expected" className="text-sm font-medium text-muted-foreground">
          {m.title}
        </h3>
        <Link
          href={`/budget/expected/new?month=${month}`}
          className={buttonVariants({ variant: "ghost", size: "icon", className: "size-11" })}
          aria-label={m.add}
        >
          <PlusIcon className="size-5" aria-hidden />
        </Link>
      </div>
      {expected.items.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">{m.empty}</p>
      ) : (
        <>
          {expected.total > 0n ? (
            <p className="flex items-center justify-between gap-4 text-sm">
              <span className="text-muted-foreground">{m.total}</span>
              <span data-testid="expected-total" className="tabular-nums">
                {formatMoney(expected.total, currency, locale)}
              </span>
            </p>
          ) : null}
          <ul className="flex flex-col divide-y divide-border">
            {expected.items.map((item) => (
              <ExpectedIncomeItem key={item.id} item={item} month={month} today={today} locale={locale} messages={m} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
