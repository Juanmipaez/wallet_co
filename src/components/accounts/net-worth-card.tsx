import type { NetWorth } from "@/lib/db/net-worth";
import { formatMoney } from "@/lib/finance/money";
import { formatCurrencyList, formatRateDate, totalNotes } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * Net worth in base currency (SPEC §7), with which currencies were converted,
 * whose rate is stale (more than 4 days old) and which were left out. On
 * Accounts and Home (#57).
 */
export function NetWorthCard({
  netWorth: { sum, today, baseCurrency, locale },
  title,
  messages: m,
}: {
  netWorth: NetWorth;
  title: string;
  messages: Messages["accounts"];
}) {
  const notes = totalNotes(sum, today);
  const currencies = (codes: readonly string[]) => formatCurrencyList(codes, locale);
  const rateDate = (date: string) => formatRateDate(date, today, locale);

  return (
    <section className="rounded-xl border border-border p-4" aria-labelledby="net-worth-label">
      <p id="net-worth-label" className="text-sm text-muted-foreground">
        {title}
      </p>
      <p
        data-testid="net-worth"
        className={`font-heading text-3xl font-semibold tracking-tight tabular-nums ${
          sum.total < 0n ? "text-destructive" : ""
        }`}
      >
        {formatMoney(sum.total, baseCurrency, locale)}
      </p>
      {notes.converted ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {format(m.totalConverted, {
            currencies: currencies(notes.converted.currencies),
            date: rateDate(notes.converted.date),
          })}
        </p>
      ) : null}
      {notes.stale ? (
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
          {format(m.totalStale, {
            currencies: currencies(notes.stale.currencies),
            date: rateDate(notes.stale.date),
          })}
        </p>
      ) : null}
      {notes.missing.length > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {format(m.totalExcludes, { currencies: currencies(notes.missing) })}
        </p>
      ) : null}
    </section>
  );
}
