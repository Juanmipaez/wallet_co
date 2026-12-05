import Link from "next/link";

import { TransactionDayList } from "@/components/transactions/transaction-day-list";
import type { Transaction } from "@/lib/db/transactions";
import type { Messages } from "@/lib/i18n";

/** The latest transactions (#57, SPEC §8.3), by day like Activity. Editing one comes back Home. */
export function RecentTransactions({
  transactions,
  today,
  locale,
  messages: m,
  transactionMessages,
}: {
  transactions: Transaction[];
  today: string;
  locale: string;
  messages: Messages["home"]["recent"];
  transactionMessages: Messages["transactions"];
}) {
  return (
    <section className="flex flex-col gap-1" aria-labelledby="home-recent">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 id="home-recent" className="text-sm font-medium text-muted-foreground">
          {m.title}
        </h3>
        {transactions.length > 0 ? (
          <Link href="/activity" className="flex min-h-11 items-center text-sm font-medium text-primary">
            {m.all}
          </Link>
        ) : null}
      </div>
      {transactions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{m.empty}</p>
      ) : (
        <TransactionDayList
          transactions={transactions}
          hasMore={false}
          today={today}
          locale={locale}
          returnTo="/"
          showAccount
          messages={transactionMessages}
        />
      )}
    </section>
  );
}
