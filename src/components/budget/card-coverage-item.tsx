import { CircleAlertIcon, CircleCheckIcon, CircleXIcon } from "lucide-react";
import Link from "next/link";

import type { CardCoverageLine } from "@/lib/db/card-coverage";
import { formatMoney } from "@/lib/finance/money";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

const STATE_CLASS = {
  covered: "text-emerald-700 dark:text-emerald-400",
  expected: "text-amber-700 dark:text-amber-400",
  short: "text-destructive",
} as const;

/**
 * One card's next payment and whether there's money for it (#56, SPEC §9):
 * covered ✅ / covered only with expected money ⚠️ / short ❌. Taps through
 * to the card's statements.
 */
export function CardCoverageItem({
  card,
  baseCurrency,
  today,
  locale,
  messages: m,
}: {
  card: CardCoverageLine;
  baseCurrency: string;
  today: string;
  locale: string;
  messages: Messages["budget"]["cards"];
}) {
  const date = (value: string) => formatRateDate(value, today, locale);
  const details = [
    format(m.due, { date: date(card.due) }),
    format(card.closed ? m.statement : m.projected, { date: date(card.statement) }),
  ].join(" · ");
  const Icon = card.state === "covered" ? CircleCheckIcon : card.state === "expected" ? CircleAlertIcon : CircleXIcon;
  const label =
    card.state === "covered"
      ? m.covered
      : card.state === "expected"
        ? m.coveredWithExpected
        : format(m.short, { amount: formatMoney(card.short, baseCurrency, locale) });

  return (
    <li data-testid="card-coverage" data-state={card.state}>
      <Link
        href={`/accounts/${card.accountId}`}
        className="flex min-h-11 flex-col gap-1 rounded-lg py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span className="flex items-center gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{card.name}</span>
            <span className="text-xs text-muted-foreground">{details}</span>
          </span>
          <span className="shrink-0 tabular-nums">{formatMoney(card.owed, card.currency, locale)}</span>
        </span>
        <span className={`flex items-center gap-1.5 text-sm ${STATE_CLASS[card.state]}`}>
          <Icon className="size-4 shrink-0" aria-hidden />
          {label}
        </span>
      </Link>
    </li>
  );
}
