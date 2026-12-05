import type { SafeToSpend } from "@/lib/finance/budget";
import { formatMoney, minor } from "@/lib/finance/money";
import { format, type Messages } from "@/lib/i18n";

/**
 * Safe to spend today (#55, SPEC §9): flexible money left, split over the
 * days left in the month. Reusable outside the Budget screen (the dashboard).
 */
export function SafeToSpendCard({
  safe,
  short,
  currency,
  locale,
  messages: m,
}: {
  safe: SafeToSpend;
  /** Over-assigned money that expected income doesn't cover; already taken out of `safe`. */
  short: bigint;
  currency: string;
  locale: string;
  messages: Messages["budget"]["safeToSpend"];
}) {
  const money = (value: bigint) => formatMoney(minor(value), currency, locale);
  const available = money(safe.available);

  return (
    <section className="rounded-xl border border-border p-4" aria-labelledby="safe-to-spend-label">
      <p id="safe-to-spend-label" className="text-sm text-muted-foreground">
        {m.title}
      </p>
      <p data-testid="safe-to-spend" className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
        {money(safe.perDay)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {safe.daysLeft === 1
          ? format(m.lastDay, { amount: available })
          : format(m.daysLeft, { amount: available, days: String(safe.daysLeft) })}
      </p>
      {short > 0n ? (
        <p className="mt-1 text-sm text-destructive">{format(m.lowered, { amount: money(short) })}</p>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">{m.hint}</p>
    </section>
  );
}
