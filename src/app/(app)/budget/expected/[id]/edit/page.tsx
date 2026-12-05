import { Suspense } from "react";

import { EditExpectedIncomeLoader } from "@/components/budget/edit-expected-income-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function EditExpectedIncomePage({ params, searchParams }: PageProps<"/budget/expected/[id]/edit">) {
  const m = getMessages(DEFAULT_LOCALE).budget.expected;

  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditExpectedIncomeLoader params={params} searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
