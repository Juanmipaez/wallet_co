import { Suspense } from "react";

import { NewExpectedIncomeLoader } from "@/components/budget/new-expected-income-loader";

export default function NewExpectedIncomePage({ searchParams }: PageProps<"/budget/expected/new">) {
  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewExpectedIncomeLoader searchParams={searchParams} />
    </Suspense>
  );
}
