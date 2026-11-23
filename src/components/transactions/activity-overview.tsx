import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { TransactionDayList } from "@/components/transactions/transaction-day-list";
import { buttonVariants } from "@/components/ui/button";
import { todayInTimeZone } from "@/lib/dates";
import { getProfilePrefs } from "@/lib/db/profile";
import { listTransactions } from "@/lib/db/transactions";
import type { Messages } from "@/lib/i18n";

/** The Activity tab: every transaction by day. Reads the session: render inside <Suspense>. */
export async function ActivityOverview({ messages: m }: { messages: Messages["transactions"] }) {
  const [{ transactions, hasMore }, prefs] = await Promise.all([
    listTransactions(),
    getProfilePrefs(),
  ]);

  const addButton = (
    <Link href="/activity/new" className={buttonVariants({ className: "h-11 w-full gap-2" })}>
      <PlusIcon className="size-4" aria-hidden />
      {m.add}
    </Link>
  );

  if (transactions.length === 0) {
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
      <TransactionDayList
        transactions={transactions}
        hasMore={hasMore}
        today={todayInTimeZone(new Date(), prefs.timezone)}
        locale={prefs.locale}
        returnTo="/activity"
        showAccount
        messages={m}
      />
    </div>
  );
}
