import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import type { InstallmentEnding } from "@/lib/db/installments-ending";
import { formatMoney } from "@/lib/finance/money";
import { format, type Messages } from "@/lib/i18n";

/** "1" → "01": the bank's installment format (`11 DE 12`). */
const twoDigits = (value: number) => String(value).padStart(2, "0");

/**
 * Card purchases with 1–2 installments left to bill (#64, SPEC §8.3), each
 * opening its card's page. `items` are already filtered and sorted
 * (listInstallmentsEnding). Nothing when there are none.
 */
export function InstallmentsEndingSoon({
  items,
  locale,
  messages: m,
  installmentMessages,
}: {
  items: InstallmentEnding[];
  locale: string;
  messages: Messages["home"]["installmentsEnding"];
  installmentMessages: Messages["accountDetail"]["card"]["installments"];
}) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-1" aria-labelledby="home-installments-ending">
      <div className="flex min-h-11 items-center">
        <h3 id="home-installments-ending" className="text-sm font-medium text-muted-foreground">
          {m.title}
        </h3>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {items.map(({ purchase, billed, remaining, card }) => (
          <li key={purchase.id} data-testid="home-installment-ending">
            <Link
              href={`/accounts/${card.id}`}
              className="flex min-h-11 items-center gap-3 rounded-lg py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">
                    {purchase.note || purchase.category?.name || installmentMessages.noCategory}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {format(installmentMessages.remaining, {
                      amount: formatMoney(remaining, card.currency, locale),
                    })}
                  </span>
                </span>
                <span className="truncate text-xs text-muted-foreground tabular-nums">
                  {card.name} ·{" "}
                  {format(installmentMessages.progress, {
                    billed: twoDigits(billed),
                    count: twoDigits(purchase.installments),
                  })}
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
