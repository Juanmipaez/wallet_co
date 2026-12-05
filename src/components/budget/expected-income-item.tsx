import Link from "next/link";

import { ExpectedIncomeStatusButton } from "@/components/budget/expected-income-status-button";
import { buttonVariants } from "@/components/ui/button";
import type { ExpectedIncome } from "@/lib/db/expected-income";
import { formatMoney } from "@/lib/finance/money";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * One item of expected income in the Budget list (#54). Pending: tap to edit,
 * or "Mark received". Received: links to its income transaction. Cancelled:
 * can be restored.
 */
export function ExpectedIncomeItem({
  item,
  month,
  today,
  locale,
  messages: m,
}: {
  item: ExpectedIncome;
  month: string;
  today: string;
  locale: string;
  messages: Messages["budget"]["expected"];
}) {
  const name = item.note ?? item.categoryName ?? m.untitled;
  const details = [formatRateDate(item.date, today, locale), item.accountName].filter(Boolean).join(" · ");
  const amount = formatMoney(item.amount, item.currency, locale);
  const pending = item.status === "expected";
  const overdue = pending && item.date < today;

  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {details}
          {overdue ? <span className="text-amber-700 dark:text-amber-400"> · {m.overdue}</span> : null}
          {item.status === "received" ? ` · ${m.received}` : null}
          {item.status === "cancelled" ? ` · ${m.cancelled}` : null}
        </span>
      </span>
      <span className={`shrink-0 tabular-nums ${item.status === "cancelled" ? "line-through" : ""}`}>{amount}</span>
    </>
  );
  const rowClass = "flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

  return (
    <li
      data-testid="expected-item"
      data-status={item.status}
      className={`flex flex-col gap-1 py-2 ${pending ? "" : "text-muted-foreground"}`}
    >
      {pending ? (
        <Link
          href={`/budget/expected/${item.id}/edit?month=${month}`}
          className={rowClass}
          aria-label={format(m.edit, { name })}
        >
          {body}
        </Link>
      ) : item.status === "received" && item.receivedTxId ? (
        <Link href={`/activity/${item.receivedTxId}/edit`} className={rowClass}>
          {body}
        </Link>
      ) : (
        <div className="flex min-h-11 items-center gap-3">{body}</div>
      )}
      {pending ? (
        <Link
          href={`/budget/expected/${item.id}/receive?month=${month}`}
          className={buttonVariants({ variant: "outline", className: "h-11 self-end" })}
        >
          {m.markReceived}
        </Link>
      ) : item.status === "cancelled" ? (
        <div className="self-end">
          <ExpectedIncomeStatusButton itemId={item.id} cancel={false} messages={m} />
        </div>
      ) : null}
    </li>
  );
}
