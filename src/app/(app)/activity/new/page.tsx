import { Suspense } from "react";

import { NewTransactionLoader } from "@/components/transactions/new-transaction-loader";

export default function NewTransactionPage({ searchParams }: PageProps<"/activity/new">) {
  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewTransactionLoader
        searchParams={searchParams}
      />
    </Suspense>
  );
}
