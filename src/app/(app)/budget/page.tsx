import { Suspense } from "react";

import { BudgetOverview } from "@/components/budget/budget-overview";

export default function BudgetPage({ searchParams }: PageProps<"/budget">) {
  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-48 rounded-xl border border-border" aria-hidden />}>
      <BudgetOverview searchParams={searchParams} />
    </Suspense>
  );
}
