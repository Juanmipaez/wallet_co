import { MathRows } from "@/components/transactions/math-rows";
import type { GmfBreakdown } from "@/lib/finance/gmf";
import { formatMoney, formatMoneyExact } from "@/lib/finance/money";
import { formatPercent } from "@/lib/finance/rates";
import type { Messages } from "@/lib/i18n";

/** A GMF fee, step by step (SPEC §6.4, #42). */
export function GmfMath({
  breakdown,
  currency,
  locale,
  messages: g,
}: {
  breakdown: GmfBreakdown;
  currency: string;
  locale: string;
  messages: Messages["transactions"]["math"]["gmf"];
}) {
  return (
    <MathRows
      rows={[
        { label: g.outflow, value: formatMoney(breakdown.base, currency, locale) },
        { label: g.rate, value: formatPercent(breakdown.rate, locale, 1) },
        { label: g.exact, value: formatMoneyExact(breakdown.exact, currency, locale) },
        { label: g.fee, value: formatMoney(breakdown.fee, currency, locale), result: true },
      ]}
    />
  );
}
