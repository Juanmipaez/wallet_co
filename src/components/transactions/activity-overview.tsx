import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { LabelFilter } from "@/components/labels/label-filter";
import { TransactionDayList } from "@/components/transactions/transaction-day-list";
import { buttonVariants } from "@/components/ui/button";
import { todayInTimeZone } from "@/lib/dates";
import { listLabels } from "@/lib/db/labels";
import { getProfilePrefs } from "@/lib/db/profile";
import { listTransactions } from "@/lib/db/transactions";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";
import { sortByName } from "@/lib/labels/sort";

/**
 * The Activity tab: every transaction by day, optionally only those with one
 * label (`?label=<id>`). Reads the session and search params: render inside
 * <Suspense>.
 */
export async function ActivityOverview({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ label: labelParam }, labels, prefs] = await Promise.all([
    searchParams,
    listLabels(),
    getProfilePrefs(),
  ]);
  const m = (await getLocaleMessages()).transactions;
  // Only one of the user's own labels filters; anything else shows everything.
  const activeLabel = labels.find((label) => label.id === labelParam) ?? null;
  const { transactions, hasMore } = await listTransactions(
    activeLabel ? { labelId: activeLabel.id } : {},
  );

  const addButton = (
    <Link href="/activity/new" className={buttonVariants({ className: "h-11 w-full gap-2" })}>
      <PlusIcon className="size-4" aria-hidden />
      {m.add}
    </Link>
  );

  if (transactions.length === 0 && !activeLabel) {
    return (
      <div className="flex flex-col items-center gap-6 py-16 text-center">
        <p className="max-w-xs text-sm text-muted-foreground">{m.empty}</p>
        <div className="w-full max-w-xs">{addButton}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-6">
      {addButton}
      {labels.length > 0 ? (
        <LabelFilter
          labels={sortByName(labels, prefs.locale)}
          activeId={activeLabel?.id ?? null}
          allLabel={m.filterAll}
          ariaLabel={m.filterByLabel}
        />
      ) : null}
      {transactions.length === 0 && activeLabel ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {format(m.emptyLabel, { label: activeLabel.name })}
        </p>
      ) : (
        <TransactionDayList
          transactions={transactions}
          hasMore={hasMore}
          today={todayInTimeZone(new Date(), prefs.timezone)}
          locale={prefs.locale}
          returnTo={activeLabel ? `/activity?label=${activeLabel.id}` : "/activity"}
          showAccount
          messages={m}
        />
      )}
    </div>
  );
}
