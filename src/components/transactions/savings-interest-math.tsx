import { MathRows } from "@/components/transactions/math-rows";
import { formatMoney, formatMoneyExact } from "@/lib/finance/money";
import { formatPercent } from "@/lib/finance/rates";
import type { SavingsInterestDay } from "@/lib/finance/savings";
import { format, type Messages } from "@/lib/i18n";

/** One day of savings interest, step by step (SPEC §6.2, #42). */
export function SavingsInterestMath({
  day,
  currency,
  locale,
  messages: s,
}: {
  day: SavingsInterestDay;
  currency: string;
  locale: string;
  messages: Messages["transactions"]["math"]["savings"];
}) {
  const ea = formatPercent(day.rateEa, locale);
  const exact = (value: SavingsInterestDay["interest"], extraDigits?: number) =>
    formatMoneyExact(value, currency, locale, extraDigits);

  return (
    <MathRows
      rows={[
        { label: s.balance, value: formatMoney(day.balance, currency, locale) },
        { label: s.rate, value: format(s.rateValue, { ea }) },
        { label: s.dayCount, value: format(s.dayCountValue, { days: day.dayCount }) },
        {
          label: s.dailyRate,
          hint: format(s.dailyRateFormula, { ea, days: day.dayCount }),
          value: formatPercent(day.dailyRate, locale, 6),
        },
        { label: s.interest, value: exact(day.interest) },
        { label: s.carryIn, value: exact(day.carryIn, 4) },
        { label: s.owed, value: exact(day.owed) },
        { label: s.earned, value: formatMoney(day.earned, currency, locale), result: true },
        { label: s.carryOut, value: exact(day.carryOut, 4) },
      ]}
    />
  );
}
