import { CardCoverageItem } from "@/components/budget/card-coverage-item";
import type { CardCoverageView } from "@/lib/db/card-coverage";
import { formatCurrencyList } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * "Pagos de tarjetas" (#56, SPEC §9): each card's next payment and whether
 * there's money for it. Nothing when no card owes anything.
 */
export function CardCoverageList({
  coverage,
  messages: m,
}: {
  coverage: CardCoverageView;
  messages: Messages["budget"];
}) {
  if (coverage.cards.length === 0) return null;

  return (
    <section className="flex flex-col gap-2" aria-labelledby="budget-cards">
      <h3 id="budget-cards" className="text-sm font-medium text-muted-foreground">
        {m.cards.title}
      </h3>
      <ul className="flex flex-col divide-y divide-border">
        {coverage.cards.map((card) => (
          <CardCoverageItem
            key={card.accountId}
            card={card}
            baseCurrency={coverage.baseCurrency}
            today={coverage.today}
            locale={coverage.locale}
            messages={m.cards}
          />
        ))}
      </ul>
      {coverage.missingRates.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {format(m.missingRates, { currencies: formatCurrencyList(coverage.missingRates, coverage.locale) })}
        </p>
      ) : null}
    </section>
  );
}
