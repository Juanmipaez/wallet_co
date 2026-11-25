import { Suspense } from "react";

import { EditTransactionLoader } from "@/components/transactions/edit-transaction-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function EditTransactionPage({
  params,
  searchParams,
}: PageProps<"/activity/[id]/edit">) {
  const messages = getMessages(DEFAULT_LOCALE);

  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditTransactionLoader
        params={params}
        searchParams={searchParams}
        messages={messages.transactions}
        labelMessages={messages.labels.picker}
      />
    </Suspense>
  );
}
