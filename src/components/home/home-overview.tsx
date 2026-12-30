import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { NetWorthCard } from "@/components/accounts/net-worth-card";
import { SafeToSpendCard } from "@/components/budget/safe-to-spend-card";
import { BudgetBar } from "@/components/home/budget-bar";
import { ExpectedIncomeDue } from "@/components/home/expected-income-due";
import { InstallmentsEndingSoon } from "@/components/home/installments-ending-soon";
import { NextCardPayment } from "@/components/home/next-card-payment";
import { ReconcileReminders } from "@/components/home/reconcile-reminders";
import { RecentTransactions } from "@/components/home/recent-transactions";
import { ToAssignNotice } from "@/components/home/to-assign-notice";
import { buttonVariants } from "@/components/ui/button";
import { EXPECTED_DUE_SOON_DAYS, RECONCILE_REMINDER_DAYS } from "@/config/app";
import { reconcileDue } from "@/lib/accounts/reconcile-due";
import { listAccounts } from "@/lib/db/accounts";
import { getBudgetView } from "@/lib/db/budget";
import { getCardCoverage } from "@/lib/db/card-coverage";
import { listInstallmentsEnding } from "@/lib/db/installments-ending";
import { getNetWorth } from "@/lib/db/net-worth";
import { getProfilePrefs } from "@/lib/db/profile";
import { listTransactions } from "@/lib/db/transactions";
import { expectedDueSoon } from "@/lib/finance/budget";
import { getLocaleMessages } from "@/lib/i18n/server";

/** How many transactions Home shows (SPEC §8.3). */
const RECENT_COUNT = 5;

/**
 * The dashboard (#57, SPEC §8.3): net worth, safe to spend today, this month's
 * budget, money left to assign (#62), the next card payment, installments ending soon (#64),
 * expected income due soon (#61), accounts to reconcile (#63) and the latest transactions. Reads the session: render inside <Suspense>.
 */
export async function HomeOverview() {
  // Profile and accounts are read once per request (React cache), not per loader.
  const [accounts, prefs, netWorth, budget, coverage, installmentsEnding, recent] = await Promise.all([
    listAccounts(),
    getProfilePrefs(),
    getNetWorth(),
    getBudgetView(undefined),
    getCardCoverage(),
    listInstallmentsEnding(),
    listTransactions({ limit: RECENT_COUNT }),
  ]);
  const m = await getLocaleMessages();

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-6 py-16 text-center">
        <p className="max-w-xs text-sm text-muted-foreground">{m.home.empty}</p>
        <Link href="/accounts/new" className={buttonVariants({ className: "h-11 w-full max-w-xs gap-2" })}>
          <PlusIcon className="size-4" aria-hidden />
          {m.accounts.add}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-6">
      <NetWorthCard netWorth={netWorth} title={m.home.netWorth} messages={m.accounts} />
      {budget.safeToSpend ? (
        <SafeToSpendCard
          safe={budget.safeToSpend}
          short={budget.expected.short}
          currency={budget.baseCurrency}
          locale={budget.locale}
          messages={m.budget.safeToSpend}
        />
      ) : null}
      <BudgetBar
        assigned={budget.summary.assigned}
        spent={budget.spent}
        currency={budget.baseCurrency}
        locale={budget.locale}
        messages={m.home.budget}
      />
      <ToAssignNotice
        toAssign={budget.summary.toAssign}
        currency={budget.baseCurrency}
        locale={budget.locale}
        messages={m.home.toAssign}
      />
      <NextCardPayment coverage={coverage} messages={m.home.nextCard} budgetMessages={m.budget} />
      <InstallmentsEndingSoon
        items={installmentsEnding}
        locale={budget.locale}
        messages={m.home.installmentsEnding}
        installmentMessages={m.accountDetail.card.installments}
      />
      <ExpectedIncomeDue
        // The month's list already holds every pending item, whatever its date.
        items={expectedDueSoon(budget.expected.items, budget.today, EXPECTED_DUE_SOON_DAYS)}
        today={budget.today}
        locale={budget.locale}
        messages={m.home.expectedDue}
        expectedMessages={m.budget.expected}
      />
      <ReconcileReminders
        items={reconcileDue(accounts, budget.today, prefs.timezone, RECONCILE_REMINDER_DAYS)}
        messages={m.home.reconcileDue}
      />
      <RecentTransactions
        transactions={recent.transactions}
        today={budget.today}
        locale={budget.locale}
        messages={m.home.recent}
        transactionMessages={m.transactions}
      />
    </div>
  );
}
