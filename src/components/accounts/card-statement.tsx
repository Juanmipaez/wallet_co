import type { CardSettings } from "@/lib/finance/engine-settings";
import { formatMoney, type Minor } from "@/lib/finance/money";
import {
  cycleOf,
  interestThrough,
  statementProjection,
  type CardPurchase,
} from "@/lib/finance/statement";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

type CardMessages = Messages["accountDetail"]["card"];

/**
 * A card's statements (SPEC §6.3, §8.3): the last closed one while it's still
 * to be paid, and the current cycle so far with its projected payments.
 * Assumes earlier statements were paid as billed, like the engine.
 */
export function CardStatement({
  purchases,
  settings,
  today,
  currency,
  locale,
  messages,
}: {
  purchases: readonly CardPurchase[];
  settings: CardSettings;
  today: string;
  currency: string;
  locale: string;
  messages: CardMessages;
}) {
  const cycle = cycleOf(today, settings);
  const current = statementProjection(purchases, cycle.statement, settings);
  const interestSoFar = interestThrough(purchases, cycle, settings, today);
  // The cycle before this one closed on cycle.start; show it until its due date passes.
  const last = statementProjection(purchases, cycle.start, settings);
  const showLast = last.cycle.due >= today && last.pagoTotal > 0n;

  const money = (value: Minor) => formatMoney(value, currency, locale);
  const cycleRows: [label: string, value: Minor][] = [
    [messages.cycle.spend, current.facturacion],
    [messages.cycle.interestSoFar, interestSoFar],
    [messages.cycle.total, current.pagoTotal],
    [messages.cycle.minimum, current.pagoMinimo],
  ];
  const date = (value: string) => formatRateDate(value, today, locale);

  return (
    <>
      {showLast ? (
        <section
          className="flex flex-col gap-3 rounded-xl border border-border p-4"
          aria-labelledby="card-last-statement-title"
        >
          <div className="flex flex-col gap-0.5">
            <h3 id="card-last-statement-title" className="text-sm font-medium">
              {messages.lastStatement.title}
            </h3>
            <p className="text-xs text-muted-foreground">
              {format(messages.lastStatement.dates, {
                statement: date(last.cycle.statement),
                due: date(last.cycle.due),
              })}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">{messages.lastStatement.total}</dt>
              <dd className="font-heading text-xl font-semibold tracking-tight tabular-nums">
                {money(last.pagoTotal)}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">{messages.lastStatement.minimum}</dt>
              <dd className="font-heading text-xl font-semibold tracking-tight tabular-nums">
                {money(last.pagoMinimo)}
              </dd>
            </div>
          </dl>
        </section>
      ) : null}

      <section
        className="flex flex-col gap-3 rounded-xl border border-border p-4"
        aria-labelledby="card-cycle-title"
      >
        <div className="flex flex-col gap-0.5">
          <h3 id="card-cycle-title" className="text-sm font-medium">
            {messages.cycle.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            {format(messages.cycle.dates, {
              statement: date(cycle.statement),
              due: date(cycle.due),
            })}
          </p>
        </div>
        <dl className="flex flex-col divide-y divide-border">
          {cycleRows.map(([label, value]) => (
            <div key={label} className="flex min-h-11 items-center justify-between gap-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-sm font-medium tabular-nums">{money(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">{messages.cycle.assumption}</p>
      </section>
    </>
  );
}
