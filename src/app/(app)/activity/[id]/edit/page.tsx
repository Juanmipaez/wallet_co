import { Suspense } from "react";

import { EditTransactionLoader } from "@/components/transactions/edit-transaction-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function EditTransactionPage({
  params,
  searchParams,
}: PageProps<"/activity/[id]/edit">) {
  const m = getMessages(DEFAULT_LOCALE).transactions;

  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditTransactionLoader params={params} searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
