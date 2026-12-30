import { Suspense } from "react";

import { EditExpectedIncomeLoader } from "@/components/budget/edit-expected-income-loader";

export default function EditExpectedIncomePage({ params, searchParams }: PageProps<"/budget/expected/[id]/edit">) {
  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditExpectedIncomeLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
