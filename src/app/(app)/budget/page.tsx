import { Suspense } from "react";

import { BudgetOverview } from "@/components/budget/budget-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function BudgetPage({ searchParams }: PageProps<"/budget">) {
  const m = getMessages(DEFAULT_LOCALE).budget;

  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-48 rounded-xl border border-border" aria-hidden />}>
      <BudgetOverview searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
