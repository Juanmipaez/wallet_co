import Link from "next/link";

import { CardCoverageItem } from "@/components/budget/card-coverage-item";
import type { CardCoverageView } from "@/lib/db/card-coverage";
import { formatCurrencyList } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * The next card payment and whether there's money for it (#57, SPEC §8.3):
 * the first card by due date, as on Budget. Nothing when no card owes anything.
 */
export function NextCardPayment({
  coverage,
  messages: m,
  budgetMessages: b,
}: {
  coverage: CardCoverageView;
  messages: Messages["home"]["nextCard"];
  budgetMessages: Messages["budget"];
}) {
  const [next] = coverage.cards;
  if (!next) return null;

  return (
    <section className="flex flex-col gap-1" aria-labelledby="home-next-card">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 id="home-next-card" className="text-sm font-medium text-muted-foreground">
          {m.title}
        </h3>
        {coverage.cards.length > 1 ? (
          <Link href="/budget" className="flex min-h-11 items-center text-sm font-medium text-primary">
            {m.all}
          </Link>
        ) : null}
      </div>
      <ul>
        <CardCoverageItem
          card={next}
          baseCurrency={coverage.baseCurrency}
          today={coverage.today}
          locale={coverage.locale}
          messages={b.cards}
        />
      </ul>
      {coverage.missingRates.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {format(b.missingRates, { currencies: formatCurrencyList(coverage.missingRates, coverage.locale) })}
        </p>
      ) : null}
    </section>
  );
}
