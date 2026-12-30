import { CircleAlertIcon } from "lucide-react";

import { DismissLeakButton } from "@/components/accounts/dismiss-leak-button";
import type { CardPurchaseRow } from "@/lib/db/card-purchases";
import type { LeakAlert } from "@/lib/finance/leak";
import { formatMoney } from "@/lib/finance/money";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * Interest-leak alerts (#75, SPEC §6.3 / §8.3): purchases on installments the
 * user could switch to 1 installment and pay no interest, since they pay the
 * card in full. Renders nothing when there are none.
 */
export function CardLeakAlerts({
  accountId,
  alerts,
  presetCode,
  today,
  currency,
  locale,
  messages,
  noCategory,
}: {
  accountId: string;
  alerts: readonly LeakAlert<CardPurchaseRow>[];
  /** The card's preset (#74): picks the bank's how-to, if there is one. */
  presetCode: string | null;
  today: string;
  currency: string;
  locale: string;
  messages: Messages["accountDetail"]["card"]["leak"];
  /** Name of a purchase without note or category. */
  noCategory: string;
}) {
  if (alerts.length === 0) return null;
  const hints: Readonly<Record<string, string | undefined>> = messages.hints;
  const hint = presetCode ? hints[presetCode] : undefined;

  return (
    <section
      className="flex flex-col gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
      aria-labelledby="card-leak-title"
    >
      <h3 id="card-leak-title" className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
        <CircleAlertIcon className="size-4 shrink-0" aria-hidden />
        {messages.title}
      </h3>
      <p className="text-xs text-muted-foreground">{messages.why}</p>
      <ul className="flex flex-col divide-y divide-amber-500/30">
        {alerts.map(({ purchase, interest }) => {
          const name = purchase.note || purchase.category?.name || noCategory;
          return (
            <li key={purchase.id} className="flex flex-col gap-1 py-2" data-testid="leak-alert">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatRateDate(purchase.date, today, locale)} · {formatMoney(purchase.amount, currency, locale)}
                  </span>
                </div>
                <DismissLeakButton
                  accountId={accountId}
                  transactionId={purchase.id}
                  label={format(messages.dismissLabel, { purchase: name })}
                  errorText={messages.error}
                />
              </div>
              <p className="text-sm">
                {format(messages.message, {
                  count: purchase.installments,
                  amount: formatMoney(interest, currency, locale),
                })}
              </p>
              {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
