import Link from "next/link";

import { CardInterestMath } from "@/components/transactions/card-interest-math";
import { GmfMath } from "@/components/transactions/gmf-math";
import { SavingsInterestMath } from "@/components/transactions/savings-interest-math";
import type { EngineMath as EngineMathData } from "@/lib/db/engine-math";
import { formatMoney, minor, type Minor } from "@/lib/finance/money";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/**
 * "Show the math" for an engine row (SPEC §8.3, #42): what was posted, then
 * how the engine works it out from the account's data today. When the two
 * differ, says so: posted rows are never recalculated.
 */
export function EngineMath({
  math,
  date,
  today,
  locale,
  returnTo,
  messages: m,
}: {
  math: EngineMathData;
  /** The engine row's date. */
  date: string;
  today: string;
  locale: string;
  /** Where the page was opened from, kept when opening the GMF fee's outflow. */
  returnTo: string;
  messages: Messages["transactions"];
}) {
  const t = m.math;
  const money = (value: Minor) => formatMoney(value, math.currency, locale);
  const day = formatRateDate(date, today, locale);

  let heading: string;
  let computed: Minor | null;
  let body: React.ReactNode;
  switch (math.kind) {
    case "savings":
      heading = format(t.savings.heading, { date: day });
      computed = math.day?.earned ?? null;
      body = math.day ? (
        <>
          <p className="text-sm text-muted-foreground">{t.savings.intro}</p>
          <SavingsInterestMath day={math.day} currency={math.currency} locale={locale} messages={t.savings} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.savings.missing}</p>
      );
      break;
    case "card":
      heading = format(t.card.heading, { date: day });
      // Interest is posted as money out of the card.
      computed = math.math ? minor(-math.math.breakdown.interest) : null;
      body = math.math ? (
        <>
          <p className="text-sm text-muted-foreground">{t.card.intro}</p>
          <CardInterestMath
            cycle={math.math.cycle}
            breakdown={math.math.breakdown}
            settings={math.math.settings}
            today={today}
            currency={math.currency}
            locale={locale}
            uncategorized={m.uncategorized}
            messages={t.card}
          />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.card.missing}</p>
      );
      break;
    case "gmf":
      heading = format(t.gmf.heading, { date: day });
      computed = math.breakdown?.fee ?? null;
      body =
        math.breakdown && math.parent ? (
          <>
            <p className="text-sm text-muted-foreground">{t.gmf.intro}</p>
            <GmfMath breakdown={math.breakdown} currency={math.currency} locale={locale} messages={t.gmf} />
            <Link
              href={`/activity/${math.parent.id}/edit?from=${encodeURIComponent(returnTo)}`}
              className="flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t.gmf.openOutflow}
            </Link>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t.gmf.missing}</p>
        );
      break;
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-xl border border-border p-4" aria-labelledby="engine-math-title">
        <div className="flex flex-col gap-0.5">
          <h3 id="engine-math-title" className="text-sm font-medium">
            {heading}
          </h3>
          <p className="text-xs text-muted-foreground">{t.posted}</p>
          <p className="font-heading text-2xl font-semibold tracking-tight tabular-nums">{money(math.posted)}</p>
        </div>
        {computed !== null && computed !== math.posted ? (
          <p role="note" className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
            {format(t.mismatch, { computed: money(computed), posted: money(math.posted) })}
          </p>
        ) : null}
        {body}
      </section>
      <p className="text-center text-xs text-muted-foreground">{t.readOnly}</p>
    </div>
  );
}
