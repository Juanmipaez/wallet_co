import type { CardPurchaseRow } from "@/lib/db/card-purchases";
import { formatMoney } from "@/lib/finance/money";
import { purchaseProgress } from "@/lib/finance/statement";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/** "1" → "01": the bank's installment format (`01 DE 12`). */
const twoDigits = (value: number) => String(value).padStart(2, "0");

/**
 * A card's purchases on installments that still have some to bill, newest
 * first, with their progress as of the last closed statement (SPEC §8.3).
 * Renders nothing when there are none.
 */
export function CardInstallments({
  purchases,
  lastStatement,
  statementDay,
  today,
  currency,
  locale,
  messages,
}: {
  purchases: readonly CardPurchaseRow[];
  /** The last closed statement date: progress counts what it billed. */
  lastStatement: string;
  statementDay: number;
  today: string;
  currency: string;
  locale: string;
  messages: Messages["accountDetail"]["card"]["installments"];
}) {
  const active = purchases
    .filter((purchase) => purchase.installments > 1)
    .map((purchase) => ({ purchase, progress: purchaseProgress(purchase, lastStatement, statementDay) }))
    .filter(({ purchase, progress }) => progress.billed < purchase.installments)
    .reverse();
  if (active.length === 0) return null;

  return (
    <section
      className="flex flex-col gap-2 rounded-xl border border-border p-4"
      aria-labelledby="card-installments-title"
    >
      <h3 id="card-installments-title" className="text-sm font-medium">
        {messages.title}
      </h3>
      <ul className="flex flex-col divide-y divide-border">
        {active.map(({ purchase, progress }) => (
          <li key={purchase.id} className="flex min-h-11 flex-col gap-1.5 py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm">
                {purchase.note || purchase.category?.name || messages.noCategory}
              </span>
              <span className="shrink-0 text-sm font-medium tabular-nums">
                {formatMoney(purchase.amount, currency, locale)}
              </span>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              aria-hidden
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(progress.billed / purchase.installments) * 100}%` }}
              />
            </div>
            <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
              <span className="tabular-nums">
                {formatRateDate(purchase.date, today, locale)} ·{" "}
                {format(messages.progress, {
                  billed: twoDigits(progress.billed),
                  count: twoDigits(purchase.installments),
                })}
              </span>
              <span className="tabular-nums">
                {format(messages.remaining, { amount: formatMoney(progress.remaining, currency, locale) })}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
