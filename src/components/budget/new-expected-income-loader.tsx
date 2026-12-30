import { ExpectedIncomeForm } from "@/components/budget/expected-income-form";
import { BackLink } from "@/components/shell/back-link";
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import { monthParam } from "@/lib/budget/month-param";
import { todayInTimeZone } from "@/lib/dates";
import { expectedIncomeOptions } from "@/lib/db/expected-income";
import { getProfilePrefs } from "@/lib/db/profile";
import { monthOf, monthStart } from "@/lib/finance/budget";
import { getLocaleMessages } from "@/lib/i18n/server";

/** Add expected income (#54). `?month=` is the Budget month to go back to. Render inside <Suspense>. */
export async function NewExpectedIncomeLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ month: requested }, prefs] = await Promise.all([searchParams, getProfilePrefs()]);
  const m = (await getLocaleMessages()).budget.expected;
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const month = monthParam(requested, monthOf(today));
  const options = await expectedIncomeOptions(prefs.locale);
  const currency =
    SUPPORTED_CURRENCIES.find((code) => code === prefs.baseCurrency) ?? (DEFAULT_CURRENCY satisfies Currency);

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href={`/budget?month=${month}`} label={m.back} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.newTitle}</h2>
        <p className="text-sm text-muted-foreground">{m.form.intro}</p>
      </div>
      <ExpectedIncomeForm
        month={month}
        defaults={{
          amount: "",
          currency,
          accountId: "",
          categoryId: "",
          // Planning a later month: start on its first day.
          date: month > monthOf(today) ? monthStart(month) : today,
          note: "",
        }}
        accounts={options.accounts}
        categories={options.categories}
        messages={m}
      />
    </div>
  );
}
