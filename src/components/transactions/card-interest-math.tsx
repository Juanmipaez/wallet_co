import { MathRows } from "@/components/transactions/math-rows";
import type { CardPurchaseRow } from "@/lib/db/card-purchases";
import type { StatementSettings, Cycle, CycleInterestBreakdown } from "@/lib/finance/statement";
import { formatMoney, formatMoneyExact } from "@/lib/finance/money";
import { formatPercent } from "@/lib/finance/rates";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** A statement's installment interest, purchase by purchase (SPEC §6.3, #42). */
export function CardInterestMath({
  cycle,
  breakdown,
  settings,
  today,
  currency,
  locale,
  uncategorized,
  messages: c,
}: {
  cycle: Cycle;
  breakdown: CycleInterestBreakdown<CardPurchaseRow>;
  settings: StatementSettings;
  today: string;
  currency: string;
  locale: string;
  uncategorized: string;
  messages: Messages["transactions"]["math"]["card"];
}) {
  const date = (value: string) => formatRateDate(value, today, locale);
  const exact = (value: CycleInterestBreakdown["total"]) => formatMoneyExact(value, currency, locale);

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        <li>{format(c.cycle, { start: date(cycle.start), statement: date(cycle.statement) })}</li>
        <li>
          {format(c.dayCount, { days: settings.interest_day_count })} ·{" "}
          {settings.interest_count_inclusive ? c.inclusive : c.exclusive}
        </li>
      </ul>

      {breakdown.lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">{c.none}</p>
      ) : (
        <MathRows
          rows={[
            ...breakdown.lines.map((line) => {
              const daily = formatPercent(line.dailyRate, locale, 6);
              const name = line.purchase.note ?? line.purchase.category?.name ?? uncategorized;
              return {
                key: line.purchase.id,
                label: `${name} · ${date(line.purchase.date)} · ${format(c.installment, {
                  k: twoDigits(line.installment),
                  n: twoDigits(line.installments),
                })}`,
                hint: [
                  format(c.rate, { ea: formatPercent(line.rateEa, locale), daily }),
                  format(c.line, {
                    principal: formatMoney(line.principal, currency, locale),
                    daily,
                    days: line.days,
                    interest: exact(line.interest),
                  }),
                ],
                value: exact(line.interest),
              };
            }),
            { key: "total", label: c.total, value: exact(breakdown.total) },
            { key: "rounded", label: c.rounded, value: formatMoney(breakdown.interest, currency, locale), result: true },
          ]}
        />
      )}
    </div>
  );
}
