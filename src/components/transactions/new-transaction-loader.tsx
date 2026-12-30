import Link from "next/link";

import { BackLink } from "@/components/shell/back-link";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { buttonVariants } from "@/components/ui/button";
import { categorySelectOptions } from "@/lib/categories/options";
import { todayInTimeZone } from "@/lib/dates";
import { listAccounts } from "@/lib/db/accounts";
import { listCategories } from "@/lib/db/categories";
import { getRateRowsOn } from "@/lib/db/fx";
import { listLabels } from "@/lib/db/labels";
import { getProfilePrefs } from "@/lib/db/profile";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { getLocaleMessages } from "@/lib/i18n/server";
import { sortByName } from "@/lib/labels/sort";
import { installmentDefaults } from "@/lib/transactions/installments";
import { safeReturnPath } from "@/lib/transactions/schemas";

/**
 * New-transaction form. `?account=<id>` pre-selects the account (from its page)
 * and returns there after saving. Reads the session and search params: render
 * inside <Suspense>.
 */
export async function NewTransactionLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { account: accountParam } = await searchParams;
  const [accounts, categories, labels, prefs] = await Promise.all([
    listAccounts(),
    listCategories(),
    listLabels(),
    getProfilePrefs(),
  ]);
  const messages = await getLocaleMessages();
  const m = messages.transactions;
  const labelMessages = messages.labels.picker;
  const active = accounts.filter((account) => !account.archived);
  const preselected = active.find((account) => account.id === accountParam);
  const returnTo = safeReturnPath(preselected ? `/accounts/${preselected.id}` : "/activity");

  const header = (
    <div className="flex flex-col gap-1">
      <BackLink href={returnTo} label={m.form.back} />
      <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.newTitle}</h2>
    </div>
  );

  const today = todayInTimeZone(new Date(), prefs.timezone);
  // Only needed to pre-fill cross-currency transfers (#23).
  const fxRates =
    new Set(active.map((account) => account.currency)).size > 1 ? await getRateRowsOn(today) : [];

  const first = preselected ?? active[0];
  if (!first) {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <div className="flex flex-col items-center gap-6 py-10 text-center">
          <p className="max-w-xs text-sm text-muted-foreground">{m.noAccounts}</p>
          <Link href="/accounts/new" className={buttonVariants({ className: "h-11 w-full max-w-xs" })}>
            {m.createAccount}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-6">
      {header}
      <TransactionForm
        messages={m.form}
        labelMessages={labelMessages}
        locale={prefs.locale}
        returnTo={returnTo}
        accounts={active.map(({ id, name, currency, openingDate, type, engineSettings }) => ({
          id,
          name,
          currency,
          openingDate,
          installments:
            type === "credit_card" ? installmentDefaults(parseCardSettings(engineSettings)) : null,
        }))}
        categories={categorySelectOptions(categories, prefs.locale)}
        labels={sortByName(labels, prefs.locale)}
        fxRates={fxRates}
        defaults={{
          kind: "expense",
          amount: "",
          accountId: first.id,
          categoryId: "",
          toAccountId: "",
          receivedAmount: null,
          date: today,
          note: "",
          labels: [],
          installmentsChoice: null,
          isInternational: false,
        }}
      />
    </div>
  );
}
