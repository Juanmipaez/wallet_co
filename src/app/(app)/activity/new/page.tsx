import { Suspense } from "react";

import { NewTransactionLoader } from "@/components/transactions/new-transaction-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function NewTransactionPage({ searchParams }: PageProps<"/activity/new">) {
  const messages = getMessages(DEFAULT_LOCALE);

  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewTransactionLoader
        searchParams={searchParams}
        messages={messages.transactions}
        labelMessages={messages.labels.picker}
      />
    </Suspense>
  );
}
