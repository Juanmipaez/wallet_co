import { Suspense } from "react";

import { ReceiveExpectedIncomeLoader } from "@/components/budget/receive-expected-income-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function ReceiveExpectedIncomePage({
  params,
  searchParams,
}: PageProps<"/budget/expected/[id]/receive">) {
  const m = getMessages(DEFAULT_LOCALE).budget.expected;

  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <ReceiveExpectedIncomeLoader params={params} searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
