import { Suspense } from "react";

import { NewExpectedIncomeLoader } from "@/components/budget/new-expected-income-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function NewExpectedIncomePage({ searchParams }: PageProps<"/budget/expected/new">) {
  const m = getMessages(DEFAULT_LOCALE).budget.expected;

  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewExpectedIncomeLoader searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
