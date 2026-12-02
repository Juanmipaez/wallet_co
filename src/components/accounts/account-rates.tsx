import { DeleteRateButton } from "@/components/accounts/delete-rate-button";
import { RateForm } from "@/components/accounts/rate-form";
import type { AccountRate } from "@/lib/db/account-rates";
import { eaToMv, formatPercent } from "@/lib/finance/rates";
import { formatRateDate } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/** The account's current E.A. rate (and M.V.), its history and "change rate" (SPEC §6.1). */
export function AccountRates({
  accountId,
  rates,
  today,
  locale,
  messages: r,
}: {
  accountId: string;
  /** Newest first. */
  rates: readonly AccountRate[];
  today: string;
  locale: string;
  messages: Messages["accountDetail"]["rates"];
}) {
  // Newest first, so the first one already started is in effect (a future one may be listed).
  const current = rates.find((rate) => rate.effectiveFrom <= today);

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-border p-4"
      aria-labelledby="account-rates-title"
    >
      <h3 id="account-rates-title" className="text-sm font-medium">
        {r.title}
      </h3>

      {current ? (
        <div>
          <p className="font-heading text-2xl font-semibold tracking-tight tabular-nums">
            {format(r.current, {
              ea: formatPercent(current.rateEa, locale),
              mv: formatPercent(eaToMv(current.rateEa), locale),
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {format(r.since, { date: formatRateDate(current.effectiveFrom, today, locale) })}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{r.empty}</p>
      )}

      <RateForm
        accountId={accountId}
        today={today}
        hasRate={rates.length > 0}
        locale={locale}
        messages={r}
      />

      {rates.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h4 className="text-xs font-medium text-muted-foreground">{r.history}</h4>
          <ul className="flex flex-col divide-y divide-border">
            {rates.map((rate) => {
              const date = formatRateDate(rate.effectiveFrom, today, locale);
              return (
                <li key={rate.id} className="flex min-h-11 items-center gap-2">
                  <span className="flex-1 text-sm tabular-nums">
                    {formatPercent(rate.rateEa, locale)} {r.basis.ea}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format(r.since, { date })}
                  </span>
                  <DeleteRateButton
                    accountId={accountId}
                    rateId={rate.id}
                    label={format(r.delete, { date })}
                    messages={r}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
