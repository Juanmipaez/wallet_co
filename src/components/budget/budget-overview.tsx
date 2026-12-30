import { AssignmentRow } from "@/components/budget/assignment-row";
import { CardCoverageList } from "@/components/budget/card-coverage-list";
import { ExpectedIncomeList } from "@/components/budget/expected-income-list";
import { MonthSwitcher } from "@/components/budget/month-switcher";
import { SafeToSpendCard } from "@/components/budget/safe-to-spend-card";
import { ToAssignCard } from "@/components/budget/to-assign-card";
import { getBudgetView } from "@/lib/db/budget";
import { getCardCoverage } from "@/lib/db/card-coverage";
import { getLocaleMessages } from "@/lib/i18n/server";

/** The Budget screen for one month (#52). Reads the session and searchParams: render inside <Suspense>. */
export async function BudgetOverview({
  searchParams,
}: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { month } = await searchParams;
  const view = await getBudgetView(typeof month === "string" ? month : undefined);
  // getBudgetView read the profile, so this is a cache hit.
  const m = (await getLocaleMessages()).budget;
  // Card payments are about now: only on the current month (#56).
  const coverage = view.month === view.currentMonth ? await getCardCoverage() : null;

  return (
    <div className="flex flex-col gap-6 py-6">
      <MonthSwitcher
        month={view.month}
        first={view.firstMonth}
        last={view.lastMonth}
        locale={view.locale}
        messages={m}
      />
      {view.safeToSpend ? (
        <SafeToSpendCard
          safe={view.safeToSpend}
          short={view.expected.short}
          currency={view.baseCurrency}
          locale={view.locale}
          messages={m.safeToSpend}
        />
      ) : null}
      <ToAssignCard
        summary={view.summary}
        isFirstMonth={view.isFirstMonth}
        currency={view.baseCurrency}
        locale={view.locale}
        missingRates={view.missingRates}
        covered={view.expected.covered}
        short={view.expected.short}
        messages={m}
      />
      {coverage ? <CardCoverageList coverage={coverage} messages={m} /> : null}
      <ExpectedIncomeList
        expected={view.expected}
        month={view.month}
        today={view.today}
        currency={view.baseCurrency}
        locale={view.locale}
        messages={m.expected}
      />
      <section className="flex flex-col gap-2" aria-labelledby="budget-categories">
        <h3 id="budget-categories" className="text-sm font-medium text-muted-foreground">
          {m.categories}
        </h3>
        {view.lines.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{m.empty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {view.lines.map(({ category, own, progress, relying }) => (
              <AssignmentRow
                key={`${view.month}-${category.id}-${own}`}
                month={view.month}
                categoryId={category.id}
                name={category.name}
                icon={category.icon}
                color={category.color}
                isChild={category.parentId !== null}
                archived={category.archived}
                own={own.toString()}
                total={progress.assigned.toString()}
                spent={progress.spent.toString()}
                left={progress.left.toString()}
                percent={progress.percent}
                relying={relying}
                currency={view.baseCurrency}
                locale={view.locale}
                messages={m}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
