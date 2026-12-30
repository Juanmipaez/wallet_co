import { ExpectedIncomeForm } from "@/components/budget/expected-income-form";
import { ExpectedIncomeStatusButton } from "@/components/budget/expected-income-status-button";
import { BackLink } from "@/components/shell/back-link";
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from "@/config/app";
import { monthParam } from "@/lib/budget/month-param";
import { todayInTimeZone } from "@/lib/dates";
import { expectedIncomeOptions, getExpectedIncome } from "@/lib/db/expected-income";
import { getProfilePrefs } from "@/lib/db/profile";
import { monthOf } from "@/lib/finance/budget";
import { formatAmountInput } from "@/lib/finance/money";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * Edit or cancel an item of expected income (#54). Only pending items can be
 * edited: a received one is changed through its transaction. Render inside
 * <Suspense>.
 */
export async function EditExpectedIncomeLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, { month: requested }, prefs] = await Promise.all([params, searchParams, getProfilePrefs()]);
  const m = (await getLocaleMessages()).budget.expected;
  const month = monthParam(requested, monthOf(todayInTimeZone(new Date(), prefs.timezone)));
  const back = `/budget?month=${month}`;
  const item = await getExpectedIncome(id);

  const header = (
    <div className="flex flex-col gap-1">
      <BackLink href={back} label={m.back} />
      <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.editTitle}</h2>
    </div>
  );

  if (!item || item.status !== "expected") {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <p className="py-16 text-center text-sm text-muted-foreground">{item ? m.notEditable : m.notFound}</p>
      </div>
    );
  }

  const options = await expectedIncomeOptions(prefs.locale, {
    accountId: item.accountId,
    categoryId: item.categoryId,
  });

  return (
    <div className="flex flex-col gap-6 py-6">
      {header}
      <ExpectedIncomeForm
        itemId={item.id}
        month={month}
        defaults={{
          amount: formatAmountInput(item.amount, item.currency),
          currency: SUPPORTED_CURRENCIES.find((code) => code === item.currency) ?? DEFAULT_CURRENCY,
          accountId: item.accountId ?? "",
          categoryId: item.categoryId ?? "",
          date: item.date,
          note: item.note ?? "",
        }}
        accounts={options.accounts}
        categories={options.categories}
        messages={m}
      />
      <ExpectedIncomeStatusButton itemId={item.id} cancel redirectTo={back} messages={m} />
    </div>
  );
}
