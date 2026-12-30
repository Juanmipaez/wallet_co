import Link from "next/link";

import { ReceiveExpectedIncomeForm } from "@/components/budget/receive-expected-income-form";
import { BackLink } from "@/components/shell/back-link";
import { buttonVariants } from "@/components/ui/button";
import { FROM_HOME, monthParam, receiveReturnPath } from "@/lib/budget/month-param";
import { todayInTimeZone } from "@/lib/dates";
import { expectedIncomeOptions, getExpectedIncome } from "@/lib/db/expected-income";
import { getProfilePrefs } from "@/lib/db/profile";
import { monthOf } from "@/lib/finance/budget";
import { formatAmountInput, formatMoney } from "@/lib/finance/money";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * "Mark received" for one item (#54): the income form pre-filled from it,
 * dated today. With `?from=home` (#61) it goes back to Home. Render inside
 * <Suspense>.
 */
export async function ReceiveExpectedIncomeLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, { month: requested, from }, prefs] = await Promise.all([params, searchParams, getProfilePrefs()]);
  const m = (await getLocaleMessages()).budget.expected;
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const month = monthParam(requested, monthOf(today));
  // Opened from Home (#61): go back there, not to the Budget.
  const fromHome = from === FROM_HOME;
  const item = await getExpectedIncome(id);

  const header = (
    <div className="flex flex-col gap-1">
      <BackLink href={receiveReturnPath(month, from)} label={fromHome ? m.backHome : m.back} />
      <h2 className="font-heading text-xl font-semibold tracking-tight">{m.receive.title}</h2>
      {item ? (
        <p className="text-sm text-muted-foreground">
          {item.note ?? item.categoryName ?? m.untitled} ·{" "}
          {format(m.receive.expectedAmount, { amount: formatMoney(item.amount, item.currency, prefs.locale) })}
        </p>
      ) : null}
    </div>
  );

  if (!item || item.status !== "expected") {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <p className="py-16 text-center text-sm text-muted-foreground">
          {item ? m.errors.notFound : m.notFound}
        </p>
      </div>
    );
  }

  const options = await expectedIncomeOptions(prefs.locale, { accountId: null, categoryId: item.categoryId });
  if (options.accounts.length === 0) {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <div className="flex flex-col items-center gap-6 py-10 text-center">
          <p className="max-w-xs text-sm text-muted-foreground">{m.receive.noAccounts}</p>
          <Link href="/accounts/new" className={buttonVariants({ className: "h-11 w-full max-w-xs" })}>
            {m.receive.createAccount}
          </Link>
        </div>
      </div>
    );
  }

  const account = options.accounts.find((option) => option.id === item.accountId);

  return (
    <div className="flex flex-col gap-6 py-6">
      {header}
      <p className="text-sm text-muted-foreground">{m.receive.intro}</p>
      <ReceiveExpectedIncomeForm
        itemId={item.id}
        month={month}
        from={fromHome ? FROM_HOME : undefined}
        defaults={{
          accountId: account?.id ?? "",
          amount: formatAmountInput(item.amount, item.currency),
          amountCurrency: item.currency,
          categoryId: options.categories.some((option) => option.id === item.categoryId)
            ? (item.categoryId ?? "")
            : "",
          date: today,
          note: item.note ?? "",
        }}
        accounts={options.accounts}
        categories={options.categories}
        messages={m}
      />
    </div>
  );
}
