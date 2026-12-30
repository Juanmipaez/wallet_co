import { Suspense } from "react";

import { EditTransactionLoader } from "@/components/transactions/edit-transaction-loader";

export default function EditTransactionPage({ params, searchParams }: PageProps<"/activity/[id]/edit">) {
  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditTransactionLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
