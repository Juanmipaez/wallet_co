import type { BudgetMonthSummary } from "@/lib/finance/budget";
import { formatMoney, minor } from "@/lib/finance/money";
import { formatCurrencyList } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * "Por asignar" with how it's made up (SPEC §9). Red when more is assigned
 * than there is; amber when expected income makes up the difference (#54).
 */
export function ToAssignCard({
  summary,
  isFirstMonth,
  currency,
  locale,
  missingRates,
  covered,
  short,
  messages: m,
}: {
  summary: BudgetMonthSummary;
  isFirstMonth: boolean;
  currency: string;
  locale: string;
  missingRates: readonly string[];
  /** The part of a negative To assign that expected income makes up. */
  covered: bigint;
  /** The part that nothing makes up. */
  short: bigint;
  messages: Messages["budget"];
}) {
  const money = (value: bigint) => formatMoney(minor(value), currency, locale);
  const negative = summary.toAssign < 0n;
  const relying = negative && covered > 0n;
  const tone = !negative ? "" : relying && short === 0n ? "text-amber-700 dark:text-amber-400" : "text-destructive";

  return (
    <section className="rounded-xl border border-border p-4" aria-labelledby="to-assign-label">
      <p id="to-assign-label" className="text-sm text-muted-foreground">
        {m.toAssign}
      </p>
      <p
        data-testid="to-assign"
        className={`font-heading text-3xl font-semibold tracking-tight tabular-nums ${tone}`}
      >
        {money(summary.toAssign)}
      </p>
      {relying ? (
        <>
          <p data-testid="relying-on-expected" className="mt-1 text-sm text-amber-700 dark:text-amber-400">
            {format(m.relyingOnExpected, { amount: money(covered) })}
          </p>
          {short > 0n ? (
            <p className="mt-1 text-sm text-destructive">{format(m.shortEvenWithExpected, { amount: money(short) })}</p>
          ) : null}
        </>
      ) : negative ? (
        <p className="mt-1 text-sm text-destructive">{format(m.overAssigned, { amount: money(-summary.toAssign) })}</p>
      ) : summary.toAssign === 0n && summary.assigned > 0n ? (
        <p className="mt-1 text-sm text-muted-foreground">{m.allAssigned}</p>
      ) : null}

      <dl className="mt-4 flex flex-col gap-1 border-t border-border pt-3 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">{isFirstMonth ? m.startingMoney : m.carryover}</dt>
          <dd className="tabular-nums">{money(summary.carryover)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">{m.received}</dt>
          <dd className="tabular-nums">+ {money(summary.received)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">{m.assigned}</dt>
          <dd className="tabular-nums">− {money(summary.assigned)}</dd>
        </div>
      </dl>
      {isFirstMonth ? <p className="mt-2 text-xs text-muted-foreground">{m.startingMoneyHint}</p> : null}
      {missingRates.length > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {format(m.missingRates, { currencies: formatCurrencyList(missingRates, locale) })}
        </p>
      ) : null}
    </section>
  );
}
