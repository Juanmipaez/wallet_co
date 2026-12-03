import { TransactionRow } from "@/components/transactions/transaction-row";
import type { Transaction } from "@/lib/db/transactions";
import { format, type Messages } from "@/lib/i18n";
import { dayLabel, groupByDay } from "@/lib/transactions/group";

/** Transactions grouped by local day, newest first, with "Hoy"/"Ayer" headers. */
export function TransactionDayList({
  transactions,
  hasMore,
  today,
  locale,
  returnTo,
  showAccount,
  messages: m,
}: {
  transactions: Transaction[];
  hasMore: boolean;
  /** The user's local date (profile timezone), YYYY-MM-DD. */
  today: string;
  locale: string;
  returnTo: string;
  showAccount: boolean;
  messages: Messages["transactions"];
}) {
  return (
    <div className="flex flex-col gap-4">
      {groupByDay(transactions).map((group) => (
        <section key={group.date} className="flex flex-col gap-1">
          <h3 className="text-sm font-medium text-muted-foreground first-letter:uppercase">
            {dayLabel(group.date, today, locale, m)}
          </h3>
          <ul className="-mx-3 flex flex-col">
            {group.items.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                locale={locale}
                returnTo={returnTo}
                showAccount={showAccount}
                uncategorized={m.uncategorized}
                transferTitle={m.transferTitle}
                gmfLabel={m.gmfFee}
                installmentsLabel={m.installments}
              />
            ))}
          </ul>
        </section>
      ))}
      {hasMore ? (
        <p className="text-center text-xs text-muted-foreground">
          {format(m.limitNote, { count: transactions.length })}
        </p>
      ) : null}
    </div>
  );
}
